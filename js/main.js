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

// 🌟 1. 這裡新增了 fetchMidiByName
import { fetchMidiList, downloadMidiFile, fetchMidiByName } from "./midiapi.js";
import { autoTransposeIfHigh } from "./transpose.js";
import { toggleFreePlay, isInFreePlay } from "./freeplay.js";

import { toggleMusicPlay, setMidi, isInMusicPlay } from "./musicplay.js";
import { toggleMusicPlay2, setMidi2, isInMusicPlay2 } from "./musicplay2.js";
import { toggleMusicPlay3, setMidi3, isInMusicPlay3 } from "./musicplay3.js"; 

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
    searchInput.placeholder = "🔍 搜尋歌曲標題或作者...";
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
            midiSelect.innerHTML = "";
            if (items.length === 0) {
                midiSelect.innerHTML = "<option value=''>❌ 找不到相關歌曲</option>";
                return;
            }
            midiSelect.innerHTML = `<option value="">👇 請點擊選擇歌曲 (共 ${items.length} 首)</option>`;
            items.forEach(item => {
                const opt = document.createElement("option");
                opt.value = item.id;
                opt.textContent = `${item.title} — ${item.composer}`;
                midiSelect.appendChild(opt);
            });
        }

        renderOptions(allMidiItems);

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
                if (uploadLabel) uploadLabel.textContent = "⏳ 從雲端下載中...";
                await initSynth(); 

                const fileBlob = await downloadMidiFile(id);
                currentMidiData = await parseMidiFile(fileBlob);

                try {
                    const arrayBuffer = await fileBlob.arrayBuffer();
                    if (window.LyricsParser) {
                        const lyricData = await window.LyricsParser.parseMidiLyricsStructuredAsync(arrayBuffer);
                        window.currentLyrics = lyricData.tokens || [];
                        if (window.renderKTV) window.renderKTV(0); 
                    }
                } catch(e) { 
                    window.currentLyrics = []; 
                }

                currentMidiData = autoTransposeIfHigh(currentMidiData);

                setMidi(currentMidiData);
                setMidi2(currentMidiData);
                setMidi3(currentMidiData);

                if (uploadLabel) uploadLabel.textContent = "✅ 已載入線上歌曲！";
            } catch (err) {
                console.error("❌ 下載或解析失敗:", err);
                if (uploadLabel) uploadLabel.textContent = "❌ 載入失敗";
                alert("下載或解析失敗：" + err.message);
            }
        });
    } catch (err) {
        apiContainer.innerHTML = "<p style='color:red;'>無法連線到資料庫</p>";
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
            if (uploadLabel) uploadLabel.textContent = "⏳ 解析中...";
            await initSynth(); 
            
            currentMidiData = await parseMidiFile(file); 
            
            setMidi(currentMidiData);
            setMidi2(currentMidiData);
            setMidi3(currentMidiData);

            if (uploadLabel) uploadLabel.textContent = "✅ 已載入: " + file.name;
        } catch (err) {
            if (uploadLabel) uploadLabel.textContent = "❌ 載入失敗，請重試";
            alert("檔案解析失敗");
        }
    });
}

// ==========================================
// 3. 預覽播放控制按鈕 (彈窗內)
// ==========================================
const midiPlayBtn = document.getElementById("midi-play-btn");
if (midiPlayBtn) midiPlayBtn.addEventListener("click", async () => {
    if (!currentMidiData) return alert("請先選擇歌曲！");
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
        if (isInMusicPlay3()) toggleMusicPlay3(document.getElementById("music-play-btn-3"));
        toggleMusicPlay(musicPlayBtn);
    });
}

const musicPlayBtn2 = document.getElementById("music-play-btn-2");
if (musicPlayBtn2) {
    musicPlayBtn2.addEventListener("click", async () => {
        await initSynth(); 
        stopMidiPlayback(); 
        if (isInMusicPlay()) toggleMusicPlay(document.getElementById("music-play-btn"));
        if (isInMusicPlay3()) toggleMusicPlay3(document.getElementById("music-play-btn-3"));
        toggleMusicPlay2(musicPlayBtn2);
    });
}

