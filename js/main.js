// js/main.js

import { initSynth } from "./audioManager.js";
import {
    parseMidiFile,
    playMidi,
    stopMidiPlayback,
    pauseMidiPlayback,
    resumeMidiPlayback,
    setMidiProgress,      
    midiPlayerIsPlaying   
} from "./midiPlayer.js";

import { fetchMidiList, downloadMidiFile, fetchMidiByName } from "./midiapi.js";
import { autoTransposeIfHigh } from "./transpose.js";

import { toggleMusicPlay, setMidi, isInMusicPlay } from "./musicplay.js";
import { toggleMusicPlay2, setMidi2, isInMusicPlay2 } from "./musicplay2.js";

// ==========================================
// 🌍 多國語言 (i18n) 切換引擎
// ==========================================
export let currentLang = "zh"; 

let currentLoadMode = "none"; 
let currentLoadedSongName = ""; 

const i18nDictionary = {
    "musicPlay1": { zh: "自由模式", en: "Sustain mode" },
    "musicPlay2": { zh: "標準模式", en: "Standard mode" },
    "freePlay": { zh: "自由演奏", en: "Free Play" },
    "restart": { zh: "重新開始", en: "Restart" },
    "toggleVisionOff": { zh: "關閉視訊", en: "Turn Off Camera" },
    "toggleVisionOn": { zh: "開啟視訊", en: "Turn On Camera" },
    "searchPlaceholder": { zh: "🔍 搜尋歌曲標題或作者...", en: "🔍 Search songs or composers..." },
    
    "settingsBtn": { zh: "⚙️ 設定", en: "⚙️ Settings" },
    "settingsTitle": { zh: "系統設定", en: "System Settings" },
    "onlineDbTitle": { zh: "☁️ 線上歌曲資料庫", en: "☁️ Online Database" },
    "localMidiTitle": { zh: "📂 本機 MIDI 檔案", en: "📂 Local MIDI File" },
    "uploadLabel": { zh: "點擊選擇 MIDI 檔", en: "Select Local MIDI" },
    "playControlTitle": { zh: "▶ 播放控制", en: "▶ Playback Controls" },
    "btnPlay": { zh: "播放", en: "Play" },
    "btnPause": { zh: "暫停", en: "Pause" },
    "btnResume": { zh: "繼續", en: "Resume" },
    "btnStop": { zh: "停止", en: "Stop" }
};

export function updateLanguage() {
    const elements = document.querySelectorAll("[data-i18n]");
    elements.forEach(el => {
        const key = el.getAttribute("data-i18n");
        
        if (key === "uploadLabel" && currentLoadMode === "local") {
            return; 
        }

        if (i18nDictionary[key]) {
            if (el.tagName.toLowerCase() === "input" && el.type === "text") {
                el.placeholder = i18nDictionary[key][currentLang];
            } else {
                el.textContent = i18nDictionary[key][currentLang];
            }
        }
    });

    const uploadLabel = document.querySelector(".upload-btn");
    if (uploadLabel && currentLoadMode === "local") {
        uploadLabel.textContent = currentLang === "zh" ? `✅ 已載入: ${currentLoadedSongName}` : `✅ Loaded: ${currentLoadedSongName}`;
    }

    const toggleBtn = document.getElementById("lang-toggle-btn");
    if (toggleBtn) {
        toggleBtn.textContent = currentLang === "zh" ? "English" : "中文";
    }
}

const langToggleBtn = document.getElementById("lang-toggle-btn");
if (langToggleBtn) {
    langToggleBtn.addEventListener("click", () => {
        currentLang = currentLang === "zh" ? "en" : "zh";
        updateLanguage();
        window.dispatchEvent(new CustomEvent("languageChanged", { detail: currentLang }));
    });
}

// ==========================================
// 🌟 專用小工具：徹底清除舊歌詞，並載入新歌詞
// ==========================================
async function loadLyricsFromBlob(blob) {
    // 1. 強制清空上一首歌的所有記憶
    window.currentLyrics = [];
    window.ktvSentences = null;
    window.lastLyrics = null;
    window.currentRenderedSentence = null;
    
    const textDiv = document.getElementById("ktv-text");
    if (textDiv) textDiv.innerHTML = "";

    // 2. 解析新歌的歌詞
    try {
        const arrayBuffer = await blob.arrayBuffer();
        if (window.LyricsParser) {
            const lyricData = await window.LyricsParser.parseMidiLyricsStructuredAsync(arrayBuffer);
            window.currentLyrics = lyricData.tokens || [];
        }
    } catch(err) {
        console.warn("這首歌沒有歌詞，或解析失敗", err);
        window.currentLyrics = [];
    }

    // 3. 呼叫引擎歸零畫面
    if (window.renderKTV) window.renderKTV(0);
}

