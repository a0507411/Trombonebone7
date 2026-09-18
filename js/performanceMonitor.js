// js/performanceMonitor.js

let isTesting = false;
let isWaitingForFirstNote = false;
let totalFrames = 0;
let testStartTime = 0;
let uiButton = null;

// 🌟 新增：用來存放每一顆音符的延遲數據
let latencyRecords = []; 

export function initPerformanceTest(buttonId) {
    uiButton = document.getElementById(buttonId);
    if (!uiButton) return;

    uiButton.addEventListener("click", () => {
        if (!isTesting && !isWaitingForFirstNote) {
            preparePerformanceTest();
        } else {
            stopPerformanceTest();
        }
    });
}

export function recordFrame() {
    if (isTesting) totalFrames++;
}

// 🌟 新增：外部呼叫這個函數，把延遲時間存起來
export function recordLatency(latencyInMs) {
    if (isTesting) {
        latencyRecords.push(latencyInMs);
    }
}

export function startTheClock() {
    if (isWaitingForFirstNote) {
        isWaitingForFirstNote = false;
        isTesting = true;
        totalFrames = 0;
        latencyRecords = []; // 🌟 開始計時前，清空延遲紀錄
        testStartTime = performance.now();
        
        if (uiButton) {
            uiButton.innerText = "測試中...（歌曲結束自動結算）";
            uiButton.style.backgroundColor = "#ff4c4c"; 
        }
    }
}

function preparePerformanceTest() {
    isWaitingForFirstNote = true;
    if (uiButton) {
        uiButton.innerText = "等待演奏第一個音符...";
        uiButton.style.backgroundColor = "#ffcc00"; 
        uiButton.style.color = "black";
    }
}

function stopPerformanceTest() {
    if (!isTesting && !isWaitingForFirstNote) return;

    const isActualTesting = isTesting;
    isTesting = false;
    isWaitingForFirstNote = false;
    
    const testEndTime = performance.now();
    const durationInSeconds = (testEndTime - testStartTime) / 1000;
    
    if (!isActualTesting || durationInSeconds <= 0) {
        alert("測試已取消（未偵測到演奏開始）");
        resetButton();
        return;
    }

    const averageFPS = totalFrames / durationInSeconds;
    resetButton();

    // 🌟 結算延遲數據
    let avgLatency = 0;
    let maxLatency = 0;
    if (latencyRecords.length > 0) {
        const totalLatency = latencyRecords.reduce((sum, val) => sum + val, 0);
        avgLatency = totalLatency / latencyRecords.length;
        maxLatency = Math.max(...latencyRecords); // 找出最卡的一瞬間
    }

    // 🌟 更新報告文字，加入延遲數據
    const reportMessage = `
📊 效能與延遲測試報告 📊
----------------------
(從第一個音符開始計算)
有效演奏時長：${durationInSeconds.toFixed(2)} 秒
總渲染幀數：${totalFrames} 幀
平均畫面流暢度：${averageFPS.toFixed(2)} FPS
----------------------
🎵 動作至發聲運算延遲：
平均延遲：${avgLatency.toFixed(2)} 毫秒 (ms)
峰值延遲：${maxLatency.toFixed(2)} 毫秒 (ms)
    `;
    alert(reportMessage);
}

function resetButton() {
    if (uiButton) {
        uiButton.innerText = "效能測試：開始";
        uiButton.style.backgroundColor = "";
        uiButton.style.color = "";
    }
}

window.addEventListener("songStatus", (e) => {
    if (e.detail.status === "finished" && isTesting) stopPerformanceTest();
});

window.addEventListener("armStraight", () => {
    startTheClock(); 
});