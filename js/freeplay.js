// 🎵 freeplay.js - 角度變化演奏模式 (F3 ~ Bb3 局部滑音測試版)
import { playNote, releaseNote } from "./audioManager.js";

let isFreePlay = false;
let activeNotes = new Set();

/**
 * 🌟 局部音階測試：只保留 F3 到 Bb3 (6 個半音)
 * 對應長號第 6 把位到第 1 把位
 */
const NOTE_SEQUENCE = [53, 54, 55, 56, 57, 58]; 
const NOTE_NAMES = ["F", "Gb", "G", "Ab", "A", "Bb↑"];

// 預設從第一把位 (Bb3, 陣列最後一個最高音，手臂最彎) 開始
let currentNoteIndex = NOTE_SEQUENCE.length - 1; 
let lastPlayedAngle = null;

// 觸發角度門檻維持 5 度，保持滑音綿密感
const ANGLE_STEP = 5; 

export function toggleFreePlay(buttonEl) {
  isFreePlay = !isFreePlay;
  if (isFreePlay) {
    console.log("✅ 進入自由演奏模式 (局部滑音測試：F ~ Bb)");
    buttonEl.classList.add("active-mode");
    enableFreePlay();
  } else {
    buttonEl.classList.remove("active-mode");
    disableFreePlay();
    window.dispatchEvent(new CustomEvent("updateNoteDisplay", { detail: { text: "" } }));
  }
}

function enableFreePlay() {
  lastPlayedAngle = null; 
  window.addEventListener("angleUpdate", onAngleUpdate);
}

function disableFreePlay() {
  activeNotes.forEach((note) => releaseNote(note));
  activeNotes.clear();
  window.removeEventListener("angleUpdate", onAngleUpdate);
}

function onAngleUpdate(e) {
  if (!isFreePlay) return;
  const currentAngle = e.detail.angle;

  if (lastPlayedAngle === null) {
    lastPlayedAngle = currentAngle;
    return;
  }

  const diff = Math.abs(currentAngle - lastPlayedAngle);

  if (diff >= ANGLE_STEP) {
    
    // 長號物理方向，並加入邊界限制
    if (currentAngle > lastPlayedAngle) {
        // 手臂伸直 (拉管往外推) -> 聲音變低
        currentNoteIndex--;
    } else {
        // 手臂收回 (拉管往內收) -> 聲音變高
        currentNoteIndex++;
    }

    // 🛑 邊界卡榫：鎖死在 F ~ Bb
    if (currentNoteIndex < 0) {
        currentNoteIndex = 0;
    } else if (currentNoteIndex >= NOTE_SEQUENCE.length) {
        currentNoteIndex = NOTE_SEQUENCE.length - 1;
    }

    const note = NOTE_SEQUENCE[currentNoteIndex];
    const noteName = NOTE_NAMES[currentNoteIndex];

    playNoteOnce(note);

    window.dispatchEvent(new CustomEvent("updateNoteDisplay", { 
        detail: { 
            text: `${noteName} (${Math.round(currentAngle)}°)` 
        } 
    }));

    lastPlayedAngle = currentAngle;
  }
}

function playNoteOnce(note, velocity = 100) {
  activeNotes.forEach(n => releaseNote(n));
  activeNotes.clear();

  playNote(note, velocity);
  activeNotes.add(note);

  setTimeout(() => {
    if (activeNotes.has(note)) {
      releaseNote(note);
      activeNotes.delete(note);
    }
  }, 500); 
}

export function isInFreePlay() {
  return isFreePlay;
}