// ==========================================
// 全域變數
// ==========================================
let currentMidiData = null;
const uploadLabel = document.querySelector(".upload-btn");

// ==========================================
// 1. ☁️ 線上歌曲資料庫邏輯
// ==========================================
async function setupOnlineDatabase() {
    const apiContainer = document.getElementById("midi-api-container");
    if (!apiContainer) return;

    const searchInput = document.createElement("input");
    searchInput.type = "text";
    searchInput.setAttribute("data-i18n", "searchPlaceholder");
    searchInput.placeholder = i18nDictionary["searchPlaceholder"][currentLang];
    searchInput.className = "search-input";

    const midiSelect = document.createElement("select");
    midiSelect.id = "midi-select";
    midiSelect.className = "panel-select";

    apiContainer.innerHTML = ""; 
    apiContainer.appendChild(searchInput);
    apiContainer.appendChild(midiSelect);

    try {
        const allMidiItems = await fetchMidiList();

        function renderOptions(items) {
            const currentSelectedValue = midiSelect.value; 

            midiSelect.innerHTML = "";
            if (items.length === 0) {
                const text = currentLang === "zh" ? "❌ 找不到相關歌曲" : "❌ No songs found";
                midiSelect.innerHTML = `<option value=''>${text}</option>`;
                return;
            }
            const defaultText = currentLang === "zh" ? "👇 請點擊選擇歌曲" : "👇 Please select a song";
            midiSelect.innerHTML = `<option value="">${defaultText} (${items.length})</option>`;
            items.forEach(item => {
                const opt = document.createElement("option");
                opt.value = item.id;
                opt.textContent = `${item.title} — ${item.composer}`;
                midiSelect.appendChild(opt);
            });

            if (currentSelectedValue) {
                midiSelect.value = currentSelectedValue;
            }
        }

        renderOptions(allMidiItems);

        window.addEventListener("languageChanged", () => renderOptions(allMidiItems));

        searchInput.addEventListener("input", (e) => {
            const keyword = e.target.value.toLowerCase().trim();
            const filtered = allMidiItems.filter(item =>
                item.title.toLowerCase().includes(keyword) ||
                item.composer.toLowerCase().includes(keyword)
            );
            renderOptions(filtered);
            midiSelect.size = filtered.length > 0 && keyword !== "" ? Math.min(filtered.length + 1, 5) : 1;
            if(keyword === "") midiSelect.size = 1;
        });

        midiSelect.addEventListener("change", async (e) => {
            const id = e.target.value;
            if (!id) return;

            midiSelect.size = 1; 
            searchInput.value = e.target.selectedOptions[0].text; 
            renderOptions(allMidiItems); 

            try {
                await initSynth(); 

                const fileBlob = await downloadMidiFile(id);
                currentMidiData = await parseMidiFile(fileBlob);

                // 🌟 使用新工具：載入歌詞並重置狀態
                await loadLyricsFromBlob(fileBlob);

                currentMidiData = autoTransposeIfHigh(currentMidiData);

                setMidi(currentMidiData);
                setMidi2(currentMidiData);


                currentLoadMode = "cloud";
                updateLanguage(); 
                
            } catch (err) {
                console.error("❌ 下載或解析失敗:", err);
                alert(currentLang === "zh" ? "下載或解析失敗：" + err.message : "Download failed: " + err.message);
            }
        });
    } catch (err) {
        const errorText = currentLang === "zh" ? "無法連線到資料庫" : "Cannot connect to database";
        apiContainer.innerHTML = `<p style='color:red;'>${errorText}</p>`;
    }
}
setupOnlineDatabase();

// ==========================================
// 2. 📂 本機 MIDI 檔案上傳邏輯
// ==========================================
const midiUploadBtn = document.getElementById("midi-upload");
if (midiUploadBtn) {
    midiUploadBtn.addEventListener("change", async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        try {
            if (uploadLabel) uploadLabel.textContent = currentLang === "zh" ? "⏳ 解析中..." : "⏳ Parsing...";
            await initSynth(); 
            
            currentMidiData = await parseMidiFile(file); 
            
            // 🌟 使用新工具：載入本機檔案歌詞並重置狀態
            await loadLyricsFromBlob(file);

            setMidi(currentMidiData);
            setMidi2(currentMidiData);


            currentLoadMode = "local";
            currentLoadedSongName = file.name;
            updateLanguage(); 
        } catch (err) {
            if (uploadLabel) uploadLabel.textContent = currentLang === "zh" ? "❌ 載入失敗，請重試" : "❌ Load failed, retry";
            alert(currentLang === "zh" ? "檔案解析失敗" : "Failed to parse file");
        }
    });
}

