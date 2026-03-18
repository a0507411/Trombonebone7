// js/audioManager.js
import { WorkletSynthesizer } from "https://cdn.jsdelivr.net/npm/spessasynth_lib@4.0.15/+esm";

const SOUNDFONT_URL = "./soundfont/GeneralUser-GS407.sf2"; // 確保路徑正確
const WORKLET_URL = "https://cdn.jsdelivr.net/npm/spessasynth_lib@4.0.15/dist/spessasynth_processor.min.js";
const TROMBONE_PROGRAM = 57; // MIDI 標準長號代碼

// 🌟 就是這三行！必須要有 export，別人才借得到！
export let audioCtx = null;
export let synth = null;
export let synthReady = false;

// === 1. 初始化音源 ===
export async function initSynth() {
    if (synthReady) return;
    try {
        console.log("🔊 正在啟動 AudioContext...");
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        await audioCtx.resume();

        console.log("⏳ 正在下載 SoundFont 音色庫 (需要一點時間)...");
        await audioCtx.audioWorklet.addModule(WORKLET_URL);
        
        const response = await fetch(SOUNDFONT_URL);
        if (!response.ok) throw new Error("找不到 .sf2 檔案，請確認路徑！");
        const sfontBuffer = await response.arrayBuffer();

        synth = new WorkletSynthesizer(audioCtx);
        await synth.soundBankManager.addSoundBank(sfontBuffer, "main");
        await synth.isReady;

        synth.connect(audioCtx.destination);
        
        // 鎖定為長號
        synth.programChange(0, TROMBONE_PROGRAM);
        synthReady = true;
        console.log("✅ 音源載入完成！樂器已鎖定為長號 (ID: 57)");
    } catch (err) {
        console.error("❌ 初始化失敗:", err.message);
        throw err;
    }
}

// === 2. 發聲對外介面 ===
export function playNote(midiNumber, velocity = 100) {
    if (!synthReady || !synth) return;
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

