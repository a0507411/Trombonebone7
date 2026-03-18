// js/transpose.js

export function autoTransposeIfHigh(midiData) {
  // 防呆：確保讀進來的 MIDI 資料是完整的
  if (!midiData || !midiData.header || !midiData.tracks) return midiData;

  // 1. 取得 BPM 與拍號，若檔案沒寫則預設為 120 BPM 與 4/4 拍
  const bpm = midiData.header.tempos[0]?.bpm || 120;
  const timeSig = midiData.header.timeSignatures[0]?.timeSignature || [4, 4];
  
  // 2. 計算「兩小節」的時間長度 (秒)
  const secondsPerBeat = 60 / bpm;
  const oneMeasureDuration = secondsPerBeat * timeSig[0]; // 一小節的長度
  const twoMeasuresDuration = oneMeasureDuration * 2;     // 🌟 核心修改：偵測前兩小節！

  console.log(`🔍 開始偵測前兩小節 (0 ~ ${twoMeasuresDuration.toFixed(2)}秒) 是否需要降音...`);

  // 3. 檢查每個軌道並執行降八度
  midiData.tracks.forEach((track, index) => {
    let shouldTransposeThisTrack = false;
    
    for (const note of track.notes) {
      // 🌟 只要音符時間超過了「前兩小節」，就不再往下檢查了
      if (note.time > twoMeasuresDuration) break; 
      
      // 如果在這兩小節內，發現有音高超過 65 (也就是 F4 音) 的音符，就認定這軌太高
      if (note.midi > 65) { 
          shouldTransposeThisTrack = true; 
          break; 
      }
    }
    
    // 如果該軌道被判定為「太高」，就把整軌「所有」的音符都降 12 個半音 (一個八度)
    if (shouldTransposeThisTrack) { 
        track.notes.forEach(note => { 
            note.midi -= 12; 
        }); 
        console.log(`🔽 軌道 ${index} 偵測到高音，已自動降八度！`);
    }
  });

  return midiData; // 把處理過的新資料還給系統
}