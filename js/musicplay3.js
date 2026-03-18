// js/musicplay3.js

// 🌟 1. 換成新版 SoundFont 的發聲引擎
import { playNote, releaseNote } from "./audioManager.js";

let isMusicPlay3 = false;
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

// === 切換模式三 ===
export function toggleMusicPlay3(buttonEl) {
  isMusicPlay3 = !isMusicPlay3;

  if (isMusicPlay3) {
    console.log("🚀 進入音樂演奏模式三 (雙手觸發)");
    buttonEl.classList.add("active-mode");
  } else {
    console.log("🚀 離開音樂演奏模式三");
    buttonEl.classList.remove("active-mode");
    stopAllNotes(); 
    
    // 切換時發送進度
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

export function setMidi3(midiData) {
  // ❌ 已經將降八度統一交給 main.js 處理，這裡不再重複呼叫
  currentMidi = midiData;
  midiNoteIndex = 0;
  console.log("🎼 (Mode 3) MIDI 資料已更新");
  updateProgressBar(0);
}

function triggerNextMidiNoteDual(velocity = 100) {
  if (!isMusicPlay3 || !currentMidi) return;

  const allNotes = getAllNotes();

  if (midiNoteIndex >= allNotes.length) {
      console.log("🏁 (Mode 3) 歌曲演奏完畢");
      window.dispatchEvent(new CustomEvent("songStatus", { detail: { status: "finished" } }));
      updateProgressBar(100);
      return; 
  }

  const firstNote = allNotes[midiNoteIndex];
  const currentNoteTime = firstNote.time;
  const EPSILON = 0.05; 

  console.log(`🚀 Mode 3 雙手觸發: 時間點 ${currentNoteTime.toFixed(2)}s`);
  
  // 🌟 核心修正：解封並呼叫 KTV 渲染引擎
  // 傳入當前第一個音符的時間戳記，讓字幕同步發光
  if (window.renderKTV) {
      window.renderKTV(currentNoteTime);
  }

  // 原本的註解可以刪除或保持
  // updateLyricsDisplay(currentNoteTime, firstNote.name); 

  while (midiNoteIndex < allNotes.length) {
    const note = allNotes[midiNoteIndex];
    if (note.time > currentNoteTime + EPSILON) break;

    // 🌟 3. 呼叫新引擎吹長號！
    playNote(note.midi, velocity);
    activeNotes.add(note.midi);

    // 依照音符原本長度自動停止 (斷奏特性)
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

window.addEventListener("armStraight", (e) => {
  if (isMusicPlay3) { triggerNextMidiNoteDual(127); }
});

window.addEventListener("armBent", (e) => {
  if (isMusicPlay3) { stopAllNotes(); }
});

// 🔥 同步時間監聽器 🔥
window.addEventListener("songStatus", (e) => {
    if (e.detail.status === "reset") {
        if(isMusicPlay3) stopAllNotes(); 
        midiNoteIndex = 0; 
        updateProgressBar(0);
        
    } else if (e.detail.status === "paused") {
        if(isMusicPlay3) stopAllNotes(); 
        
        // 同步進度
        if (e.detail.time !== undefined && currentMidi) {
            const targetTime = e.detail.time;
            const allNotes = getAllNotes();
            let newIndex = allNotes.findIndex(n => n.time >= targetTime);
            if (newIndex === -1) newIndex = allNotes.length;
            
            midiNoteIndex = newIndex;
            
            const percent = (midiNoteIndex / allNotes.length) * 100;
            updateProgressBar(percent);
            
            console.log(`🔄 (Mode 3) 同步進度至: ${targetTime.toFixed(2)}s`);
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

    // 🌟 新增：讓跳轉進度時，字幕也跟著切換到該音符的歌詞
    const currentNote = allNotes[midiNoteIndex];
    if (currentNote && window.renderKTV) {
        window.renderKTV(currentNote.time);
    }
    if(isMusicPlay3) stopAllNotes();
    updateProgressBar(percent * 100);
    
    // const nextNote = allNotes[midiNoteIndex];
    // ⚠️ 一樣要把這裡註解掉，才不會在跳轉進度條的時候當機
    // if (nextNote) updateLyricsDisplay(nextNote.time, nextNote.name);
    
    console.log(`⏩ (Mode 3) 跳轉至: ${midiNoteIndex} / ${allNotes.length}`);
});

export function isInMusicPlay3() { return isMusicPlay3; }