// ==========================================
// 3. 預覽播放控制按鈕 (彈窗內)
// ==========================================
const midiPlayBtn = document.getElementById("midi-play-btn");
if (midiPlayBtn) midiPlayBtn.addEventListener("click", async () => {
    if (!currentMidiData) return alert(currentLang === "zh" ? "請先選擇歌曲！" : "Please select a song!");
    await initSynth(); 
    playMidi(currentMidiData); 
});

const pauseBtn = document.getElementById("midi-pause-btn");
if (pauseBtn) pauseBtn.addEventListener("click", pauseMidiPlayback);
const resumeBtn = document.getElementById("midi-resume-btn");
if (resumeBtn) resumeBtn.addEventListener("click", resumeMidiPlayback);
const stopBtn = document.getElementById("midi-stop-btn");
if (stopBtn) stopBtn.addEventListener("click", stopMidiPlayback);

// ==========================================
// 4. 🔥 右側主功能按鈕 (接通體感！)
// ==========================================
const musicPlayBtn = document.getElementById("music-play-btn");
if (musicPlayBtn) {
    musicPlayBtn.addEventListener("click", async () => {
        await initSynth(); 
        stopMidiPlayback(); 
        if (isInMusicPlay2()) toggleMusicPlay2(document.getElementById("music-play-btn-2"));
        toggleMusicPlay(musicPlayBtn);
    });
}

const musicPlayBtn2 = document.getElementById("music-play-btn-2");
if (musicPlayBtn2) {
    musicPlayBtn2.addEventListener("click", async () => {
        await initSynth(); 
        stopMidiPlayback(); 
        if (isInMusicPlay()) toggleMusicPlay(document.getElementById("music-play-btn"));
        toggleMusicPlay2(musicPlayBtn2);
    });
}


// --- 重新開始按鈕 ---
const restartBtn = document.getElementById("restart-btn");
if (restartBtn) {
    restartBtn.addEventListener("click", () => {
        if (!currentMidiData) return alert(currentLang === "zh" ? "請先載入 MIDI 檔！" : "Please load a MIDI file first!");
        
        // 1. 停止目前的播放
        stopMidiPlayback();
        
        // 2. 將三個模式的音符指標全部歸零
        setMidi(currentMidiData); 
        setMidi2(currentMidiData); 
        
        // 🌟 3. 關鍵修復：強制重置 KTV 字幕引擎！
        if (window.renderKTV) {
            // 清空「目前正在顯示哪一句」的記憶，逼迫它重新畫出第一句
            window.currentRenderedSentence = null; 
            // 傳送「第 0 秒」給引擎，讓所有字體的顏色歸零退色
            window.renderKTV(0); 
        }

        console.log("🔄 歌曲與字幕進度已重置");
    });
}

const freePlayBtn = document.getElementById("free-play-btn"); 
if (freePlayBtn) {
    freePlayBtn.addEventListener("click", async () => {
        await initSynth(); 
        stopMidiPlayback(); 
        if (isInMusicPlay()) document.getElementById("music-play-btn").click();
        if (isInMusicPlay2()) document.getElementById("music-play-btn-2").click();
        toggleFreePlay(freePlayBtn);
    });
}

const toggleVisionBtn = document.getElementById("toggle-vision-btn");
const videoContainer = document.getElementById("video-container");
let visionVisible = true;

if (toggleVisionBtn && videoContainer) {
    toggleVisionBtn.addEventListener("click", () => {
        visionVisible = !visionVisible;
        if (visionVisible) {
            videoContainer.style.display = "block";
            toggleVisionBtn.setAttribute("data-i18n", "toggleVisionOff");
            toggleVisionBtn.textContent = i18nDictionary["toggleVisionOff"][currentLang];
            if(window.startCamera) window.startCamera();
        } else {
            videoContainer.style.display = "none";
            toggleVisionBtn.setAttribute("data-i18n", "toggleVisionOn");
            toggleVisionBtn.textContent = i18nDictionary["toggleVisionOn"][currentLang];
            if(window.stopCamera) window.stopCamera();
        }
    });
}

// ==========================================
// 5. 🎚️ 進度條點擊跳轉功能 (Seek)
// ==========================================
const progressContainer = document.getElementById("progress-container");

