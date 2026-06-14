const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const ui = {
  startPanel: document.getElementById("startPanel"),
  pausePanel: document.getElementById("pausePanel"),
  gameOverPanel: document.getElementById("gameOverPanel"),
  startButton: document.getElementById("startButton"),
  resumeButton: document.getElementById("resumeButton"),
  restartButton: document.getElementById("restartButton"),
  pauseButton: document.getElementById("pauseButton"),
  soundButton: document.getElementById("soundButton"),
  scoreDisplay: document.getElementById("scoreDisplay"),
  tapHint: document.getElementById("tapHint"),
  finalScore: document.getElementById("finalScore"),
  bestScore: document.getElementById("bestScore"),
  resultMessage: document.getElementById("resultMessage"),
};

const WIDTH = canvas.width;
const HEIGHT = canvas.height;
const GROUND_HEIGHT = 105;
const PIPE_WIDTH = 72;
const PIPE_GAP = 178;
const PIPE_SPEED = 175;
const GRAVITY = 1450;
const FLAP_POWER = -455;

let state = "menu";
let score = 0;
let bestScore = Number(localStorage.getItem("flappyBest") || 0);
let pipes = [];
let spawnTimer = 0;
let lastTime = 0;
let worldOffset = 0;
let muted = false;
let audioContext = null;

const bird = {
  x: 112,
  y: HEIGHT * 0.42,
  radius: 18,
  velocity: 0,
  rotation: 0,
  wing: 0,
};

function setVisible(element, visible) {
  element.classList.toggle("hidden", !visible);
}

function resetGame() {
  score = 0;
  pipes = [];
  spawnTimer = 0.8;
  bird.y = HEIGHT * 0.42;
  bird.velocity = 0;
  bird.rotation = 0;
  ui.scoreDisplay.textContent = "0";
}

function startGame() {
  resetGame();
  state = "ready";
  setVisible(ui.startPanel, false);
  setVisible(ui.gameOverPanel, false);
  setVisible(ui.pausePanel, false);
  setVisible(ui.scoreDisplay, true);
  setVisible(ui.tapHint, true);
  setVisible(ui.pauseButton, true);
}

function flap() {
  if (state === "ready") {
    state = "playing";
    setVisible(ui.tapHint, false);
  }
  if (state !== "playing") return;
  bird.velocity = FLAP_POWER;
  bird.rotation = -0.35;
  if ("vibrate" in navigator) navigator.vibrate(8);
  playTone(620, 0.055, "square", 0.045);
}

function togglePause() {
  if (state === "playing" || state === "ready") {
    state = "paused";
    setVisible(ui.pausePanel, true);
    ui.pauseButton.textContent = "▶";
    ui.pauseButton.setAttribute("aria-label", "继续游戏");
  } else if (state === "paused") {
    state = pipes.length ? "playing" : "ready";
    setVisible(ui.pausePanel, false);
    ui.pauseButton.textContent = "Ⅱ";
    ui.pauseButton.setAttribute("aria-label", "暂停游戏");
    lastTime = performance.now();
  }
}

function endGame() {
  if (state === "gameover") return;
  state = "gameover";
  playCrashSound();
  bestScore = Math.max(bestScore, score);
  localStorage.setItem("flappyBest", String(bestScore));
  ui.finalScore.textContent = score;
  ui.bestScore.textContent = bestScore;
  ui.resultMessage.textContent =
    score === 0
      ? "找准节奏，再试一次！"
      : score >= bestScore && score > 2
        ? "新纪录！这一飞很漂亮！"
        : "差一点，再飞一次吧！";
  setVisible(ui.scoreDisplay, false);
  setVisible(ui.pauseButton, false);
  setTimeout(() => setVisible(ui.gameOverPanel, true), 350);
}

function spawnPipe() {
  const minTop = 105;
  const maxTop = HEIGHT - GROUND_HEIGHT - PIPE_GAP - 115;
  const gapTop = minTop + Math.random() * (maxTop - minTop);
  pipes.push({
    x: WIDTH + 20,
    gapTop,
    passed: false,
  });
}