const musicPlayBtn3 = document.getElementById("music-play-btn-3");
if (musicPlayBtn3) {
    musicPlayBtn3.addEventListener("click", async () => {
        await initSynth(); 
        stopMidiPlayback(); 
        if (isInMusicPlay()) toggleMusicPlay(document.getElementById("music-play-btn"));
        if (isInMusicPlay2()) toggleMusicPlay2(document.getElementById("music-play-btn-2"));
        toggleMusicPlay3(musicPlayBtn3);
    });
}

const restartBtn = document.getElementById("restart-btn");
if (restartBtn) {
    restartBtn.addEventListener("click", () => {
        if (!currentMidiData) return alert("請先載入 MIDI 檔！");
        stopMidiPlayback();
        setMidi(currentMidiData); 
        setMidi2(currentMidiData); 
        setMidi3(currentMidiData); 
        console.log("🔄 歌曲進度已重置");
    });
}

const freePlayBtn = document.getElementById("free-play-btn"); 
if (freePlayBtn) {
    freePlayBtn.addEventListener("click", async () => {
        await initSynth(); 
        stopMidiPlayback(); 
        if (isInMusicPlay()) document.getElementById("music-play-btn").click();
        if (isInMusicPlay2()) document.getElementById("music-play-btn-2").click();
        if (isInMusicPlay3()) document.getElementById("music-play-btn-3").click();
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
            toggleVisionBtn.textContent = "關閉視訊";
            if(window.startCamera) window.startCamera();
        } else {
            videoContainer.style.display = "none";
            toggleVisionBtn.textContent = "開啟視訊";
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
        // 取得這個字的觸發時間 (扣除 0.05 秒作為浮點數運算的容錯緩衝)
        const tokTime = parseFloat(span.dataset.time) - 0.05; 
        const ink = span.querySelector(".ink");

        if (currentTime >= tokTime) {
            // 時間到了，立刻全亮！
            span.classList.add("done");
            ink.style.width = "100%"; 
        } else {
            // 還沒到這個音符，保持不亮
            span.classList.remove("done");
            ink.style.width = "0%";
        }
    });
};

// ==========================================
// 🌟 6. 系統啟動自動載入預設歌曲《望春風》
// ==========================================
window.addEventListener("DOMContentLoaded", async () => {
    console.log("🚀 系統載入完成，準備自動讀取預設歌曲...");
    if (uploadLabel) uploadLabel.textContent = "⏳ 自動載入《望春風》中...";

    // 去資料庫找望春風
    const defaultData = await fetchMidiByName("望春風");
    
    if (defaultData && defaultData.blob) {
        try {
            const fileBlob = defaultData.blob;
            
            // 解析 MIDI 檔
            currentMidiData = await parseMidiFile(fileBlob);
            
            // 解析 KTV 歌詞
            try {
                const arrayBuffer = await fileBlob.arrayBuffer();
                if (window.LyricsParser) {
                    const lyricData = await window.LyricsParser.parseMidiLyricsStructuredAsync(arrayBuffer);
                    window.currentLyrics = lyricData.tokens || [];
                    if (window.renderKTV) window.renderKTV(0);
                }
            } catch(e) { 
                window.currentLyrics = []; 
            }

            // 自動降八度
            currentMidiData = autoTransposeIfHigh(currentMidiData);

            // 派發給所有體感模式
            setMidi(currentMidiData);
            setMidi2(currentMidiData);
            setMidi3(currentMidiData);

            if (uploadLabel) uploadLabel.textContent = "✅ 已自動載入: " + defaultData.songInfo.title;

            // 🌟 幫使用者把 UI 的搜尋框和選單同步切換到這首歌
            const searchInput = document.querySelector(".search-input");
            const midiSelect = document.getElementById("midi-select");
            
            if (searchInput && defaultData.songInfo.title) {
                searchInput.value = defaultData.songInfo.title;
            }
            if (midiSelect && defaultData.songInfo.id) {
                // 等待一下下讓 setupOnlineDatabase() 跑完，確保選單有東西可以選
                setTimeout(() => {
                    const optionToSelect = Array.from(midiSelect.options).find(opt => opt.value == defaultData.songInfo.id);
                    if (optionToSelect) optionToSelect.selected = true;
                }, 1000);
            }

        } catch (err) {
            console.error("❌ 自動載入解析失敗:", err);
            if (uploadLabel) uploadLabel.textContent = "❌ 自動載入失敗";
        }
    } else {
        if (uploadLabel) uploadLabel.textContent = "✅ 請從選單選擇歌曲";
    }
});