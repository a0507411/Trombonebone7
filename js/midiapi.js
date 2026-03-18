// 🎵 midiapi.js — 專門負責呼叫 iMuse MIDI API

// 取得 MIDI 清單
export async function fetchMidiList() {
  try {
    const response = await fetch("https://imuse.ncnu.edu.tw/Midi-library/api/midis");
    if (!response.ok) throw new Error("API 回傳錯誤：" + response.status);
    const data = await response.json();
    console.log("✅ 抓取到 MIDI 清單：", data);
    return data.items || [];
  } catch (err) {
    console.error("❌ 無法抓取 MIDI 清單：", err);
    return [];
  }
}

// 下載指定 id 的 MIDI 檔案
export async function downloadMidiFile(id) {
  const downloadUrl = `https://imuse.ncnu.edu.tw/Midi-library/api/midis/${id}/download`;
  try {
    console.log(`🎵 正在下載 MIDI：${downloadUrl}`);
    const response = await fetch(downloadUrl);
    if (!response.ok) throw new Error("下載失敗：" + response.status);

    const arrayBuffer = await response.arrayBuffer();
    const fileBlob = new Blob([arrayBuffer], { type: "audio/midi" });

    // ✅ 回傳 Blob 給 main.js 使用
    return fileBlob;
  } catch (err) {
    console.error("❌ 下載 MIDI 錯誤：", err);
    throw err;
  }
}

// 🌟 新增：自動尋找並下載指定的預設歌曲 (例如：望春風)
export async function fetchMidiByName(targetName = "望春風") {
  try {
    console.log(`🔍 正在從資料庫尋找預設歌曲：《${targetName}》...`);
    
    // 1. 呼叫您上面寫好的函數，先取得所有 MIDI 清單
    const items = await fetchMidiList();

    // 2. 在清單中尋找標題 (title) 或檔名包含「望春風」的歌曲
    // (注意：這裡的 item.title 需依照您 API 實際回傳的 JSON 欄位名稱來調整)
    const targetSong = items.find(item => 
        (item.title && item.title.includes(targetName)) || 
        (item.filename && item.filename.includes(targetName))
    );

    if (!targetSong) {
        console.warn(`⚠️ 資料庫中找不到名為「${targetName}」的歌曲！`);
        return null;
    }

    console.log(`🎯 找到目標歌曲！ID: ${targetSong.id}，準備下載檔案...`);

    // 3. 取得 ID 後，呼叫您原本寫好的下載函數，把它變成 Blob
    const fileBlob = await downloadMidiFile(targetSong.id);
    
    // 4. 打包回傳：除了回傳音樂檔(Blob)，順便把歌曲資訊傳出去，方便畫面顯示歌名
    return {
        blob: fileBlob,
        songInfo: targetSong
    };

  } catch (err) {
    console.error(`❌ 自動載入《${targetName}》失敗：`, err);
    return null;
  }
}