function update(delta) {
  worldOffset = (worldOffset + PIPE_SPEED * delta) % 48;
  bird.wing += delta * 12;

  if (state === "menu") {
    bird.y = HEIGHT * 0.42 + Math.sin(performance.now() / 300) * 8;
    bird.rotation = Math.sin(performance.now() / 500) * 0.06;
    return;
  }

  if (state === "ready") {
    bird.y = HEIGHT * 0.42 + Math.sin(performance.now() / 260) * 7;
    return;
  }

  if (state !== "playing") return;

  bird.velocity += GRAVITY * delta;
  bird.y += bird.velocity * delta;
  bird.rotation = Math.min(1.3, bird.rotation + delta * 2.2);

  spawnTimer -= delta;
  if (spawnTimer <= 0) {
    spawnPipe();
    spawnTimer = 1.45;
  }

  for (const pipe of pipes) {
    pipe.x -= PIPE_SPEED * delta;

    if (!pipe.passed && pipe.x + PIPE_WIDTH < bird.x) {
      pipe.passed = true;
      score += 1;
      ui.scoreDisplay.textContent = score;
      playTone(920, 0.075, "sine", 0.06);
    }

    const withinPipe = bird.x + bird.radius > pipe.x && bird.x - bird.radius < pipe.x + PIPE_WIDTH;
    const hitsVertical = bird.y - bird.radius < pipe.gapTop || bird.y + bird.radius > pipe.gapTop + PIPE_GAP;
    if (withinPipe && hitsVertical) endGame();
  }

  pipes = pipes.filter((pipe) => pipe.x > -PIPE_WIDTH - 10);

  if (bird.y + bird.radius >= HEIGHT - GROUND_HEIGHT || bird.y - bird.radius <= 0) {
    bird.y = Math.min(bird.y, HEIGHT - GROUND_HEIGHT - bird.radius);
    endGame();
  }
}

function drawBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, "#69d5ed");
  sky.addColorStop(0.68, "#b9eff0");
  sky.addColorStop(1, "#e9f7d2");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = "rgba(255,255,255,0.72)";
  drawCloud(65 - worldOffset * 0.12, 118, 1);
  drawCloud(330 - worldOffset * 0.08, 205, 0.7);
  drawCloud(240 - worldOffset * 0.16, 70, 0.52);

  ctx.fillStyle = "#95dfaf";
  for (let x = -64 - (worldOffset * 0.35); x < WIDTH + 80; x += 68) {
    ctx.beginPath();
    ctx.arc(x, HEIGHT - GROUND_HEIGHT + 12, 58, Math.PI, 0);
    ctx.fill();
  }

  ctx.fillStyle = "#65c68c";
  for (let x = -40 - (worldOffset * 0.55); x < WIDTH + 60; x += 52) {
    ctx.fillRect(x, HEIGHT - GROUND_HEIGHT - 42, 34, 44);
    ctx.fillStyle = "#dff5cf";
    ctx.fillRect(x + 7, HEIGHT - GROUND_HEIGHT - 35, 9, 12);
    ctx.fillStyle = "#65c68c";
  }
}

function drawCloud(x, y, scale) {
  ctx.beginPath();
  ctx.arc(x, y, 27 * scale, 0, Math.PI * 2);
  ctx.arc(x + 28 * scale, y - 12 * scale, 35 * scale, 0, Math.PI * 2);
  ctx.arc(x + 66 * scale, y, 29 * scale, 0, Math.PI * 2);
  ctx.fill();
}

function drawPipe(pipe) {
  const capHeight = 34;
  const capOverhang = 7;
  const bottomY = pipe.gapTop + PIPE_GAP;

  drawPipeSection(pipe.x, 0, PIPE_WIDTH, pipe.gapTop, true);
  drawPipeCap(pipe.x - capOverhang, pipe.gapTop - capHeight, PIPE_WIDTH + capOverhang * 2, capHeight);
  drawPipeSection(pipe.x, bottomY, PIPE_WIDTH, HEIGHT - GROUND_HEIGHT - bottomY, false);
  drawPipeCap(pipe.x - capOverhang, bottomY, PIPE_WIDTH + capOverhang * 2, capHeight);
}

function drawPipeSection(x, y, width, height, isTop) {
  const gradient = ctx.createLinearGradient(x, 0, x + width, 0);
  gradient.addColorStop(0, "#56b72e");
  gradient.addColorStop(0.18, "#a9e84d");
  gradient.addColorStop(0.55, "#70cd35");
  gradient.addColorStop(1, "#2b8d25");
  ctx.fillStyle = gradient;
  ctx.strokeStyle = "#225b29";
  ctx.lineWidth = 4;
  ctx.fillRect(x, y, width, height);
  ctx.strokeRect(x, y - (isTop ? 3 : 0), width, height + 3);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillRect(x + 10, y, 7, height);
}