if (progressContainer) {
    progressContainer.addEventListener("click", (e) => {
        if (!currentMidiData) {
            console.warn("⚠️ 請先載入歌曲才能跳轉進度！");
            return; 
        }

        const rect = progressContainer.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const percent = Math.max(0, Math.min(1, clickX / rect.width));

        if (typeof midiPlayerIsPlaying === "function" && midiPlayerIsPlaying()) {
            setMidiProgress(percent);
        }

        window.dispatchEvent(new CustomEvent("seekMusic", {
            detail: { percent: percent }
        }));
        
        console.log(`⏩ 使用者點擊進度條，跳轉至: ${(percent * 100).toFixed(1)}%`);
    });
}

// ==========================================
// 🎤 KTV 動態字幕渲染引擎 
// ==========================================
window.renderKTV = function(currentTime) {
    const container = document.getElementById("ktv-container");
    const textDiv = document.getElementById("ktv-text");
    const lyrics = window.currentLyrics;

    if (!lyrics || lyrics.length === 0) {
        if(container) container.style.display = "none";
        return;
    }
    if(container) container.style.display = "block";

    if (!window.ktvSentences || window.lastLyrics !== lyrics) {
        window.lastLyrics = lyrics;
        const lines = [];
        let currentLine = { start: 0, tokens: [] };
        for (let i = 0; i < lyrics.length; i++) {
            const tok = lyrics[i];
            if (currentLine.tokens.length === 0) currentLine.start = tok.time;
            currentLine.tokens.push(tok);
            const gap = lyrics[i + 1] ? lyrics[i + 1].time - tok.time : 0;
            if (gap > 1.5 || /[\n。！？!?]/.test(tok.text) || currentLine.tokens.length > 20) {
                lines.push(currentLine);
                currentLine = { start: 0, tokens: [] };
            }
        }
        if (currentLine.tokens.length > 0) lines.push(currentLine);
        window.ktvSentences = lines;
    }

    let curS = window.ktvSentences[0];
    for (let s of window.ktvSentences) {
        if (currentTime >= s.start - 1.0) curS = s;
        else break;
    }

    if (window.currentRenderedSentence !== curS) {
        textDiv.innerHTML = "";
        curS.tokens.forEach((tok, i) => {
            const span = document.createElement("span");
            span.className = "lyrTok";
            span.innerHTML = `<span>${tok.text}</span><span class="ink"><span>${tok.text}</span></span>`;
            span.dataset.time = tok.time;
            textDiv.appendChild(span);
        });
        window.currentRenderedSentence = curS;
    }

    const spans = textDiv.querySelectorAll(".lyrTok");
    spans.forEach((span) => {
        const tokTime = parseFloat(span.dataset.time) - 0.05; 
        const ink = span.querySelector(".ink");

        if (currentTime >= tokTime) {
            span.classList.add("done");
            ink.style.width = "100%"; 
        } else {
            span.classList.remove("done");
            ink.style.width = "0%";
        }
    });
};

// ==========================================
// 🌟 6. 系統啟動自動載入預設歌曲《望春風》
// ==========================================
window.addEventListener("DOMContentLoaded", async () => {
    updateLanguage();

    console.log("🚀 系統載入完成，準備自動讀取預設歌曲...");
    
    const defaultData = await fetchMidiByName("望春風");
    
    if (defaultData && defaultData.blob) {
        try {
            const fileBlob = defaultData.blob;
            currentMidiData = await parseMidiFile(fileBlob);
            
            // 🌟 使用新工具：載入歌詞並重置狀態
            await loadLyricsFromBlob(fileBlob);

            currentMidiData = autoTransposeIfHigh(currentMidiData);

            setMidi(currentMidiData);
            setMidi2(currentMidiData);

            currentLoadMode = "auto";
            currentLoadedSongName = defaultData.songInfo.title;
            updateLanguage(); 

            const searchInput = document.querySelector(".search-input");
            const midiSelect = document.getElementById("midi-select");
            
            if (searchInput && defaultData.songInfo.title) {
                searchInput.value = defaultData.songInfo.title;
            }
            if (midiSelect && defaultData.songInfo.id) {
                setTimeout(() => {
                    const optionToSelect = Array.from(midiSelect.options).find(opt => opt.value == defaultData.songInfo.id);
                    if (optionToSelect) optionToSelect.selected = true;
                }, 1000);
            }

        } catch (err) {
            console.error("❌ 自動載入解析失敗:", err);
        }
    }
});

// 1. 匯入初始化函數
import { initPerformanceTest } from "./performanceMonitor.js";

// 2. 當網頁載入完成時，綁定設定裡面的測試按鈕
window.addEventListener("DOMContentLoaded", () => {
    // 假設你在 HTML 裡寫的按鈕是 <button id="btn-perf-test">測試</button>
    initPerformanceTest("btn-perf-test"); 
});