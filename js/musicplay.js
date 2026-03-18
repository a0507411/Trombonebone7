// js/musicplay.js

// 🌟 1. 換成新版 SoundFont 的發聲引擎
import { playNote, releaseNote } from "./audioManager.js";

let isMusicPlay = false;
let activeNotes = new Set();
let currentMidi = null;
let midiNoteIndex = 0;

// === 內部 helper：取得所有音符 (排序後) ===
function getAllNotes() {
    if (!currentMidi) return [];
    const notes = [];
    currentMidi.tracks.forEach(t => t.notes.forEach(n => notes.push(n)));
    notes.sort((a, b) => a.time - b.time);
    return notes;
}

export function toggleMusicPlay(buttonEl) {
  isMusicPlay = !isMusicPlay;
  
  if (isMusicPlay) {
    console.log("🎵 進入音樂演奏模式 (單手自然)");
    buttonEl.classList.add("active-mode");
  } else {
    console.log("🎶 離開音樂演奏模式");
    buttonEl.classList.remove("active-mode");
    stopAllNotes(); // 🌟 2. 簡化停止呼叫
    
    // 發送當前的時間點，讓別的模式可以接手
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

export function setMidi(midiData) {
  currentMidi = midiData;
  midiNoteIndex = 0;
  console.log("🎼 體感模式: MIDI 已重置");
  window.dispatchEvent(new CustomEvent("songStatus", { detail: { status: "reset" } }));
  updateProgressBar(0);
}

export function triggerNextMidiNote(velocity = 100) {
  if (!isMusicPlay || !currentMidi) return;
  
  stopAllNotes(); // 確保上一個音乾淨結束

  const allNotes = getAllNotes(); 

  if (midiNoteIndex >= allNotes.length) {
      console.log("🏁 歌曲已全部演奏完畢！");
      window.dispatchEvent(new CustomEvent("songStatus", { detail: { status: "finished" } }));
      updateProgressBar(100);
      return; 
  }

  const firstNote = allNotes[midiNoteIndex];
  const currentNoteTime = firstNote.time;
  const EPSILON = 0.05;

  // 🌟 如果有歌詞顯示功能，可以在這裡觸發 (目前先註解或保留)
  if (window.renderKTV) window.renderKTV(currentNoteTime);

  while (midiNoteIndex < allNotes.length) {
    const note = allNotes[midiNoteIndex];
    if (note.time > currentNoteTime + EPSILON) break; 

    // 🌟 3. 呼叫新引擎吹長號！(不再需要傳入 "piano")
    playNote(note.midi, velocity);
    activeNotes.add(note.midi);
    midiNoteIndex++;
  }

  const percent = (midiNoteIndex / allNotes.length) * 100;
  updateProgressBar(percent);
}

function stopAllNotes() {
  // 🌟 4. 呼叫新引擎停止聲音
  activeNotes.forEach((note) => releaseNote(note));
  activeNotes.clear();
}

// ==========================================
// 體感事件監聽 (由 vision.js 觸發)
// ==========================================
window.addEventListener("armStraight", () => {
  if (isMusicPlay) {
    triggerNextMidiNote(100); // 這裡可以設定力度 (0-127)
  }
});

window.addEventListener("armBent", () => {
  if (isMusicPlay) {
    stopAllNotes();
  }
});

// ==========================================
// 其他系統狀態同步監聽
// ==========================================
window.addEventListener("songStatus", (e) => {
    if (e.detail.status === "reset") {
        if (isMusicPlay) stopAllNotes();
        midiNoteIndex = 0;
        updateProgressBar(0);
        
    } else if (e.detail.status === "paused") {
        if (isMusicPlay) stopAllNotes();
        
        // 同步進度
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

window.addEventListener("seekMusic", (e) => {
    if (!currentMidi) return; 
    const percent = e.detail.percent;
    const allNotes = getAllNotes();
    midiNoteIndex = Math.floor(allNotes.length * percent);
    
    if (isMusicPlay) stopAllNotes();
    updateProgressBar(percent * 100);
});

function updateProgressBar(percent) {
  const bar = document.getElementById("progress-fill");
  if (bar) bar.style.width = `${percent}%`;
}



export function isInMusicPlay() { return isMusicPlay; }