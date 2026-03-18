// js/midiPlayer.js

// 🌟 修正 1：除了發聲函數，把真正的時鐘 (audioCtx) 也一起 import 進來！
import { playNote, releaseNote, audioCtx } from "./audioManager.js";

let currentMidi = null;
let startTime = 0;
let pauseTime = 0;
let isPlaying = false;

let scheduledEvents = [];
let activeNotes = new Set();

let globalVelocityMultiplier = 1.0;

let manualPlayMode = false;
let manualTimeIndex = 0;
let manualTimeList = [];

// 🌟 修正 2：已經刪除原本偷偷建立 AudioContext 的錯誤函數

// 🌟 核心：解析 MIDI 檔案
function parseMidiFile(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = function (e) {
      const data = new Uint8Array(e.target.result);
      const midi = new Midi(data); // 依賴 @tonejs/midi
      resolve(midi);
    };
    reader.readAsArrayBuffer(file);
  });
}

// 🌟 自動預覽播放
function playMidi(midi) {
  stopMidiPlayback();
  
  // 確保音源時鐘已經準備好
  if (!audioCtx) {
      console.warn("⚠️ 音源時鐘尚未啟動！");
      return;
  }

  currentMidi = midi;
  isPlaying = true;
  startTime = audioCtx.currentTime; // 使用 SoundFont 的真實時間！
  pauseTime = 0;

  scheduledEvents = [];
  activeNotes.clear();

  prepareManualTimeList();
  scheduleAllNotes();
}

function scheduleAllNotes() {
  const whenStart = startTime;

  currentMidi.tracks.forEach((track) => {
    track.notes.forEach((note) => {
      const noteStart = note.time + whenStart;
      const noteEnd = note.time + note.duration + whenStart;
      const midiNumber = note.midi;
      const velocity = note.velocity * 127;
      const actualVelocity = Math.min(velocity * globalVelocityMultiplier, 127);

      const onId = scheduleAt(noteStart, () => {
        if (!isPlaying) return;
        releaseNote(midiNumber); // 先確保沒有殘留音
        playNote(midiNumber, actualVelocity); // 呼叫 SpessaSynth 吹長號
        activeNotes.add(midiNumber);
      });

      const offId = scheduleAt(noteEnd, () => {
        releaseNote(midiNumber); // 呼叫 SpessaSynth 停止聲音
        activeNotes.delete(midiNumber);
      });

      scheduledEvents.push(onId, offId);
    });
  });
}

function scheduleAt(timeInAudioCtx, callback) {
  if (!audioCtx) return;
  // 計算距離現在還要等多久 (毫秒)
  const delay = Math.max(0, (timeInAudioCtx - audioCtx.currentTime) * 1000);
  return setTimeout(callback, delay);
}

function stopMidiPlayback() {
  isPlaying = false;
  scheduledEvents.forEach(clearTimeout);
  scheduledEvents = [];

  for (const note of activeNotes) {
    releaseNote(note); // 停止所有正在發聲的長號
  }
  activeNotes.clear();
}

function pauseMidiPlayback() {
  if (!isPlaying || !audioCtx) return;
  pauseTime = audioCtx.currentTime - startTime;
  stopMidiPlayback();
}

function resumeMidiPlayback() {
  if (!currentMidi || isPlaying || !audioCtx) return;
  isPlaying = true;
  startTime = audioCtx.currentTime - pauseTime;
  scheduledEvents = [];
  activeNotes.clear();
  scheduleRemainingNotes();
}

function scheduleRemainingNotes() {
  const whenStart = startTime;

  currentMidi.tracks.forEach((track) => {
    track.notes.forEach((note) => {
      const noteStart = note.time + whenStart;
      const noteEnd = note.time + note.duration + whenStart;
      if (noteStart >= audioCtx.currentTime) {
        const midiNumber = note.midi;
        const velocity = note.velocity * 127;
        const actualVelocity = Math.min(velocity * globalVelocityMultiplier, 127);

        const onId = scheduleAt(noteStart, () => {
          if (!isPlaying) return;
          releaseNote(midiNumber);
          playNote(midiNumber, actualVelocity);
          activeNotes.add(midiNumber);
        });

        const offId = scheduleAt(noteEnd, () => {
          releaseNote(midiNumber);
          activeNotes.delete(midiNumber);
        });

        scheduledEvents.push(onId, offId);
      }
    });
  });
}

function setGlobalVelocityMultiplier(multiplier) {
  globalVelocityMultiplier = multiplier;
}

function setMidiProgress(percent) {
  if (!currentMidi) return;
  const maxTime = Math.max(
    ...currentMidi.tracks.flatMap((t) =>
      t.notes.map((n) => n.time + n.duration)
    )
  );
  pauseTime = maxTime * percent;
  resumeMidiPlayback();
}

function prepareManualTimeList() {
  if (!currentMidi) return;
  manualTimeIndex = 0;
  manualTimeList = [];
  const times = new Set();
  currentMidi.tracks.forEach((track) => {
    track.notes.forEach((note) => times.add(note.time));
  });
  manualTimeList = Array.from(times).sort((a, b) => a - b);
}

function manualPlayNextNote(velocity) {
  if (!currentMidi) return;
  if (manualTimeList.length === 0) prepareManualTimeList();
  if (manualTimeIndex >= manualTimeList.length) manualTimeIndex = 0;
  
  const targetTime = manualTimeList[manualTimeIndex++];
  const notesToPlay = [];
  
  currentMidi.tracks.forEach((track) => {
    track.notes.forEach((note) => {
      if (note.time === targetTime) notesToPlay.push(note);
    });
  });
  
  notesToPlay.forEach((note) => {
    const midiNumber = note.midi;
    const actualVelocity = Math.min(velocity * globalVelocityMultiplier, 127);
    releaseNote(midiNumber);
    playNote(midiNumber, actualVelocity);
  });
}

function setManualPlayMode(mode) {
  manualPlayMode = mode;
  if (manualPlayMode && currentMidi) prepareManualTimeList();
}

function isManualPlayMode() {
  return manualPlayMode;
}

function setCurrentMidiAndTarget(midi) {
  currentMidi = midi;
  prepareManualTimeList();
}

function midiPlayerIsPlaying() {
  return isPlaying;
}

export { midiPlayerIsPlaying };

export {
  parseMidiFile,
  playMidi,
  stopMidiPlayback,
  pauseMidiPlayback,
  resumeMidiPlayback,
  setMidiProgress,
  setGlobalVelocityMultiplier,
  manualPlayNextNote,
  setManualPlayMode,
  isManualPlayMode,
  setCurrentMidiAndTarget,
};