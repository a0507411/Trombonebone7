// js/audioManager.js
import { WorkletSynthesizer } from "https://cdn.jsdelivr.net/npm/spessasynth_lib@4.3.7/+esm";

const SOUNDFONT_URL = "./soundfont/GeneralUser-GS407.sf2"; 
const WORKLET_URL = "https://cdn.jsdelivr.net/npm/spessasynth_lib@4.3.7/dist/spessasynth_processor.min.js";
const TROMBONE_PROGRAM = 57; 

export let audioCtx = null;
export let synth = null;
export let synthReady = false;

// === 1. 初始化音源 ===
export async function initSynth() {
    // 🌟 針對 iPad 的修正：如果已經載入過，但處於暫停狀態，要強制喚醒
    if (synthReady) {
        if (audioCtx && audioCtx.state === 'suspended') {
            console.log("🔊 偵測到 AudioContext 被 iPad 暫停，正在喚醒...");
            await audioCtx.resume();
        }
        return;
    }

    try {
        console.log("🔊 正在啟動 AudioContext...");
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();

        // 🌟 iPad 專屬魔法：播放一個 0.001 秒的靜音片段來「解鎖」音訊系統
        const buffer = audioCtx.createBuffer(1, 1, 22050);
        const source = audioCtx.createBufferSource();
        source.buffer = buffer;
        source.connect(audioCtx.destination);
        source.start(0);
        
        // 強制 resume
        await audioCtx.resume();

        console.log("⏳ 正在下載 SoundFont 音色庫...");
        await audioCtx.audioWorklet.addModule(WORKLET_URL);
        
        const response = await fetch(SOUNDFONT_URL);
        if (!response.ok) throw new Error("找不到 .sf2 檔案！");
        const sfontBuffer = await response.arrayBuffer();

        synth = new WorkletSynthesizer(audioCtx);
        await synth.soundBankManager.addSoundBank(sfontBuffer, "main");
        await synth.isReady;

        synth.connect(audioCtx.destination);
        
        // 鎖定為長號
        synth.programChange(0, TROMBONE_PROGRAM);

        // 開啟殘響
        synth.controllerChange(0, 91, 100);

        synthReady = true;
        console.log("✅ iPad 音源已解鎖並載入完成！ 🏛️");
    } catch (err) {
        console.error("❌ 初始化失敗:", err.message);
        throw err;
    }
}

// === 2. 發聲對外介面 ===
export function playNote(midiNumber, velocity = 100) {
    if (!synthReady || !synth) return;
    
    // 🌟 iPad 安全檢查：確保發聲前 Context 是活著的
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }

    try {
        synth.noteOn(0, midiNumber, velocity);
    } catch (err) {
        console.warn("⚠️ playNote failed:", err);
    }
}

export function releaseNote(midiNumber) {
    if (!synthReady || !synth || midiNumber == null) return;
    try {
        synth.noteOff(0, midiNumber);
    } catch (err) {
        console.warn("⚠️ releaseNote failed:", err);
    }
}