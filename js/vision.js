// js/vision.js

// 🌟 1. 確保成功匯入 recordLatency
import { recordFrame, recordLatency } from "./performanceMonitor.js";
let videoStream = null;
let camera = null;

console.log("✅ vision.js (No Mouth Detection) loaded!");

// === 抓取 HTML 元素 ===
const videoElement = document.querySelector(".input_video");
const canvasElement = document.querySelector(".output_canvas");
const canvasCtx = canvasElement.getContext("2d");

canvasElement.width = 1280;
canvasElement.height = 720;
videoElement.style.display = "none";

// === MediaPipe Pose (只保留骨架偵測) ===
const pose = new Pose({
  locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`,
});

pose.setOptions({
  modelComplexity: 1,       // 🔥 優化 1：從 1 改成 0 (Lite 模型)，大幅提升 FPS
  smoothLandmarks: true,    
  enableSegmentation: false,
  minDetectionConfidence: 0.5, 
  minTrackingConfidence: 0.5, 
});

// === 狀態變數 ===
let armState = { left: "bent", right: "bent" };
let lastChangeTime = { left: 0, right: 0 };
let lastFrameTime = 0;
const COOLDOWN_MS = 80;  
const FRAME_INTERVAL = 30; 

const ANGLE_TRIGGER_ON = 110;   
const ANGLE_TRIGGER_OFF = 90;  

// 停止手勢變數
let stopGestureStartTime = 0;
const STOP_GESTURE_ANGLE = 150;
const STOP_GESTURE_DURATION = 1000; // 1秒觸發
let stopSignalSent = false;

let currentNoteText = ""; 
let isSongFinished = false;

// 監聽事件
window.addEventListener("updateNoteDisplay", (e) => { currentNoteText = e.detail.text; });
window.addEventListener("songStatus", (e) => {
    if (e.detail.status === "finished") isSongFinished = true;
    else if (e.detail.status === "reset") isSongFinished = false;
});

function calculateAngle(a, b, c) {
  if (!a || !b || !c) return 0;
  const radians = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  let angle = Math.abs((radians * 180.0) / Math.PI);
  if (angle > 180.0) angle = 360 - angle;
  return angle;
}

// === 主邏輯 ===
pose.onResults((poseResults) => {
  // 🌟 記錄 AI 開始處理這幀畫面的時間
  const nowFrame = performance.now(); 
  
  if (nowFrame - lastFrameTime < FRAME_INTERVAL) return;
  lastFrameTime = nowFrame;

  recordFrame(); // 紀錄總幀數

  // 1. 繪製背景與影像
  canvasCtx.save();
  canvasCtx.setTransform(-1, 0, 0, 1, canvasElement.width, 0);
  canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
  
  if (poseResults.image) {
      canvasCtx.drawImage(poseResults.image, 0, 0, canvasElement.width, canvasElement.height);
  }

  // 2. 骨架偵測邏輯
  if (poseResults.poseLandmarks) {
      const lm = poseResults.poseLandmarks;

      const leftScore = lm[15]?.visibility || 0;
      const rightScore = lm[16]?.visibility || 0;
      const THRESHOLD = 0.7; 

      const leftVisible = leftScore > THRESHOLD;
      const rightVisible = rightScore > THRESHOLD;

      const left = { shoulder: lm[11], elbow: lm[13], wrist: lm[15] };
      const right = { shoulder: lm[12], elbow: lm[14], wrist: lm[16] };
      const now = performance.now();

      let leftAngle = 0;
      let rightAngle = 0;

      // --- 左手 ---
      if (leftVisible) {
          leftAngle = calculateAngle(left.shoulder, left.elbow, left.wrist);
          
          drawLine(left.shoulder, left.elbow, "yellow");
          drawLine(left.elbow, left.wrist, "yellow");
          
          const dotColor = (armState.left === "straight") ? "red" : "white";
          drawPoint(left.wrist, dotColor);

          window.dispatchEvent(new CustomEvent("angleUpdate", { detail: { hand: "left", angle: leftAngle } }));
          
          if (leftAngle > ANGLE_TRIGGER_ON && armState.left !== "straight" && now - lastChangeTime.left > COOLDOWN_MS) {
              armState.left = "straight"; lastChangeTime.left = now;
              
              // 🌟 2. 計算運算延遲並記錄
              const logicLatency = performance.now() - nowFrame;
              recordLatency(logicLatency);

              window.dispatchEvent(new CustomEvent("armStraight", { detail: { hand: "left", angle: leftAngle } }));
          } else if (leftAngle < ANGLE_TRIGGER_OFF && armState.left !== "bent" && now - lastChangeTime.left > COOLDOWN_MS) {
              armState.left = "bent"; lastChangeTime.left = now;
              window.dispatchEvent(new CustomEvent("armBent", { detail: { hand: "left", angle: leftAngle } }));
          }
      }

      // --- 右手 ---
      if (rightVisible) {
          rightAngle = calculateAngle(right.shoulder, right.elbow, right.wrist);
          
          drawLine(right.shoulder, right.elbow, "cyan");
          drawLine(right.elbow, right.wrist, "cyan");

          const dotColor = (armState.right === "straight") ? "red" : "white";
          drawPoint(right.wrist, dotColor);

          window.dispatchEvent(new CustomEvent("angleUpdate", { detail: { hand: "right", angle: rightAngle } }));
          
          if (rightAngle > ANGLE_TRIGGER_ON && armState.right !== "straight" && now - lastChangeTime.right > COOLDOWN_MS) {
              armState.right = "straight"; lastChangeTime.right = now;
              
              // 🌟 2. 計算運算延遲並記錄
              const logicLatency = performance.now() - nowFrame;
              recordLatency(logicLatency);

              window.dispatchEvent(new CustomEvent("armStraight", { detail: { hand: "right", angle: rightAngle } }));
          } else if (rightAngle < ANGLE_TRIGGER_OFF && armState.right !== "bent" && now - lastChangeTime.right > COOLDOWN_MS) {
              armState.right = "bent"; lastChangeTime.right = now;
              window.dispatchEvent(new CustomEvent("armBent", { detail: { hand: "right", angle: rightAngle } }));
          }
      }

      // 停止手勢偵測邏輯 (1秒無動畫版)
      if (leftVisible && rightVisible && leftAngle > STOP_GESTURE_ANGLE && rightAngle > STOP_GESTURE_ANGLE) {
          if (stopGestureStartTime === 0) {
              stopGestureStartTime = now;
              stopSignalSent = false;
          }
          const elapsed = now - stopGestureStartTime;
          
          if (elapsed >= STOP_GESTURE_DURATION) {
              if (!stopSignalSent) {
                  window.dispatchEvent(new CustomEvent("forceStopSound"));
                  stopSignalSent = true;
              }
              canvasCtx.save();
              canvasCtx.setTransform(1, 0, 0, 1, 0, 0); 
              canvasCtx.fillStyle = "red";
              canvasCtx.font = "bold 50px Arial";
              canvasCtx.textAlign = "center";
              canvasCtx.fillText("🛑 已停止聲音", canvasElement.width / 2, canvasElement.height / 2);
              canvasCtx.restore();
          }
      } else {
          stopGestureStartTime = 0;
          stopSignalSent = false;
      }
  }

  // 3. 畫出文字資訊
  restoreCanvasAndDrawInfo(canvasCtx);
});

function restoreCanvasAndDrawInfo(ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); 
    
    if (isSongFinished) {
        ctx.textAlign = "center";
        ctx.font = "bold 150px Arial";
        ctx.fillStyle = "#00FF00"; 
        ctx.strokeStyle = "black";
        ctx.lineWidth = 5;
        const centerX = canvasElement.width / 2;
        const centerY = canvasElement.height / 2;
        ctx.strokeText("完 成", centerX, centerY);
        ctx.fillText("完 成", centerX, centerY);
    } 
    else if (currentNoteText) {
        ctx.textAlign = "center"; 
        ctx.font = "bold 80px Arial";
        ctx.fillStyle = "yellow";
        ctx.strokeStyle = "black";
        ctx.lineWidth = 3;
        const textX = canvasElement.width / 2;
        const textY = 150;
        ctx.strokeText(currentNoteText, textX, textY);
        ctx.fillText(currentNoteText, textX, textY);
    }
    ctx.restore();
}

function drawLine(a, b, color) {
  if (!a || !b) return;
  canvasCtx.strokeStyle = color;
  canvasCtx.lineWidth = 4;
  canvasCtx.beginPath();
  canvasCtx.moveTo(a.x * canvasElement.width, a.y * canvasElement.height);
  canvasCtx.lineTo(b.x * canvasElement.width, b.y * canvasElement.height);
  canvasCtx.stroke();
}

function drawPoint(p, color) {
    if (!p) return;
    canvasCtx.fillStyle = color;
    canvasCtx.beginPath();
    canvasCtx.arc(p.x * canvasElement.width, p.y * canvasElement.height, 20, 0, 2 * Math.PI);
    canvasCtx.fill();
    canvasCtx.strokeStyle = "black";
    canvasCtx.lineWidth = 1;
    canvasCtx.stroke();
}

let frameCounter = 0; 
async function startCamera() {
  try {
    // 🔥 優化 2：將攝影機解析度從 1280x720 降到 640x480，減輕 AI 負擔
    videoStream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    videoElement.srcObject = videoStream;
    camera = new Camera(videoElement, {
      onFrame: async () => {
        frameCounter++;
        // 🔥 優化 3：註解掉限制一半幀數的邏輯，讓畫面全速更新
        // if (frameCounter % 2 !== 0) return; 
        
        await pose.send({ image: videoElement });
      },
      width: 640,
      height: 480,
    });
    camera.start();
    console.log("📷 Camera started");
  } catch (err) {
    console.error("❌ 無法啟動攝影機:", err);
  }
}
function stopCamera() {
  if (camera) camera.stop();
  if (videoStream) videoStream.getTracks().forEach((t) => t.stop());
}
window.startCamera = startCamera;
window.stopCamera = stopCamera;
startCamera();