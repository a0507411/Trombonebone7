// js/musicplay2.js

// 🌟 1. 換成新版 SoundFont 的發聲引擎
import { playNote, releaseNote } from "./audioManager.js";

let isMusicPlay2 = false; 
let activeNotes = new Set();
let currentMidi = null;
let midiNoteIndex = 0;

// === Helper ===
function getAllNotes() {
    if (!currentMidi) return [];
    const notes = [];
    currentMidi.tracks.forEach(t => t.notes.forEach(n => notes.push(n)));
    notes.sort((a, b) => a.time - b.time);
    return notes;
}

// === 切換模式二 ===
export function toggleMusicPlay2(buttonEl) {
  isMusicPlay2 = !isMusicPlay2;

  if (isMusicPlay2) {
    console.log("🚀 進入音樂演奏模式二 (嚴格時長 / 斷奏)");
    buttonEl.classList.add("active-mode");
  } else {
    console.log("🚀 離開音樂演奏模式二");
    buttonEl.classList.remove("active-mode");
    stopAllNotes(); 
    
    let currentTime = 0;
    if (currentMidi && midiNoteIndex > 0) {
        const allNotes = getAllNotes();
        const lastNote = allNotes[midiNoteIndex - 1];
        if (lastNote) currentTime = lastNote.time;
    }
    window.dispatchEvent(new CustomEvent("songStatus", { 
        detail: { status: "paused", time: currentTime } 
    }));
  }
}

export function setMidi2(midiData) {
  // ❌ 已將 autoTranspose 刪除，避免與 main.js 重複降音導致聲音過低
  currentMidi = midiData;
  midiNoteIndex = 0;
  console.log("🎼 (Mode 2) MIDI 資料已更新");
  updateProgressBar(0);
}

function triggerNextMidiNoteStrict(velocity = 100) {
  if (!isMusicPlay2 || !currentMidi) return;

  // 🌟 模式二的核心靈魂：觸發新音前，強制切斷上一個音！
  stopAllNotes();

  const allNotes = getAllNotes();

  if (midiNoteIndex >= allNotes.length) {
      console.log("🏁 (Mode 2) 歌曲演奏完畢");
      window.dispatchEvent(new CustomEvent("songStatus", { detail: { status: "finished" } }));
      updateProgressBar(100);
      return; 
  }

  const firstNote = allNotes[midiNoteIndex];
  const currentNoteTime = firstNote.time;
  const EPSILON = 0.05; 

  console.log(`🚀 Mode 2 觸發: 時間點 ${currentNoteTime.toFixed(2)}s`);

  // 🌟 核心修正 1：呼叫 KTV 渲染引擎，傳入當前音符的 MIDI 時間
  if (window.renderKTV) {
      window.renderKTV(currentNoteTime);
  }

  // 🌟 核心修正 2：將原本舊有的註解刪除或改為正確對講機
  // updateLyricsDisplay(currentNoteTime, firstNote.name); // 改用上面的 renderKTV 即可

  while (midiNoteIndex < allNotes.length) {
    const note = allNotes[midiNoteIndex];
    if (note.time > currentNoteTime + EPSILON) break;

    playNote(note.midi, velocity);
    activeNotes.add(note.midi);

    // 依照音符原本的長度自動停止
    setTimeout(() => {
        if (activeNotes.has(note.midi)) {
            releaseNote(note.midi); 
            activeNotes.delete(note.midi);
        }
    }, note.duration * 1000);

    midiNoteIndex++;
  }

  const percent = (midiNoteIndex / allNotes.length) * 100;
  updateProgressBar(percent);
}

function stopAllNotes() {
  activeNotes.forEach((note) => releaseNote(note));
  activeNotes.clear();
}

window.addEventListener("armStraight", () => {
  if (isMusicPlay2) { 
      triggerNextMidiNoteStrict(127);
  }
});

window.addEventListener("armBent", () => {
  if (isMusicPlay2) { stopAllNotes(); }
});

// 🔥 同步時間監聽器 🔥
window.addEventListener("songStatus", (e) => {
    if (e.detail.status === "reset") {
        if (isMusicPlay2) { stopAllNotes(); }
        midiNoteIndex = 0;
        updateProgressBar(0);
        
    } else if (e.detail.status === "paused") {
        if (isMusicPlay2) { stopAllNotes(); }
        
        if (e.detail.time !== undefined && currentMidi) {
            const targetTime = e.detail.time;
            const allNotes = getAllNotes();
            let newIndex = allNotes.findIndex(n => n.time >= targetTime);
            if (newIndex === -1) newIndex = allNotes.length;
            
            midiNoteIndex = newIndex;
            
            const percent = (midiNoteIndex / allNotes.length) * 100;
            updateProgressBar(percent);
        }
    }
});

function updateProgressBar(percent) {
  const bar = document.getElementById("progress-fill");
  if (bar) bar.style.width = `${percent}%`;
}

window.addEventListener("seekMusic", (e) => {
    if (!currentMidi) return;
    const percent = e.detail.percent;
    const allNotes = getAllNotes();
    midiNoteIndex = Math.floor(allNotes.length * percent);
    if (isMusicPlay2) stopAllNotes();
    updateProgressBar(percent * 100);
});

export function isInMusicPlay2() { return isMusicPlay2; }