function drawPipeCap(x, y, width, height) {
  const gradient = ctx.createLinearGradient(x, 0, x + width, 0);
  gradient.addColorStop(0, "#55ad2d");
  gradient.addColorStop(0.18, "#b7ed51");
  gradient.addColorStop(0.62, "#67c431");
  gradient.addColorStop(1, "#2b8425");
  ctx.fillStyle = gradient;
  ctx.strokeStyle = "#225b29";
  ctx.lineWidth = 4;
  ctx.fillRect(x, y, width, height);
  ctx.strokeRect(x, y, width, height);
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.fillRect(x + 11, y + 3, 7, height - 6);
}

function drawGround() {
  const y = HEIGHT - GROUND_HEIGHT;
  ctx.fillStyle = "#6ebf38";
  ctx.fillRect(0, y, WIDTH, 18);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, WIDTH, 20);
  ctx.clip();
  ctx.strokeStyle = "#d9f166";
  ctx.lineWidth = 10;
  for (let x = -50 - worldOffset; x < WIDTH + 50; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, y + 20);
    ctx.lineTo(x + 22, y);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = "#e5d77e";
  ctx.fillRect(0, y + 18, WIDTH, GROUND_HEIGHT - 18);
  ctx.fillStyle = "#c4aa57";
  ctx.fillRect(0, y + 18, WIDTH, 5);
  ctx.fillStyle = "rgba(255,255,255,0.2)";
  for (let x = -20; x < WIDTH; x += 34) {
    ctx.fillRect(x, y + 42 + ((x / 34) % 2) * 19, 18, 4);
  }
}

function drawBird() {
  ctx.save();
  ctx.translate(bird.x, bird.y);
  ctx.rotate(bird.rotation);

  const wingY = Math.sin(bird.wing) * 6;

  ctx.strokeStyle = "#18364a";
  ctx.lineWidth = 4;
  ctx.fillStyle = "#fff0a8";
  ctx.beginPath();
  ctx.ellipse(-14, 5 + wingY, 19, 12, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const bodyGradient = ctx.createLinearGradient(0, -20, 0, 22);
  bodyGradient.addColorStop(0, "#ffe759");
  bodyGradient.addColorStop(0.65, "#ffc72f");
  bodyGradient.addColorStop(1, "#ed9320");
  ctx.fillStyle = bodyGradient;
  ctx.beginPath();
  ctx.ellipse(0, 0, 25, 21, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "white";
  ctx.beginPath();
  ctx.ellipse(14, -9, 11, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#18364a";
  ctx.beginPath();
  ctx.arc(17, -7, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ff6542";
  ctx.beginPath();
  ctx.moveTo(17, 1);
  ctx.lineTo(40, 7);
  ctx.lineTo(18, 13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function draw() {
  drawBackground();
  for (const pipe of pipes) drawPipe(pipe);
  drawGround();
  drawBird();
}

function gameLoop(timestamp) {
  const delta = Math.min((timestamp - lastTime) / 1000 || 0, 0.034);
  lastTime = timestamp;
  update(delta);
  draw();
  requestAnimationFrame(gameLoop);
}

function playTone(frequency, duration, type, volume) {
  if (muted) return;
  audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}

function playCrashSound() {
  playTone(180, 0.18, "sawtooth", 0.07);
  setTimeout(() => playTone(95, 0.22, "square", 0.04), 90);
}

function handleAction(event) {
  if (event.target.closest("button")) return;
  if (state === "menu" || state === "gameover" || state === "paused") return;
  event.preventDefault();
  flap();
}

ui.startButton.addEventListener("click", startGame);
ui.restartButton.addEventListener("click", startGame);
ui.resumeButton.addEventListener("click", togglePause);
ui.pauseButton.addEventListener("click", togglePause);
ui.soundButton.addEventListener("click", () => {
  muted = !muted;
  ui.soundButton.classList.toggle("muted", muted);
  ui.soundButton.textContent = muted ? "×" : "♪";
  ui.soundButton.setAttribute("aria-label", muted ? "开启音效" : "关闭音效");
});

document.querySelector(".game-frame").addEventListener("pointerdown", handleAction);

window.addEventListener("keydown", (event) => {
  if (["Space", "ArrowUp"].includes(event.code)) {
    event.preventDefault();
    if (state === "menu") startGame();
    else if (state === "gameover") startGame();
    else flap();
  }
  if (event.code === "KeyP" || event.code === "Escape") togglePause();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && (state === "playing" || state === "ready")) togglePause();
});

window.addEventListener("contextmenu", (event) => event.preventDefault());

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

requestAnimationFrame(gameLoop);
