"use strict";

const W = 720;
const H = 520;
const TAU = Math.PI * 2;

const stage = document.querySelector("#stage");
const ctx = stage.getContext("2d", { willReadFrequently: true });
const chart = document.querySelector("#energyChart");
const chartCtx = chart.getContext("2d");
const video = document.querySelector("#cameraPreview");

const els = {
  shapeSelect: document.querySelector("#shapeSelect"),
  initModeSelect: document.querySelector("#initModeSelect"),
  pointCountSlider: document.querySelector("#pointCountSlider"),
  thresholdSlider: document.querySelector("#thresholdSlider"),
  invertToggle: document.querySelector("#invertToggle"),
  largestToggle: document.querySelector("#largestToggle"),
  edgeWeightSlider: document.querySelector("#edgeWeightSlider"),
  alphaSlider: document.querySelector("#alphaSlider"),
  betaSlider: document.querySelector("#betaSlider"),
  speedSlider: document.querySelector("#speedSlider"),
  showEdgesToggle: document.querySelector("#showEdgesToggle"),
  showTrailToggle: document.querySelector("#showTrailToggle"),
  resetSnakeButton: document.querySelector("#resetSnakeButton"),
  stepButton: document.querySelector("#stepButton"),
  runButton: document.querySelector("#runButton"),
  uploadInput: document.querySelector("#uploadInput"),
  cameraButton: document.querySelector("#cameraButton"),
  captureButton: document.querySelector("#captureButton"),
  drawButton: document.querySelector("#drawButton"),
  finishDrawButton: document.querySelector("#finishDrawButton"),
  clearDrawButton: document.querySelector("#clearDrawButton"),
  extractButton: document.querySelector("#extractButton"),
  sourceBadge: document.querySelector("#sourceBadge"),
  iterationBadge: document.querySelector("#iterationBadge"),
  distanceMetric: document.querySelector("#distanceMetric"),
  statusText: document.querySelector("#statusText")
};

const sourceCanvas = document.createElement("canvas");
sourceCanvas.width = W;
sourceCanvas.height = H;
const sourceCtx = sourceCanvas.getContext("2d", { willReadFrequently: true });

const maskCanvas = document.createElement("canvas");
maskCanvas.width = W;
maskCanvas.height = H;
const maskCtx = maskCanvas.getContext("2d", { willReadFrequently: true });

const state = {
  sourceType: "builtin",
  currentShape: "leaf",
  running: false,
  iteration: 0,
  snake: [],
  initialSnake: [],
  trail: [],
  edgePixels: [],
  edgeMap: new Uint8Array(W * H),
  outerContour: [],
  targetSnake: [],
  mask: new Uint8Array(W * H),
  uploadedImage: null,
  cameraStream: null,
  freehandMode: false,
  freehandDrawing: false,
  freehandPoints: [],
  draggingIndex: -1,
  energyHistory: [],
  lastDistance: 0,
  lastMove: 0,
  stableCount: 0,
  matrixCache: null,
  statusOverride: "",
  lastBounds: { cx: W / 2, cy: H / 2, rx: 190, ry: 150 }
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function cornerDot(prev, current, next) {
  const ax = prev.x - current.x;
  const ay = prev.y - current.y;
  const bx = next.x - current.x;
  const by = next.y - current.y;
  const denom = Math.hypot(ax, ay) * Math.hypot(bx, by);
  if (denom < 1e-6) return -1;
  return clamp((ax * bx + ay * by) / denom, -1, 1);
}

function drawBuiltinShape(name) {
  exitFreehandMode(false);
  applyShapePreset(name);
  state.currentShape = name;
  els.invertToggle.checked = false;
  els.thresholdSlider.value = "128";
  sourceCtx.clearRect(0, 0, W, H);
  const grad = sourceCtx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "#151c24");
  grad.addColorStop(1, "#0c1015");
  sourceCtx.fillStyle = grad;
  sourceCtx.fillRect(0, 0, W, H);

  sourceCtx.save();
  sourceCtx.translate(W / 2, H / 2);
  sourceCtx.fillStyle = "#e9ece7";
  sourceCtx.strokeStyle = "#ffffff";
  sourceCtx.lineWidth = 3;
  sourceCtx.shadowColor = "rgba(79, 209, 179, 0.24)";
  sourceCtx.shadowBlur = 24;

  if (name === "leaf") {
    sourceCtx.beginPath();
    sourceCtx.moveTo(-210, 16);
    sourceCtx.bezierCurveTo(-120, -150, 105, -180, 220, -8);
    sourceCtx.bezierCurveTo(102, 162, -112, 146, -210, 16);
    sourceCtx.closePath();
    sourceCtx.fill();
    sourceCtx.stroke();
    sourceCtx.shadowBlur = 0;
    sourceCtx.strokeStyle = "rgba(20, 34, 34, 0.28)";
    sourceCtx.lineWidth = 2;
    sourceCtx.beginPath();
    sourceCtx.moveTo(-178, 18);
    sourceCtx.bezierCurveTo(-48, 6, 78, 4, 190, -4);
    sourceCtx.stroke();
  } else if (name === "bottle") {
    sourceCtx.beginPath();
    sourceCtx.moveTo(-58, -205);
    sourceCtx.lineTo(58, -205);
    sourceCtx.bezierCurveTo(50, -158, 50, -128, 82, -94);
    sourceCtx.bezierCurveTo(134, -39, 132, 98, 88, 174);
    sourceCtx.bezierCurveTo(38, 205, -42, 205, -88, 174);
    sourceCtx.bezierCurveTo(-132, 98, -134, -39, -82, -94);
    sourceCtx.bezierCurveTo(-50, -128, -50, -158, -58, -205);
    sourceCtx.closePath();
    sourceCtx.fill();
    sourceCtx.stroke();
  } else if (name === "crescent") {
    sourceCtx.beginPath();
    sourceCtx.arc(-26, 0, 180, -1.36, 1.36, false);
    sourceCtx.bezierCurveTo(85, 132, 118, 56, 106, 0);
    sourceCtx.bezierCurveTo(118, -56, 85, -132, -26, -176);
    sourceCtx.closePath();
    sourceCtx.fill();
    sourceCtx.stroke();
  } else {
    drawGear(sourceCtx, 0, 0, 72, 160, 14);
    sourceCtx.fill();
    sourceCtx.stroke();
    sourceCtx.globalCompositeOperation = "destination-out";
    sourceCtx.beginPath();
    sourceCtx.arc(0, 0, 54, 0, TAU);
    sourceCtx.fill();
    sourceCtx.globalCompositeOperation = "source-over";
    sourceCtx.strokeStyle = "#ffffff";
    sourceCtx.beginPath();
    sourceCtx.arc(0, 0, 54, 0, TAU);
    sourceCtx.stroke();
  }
  sourceCtx.restore();

  computeMaskFromSource(false);
  state.sourceType = "builtin";
  els.sourceBadge.textContent = "内置形状";
}

function applyFreehandPreset() {
  els.pointCountSlider.value = "72";
  els.edgeWeightSlider.value = "0.9";
  els.alphaSlider.value = "0.035";
  els.betaSlider.value = "0.035";
  els.speedSlider.value = "5";
}

function applyShapePreset(name) {
  if (name === "gear") {
    els.pointCountSlider.value = "96";
    els.edgeWeightSlider.value = "1.18";
    els.alphaSlider.value = "0.02";
    els.betaSlider.value = "0.012";
    els.speedSlider.value = "4";
    return;
  }

  els.pointCountSlider.value = name === "bottle" ? "64" : "56";
  els.edgeWeightSlider.value = "0.72";
  els.alphaSlider.value = "0.04";
  els.betaSlider.value = "0.07";
  els.speedSlider.value = "5";
}

function drawGear(context, cx, cy, innerRadius, outerRadius, teeth) {
  context.beginPath();
  for (let i = 0; i < teeth * 2; i += 1) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const a = -Math.PI / 2 + (i / (teeth * 2)) * TAU;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
}

function computeMaskFromSource(autoThreshold) {
  const data = sourceCtx.getImageData(0, 0, W, H).data;
  const gray = new Uint8Array(W * H);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 1) {
    gray[j] = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
  }

  if (autoThreshold) {
    els.thresholdSlider.value = String(otsu(gray));
  }
  const threshold = Number(els.thresholdSlider.value);
  const invert = els.invertToggle.checked;
  const mask = new Uint8Array(W * H);

  for (let i = 0; i < gray.length; i += 1) {
    mask[i] = invert ? (gray[i] < threshold ? 1 : 0) : (gray[i] > threshold ? 1 : 0);
  }

  state.mask = els.largestToggle.checked ? largestComponent(mask) : mask;
  drawMaskPreview();
  buildEdgesFromMask();
  state.lastBounds = estimateBoundsFromMask(state.mask);
  resetSnake();
}

function otsu(gray) {
  const hist = new Array(256).fill(0);
  for (let i = 0; i < gray.length; i += 1) hist[gray[i]] += 1;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i += 1) sum += i * hist[i];
  let sumB = 0;
  let wB = 0;
  let maxVariance = -1;
  let threshold = 128;
  for (let i = 0; i < 256; i += 1) {
    wB += hist[i];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += i * hist[i];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const variance = wB * wF * (mB - mF) * (mB - mF);
    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = i;
    }
  }
  return threshold;
}

function largestComponent(mask) {
  const visited = new Uint8Array(W * H);
  let best = [];
  const stack = [];
  const current = [];
  const dirs = [1, -1, W, -W];

  for (let i = 0; i < mask.length; i += 1) {
    if (!mask[i] || visited[i]) continue;
    stack.length = 0;
    current.length = 0;
    stack.push(i);
    visited[i] = 1;

    while (stack.length) {
      const p = stack.pop();
      current.push(p);
      const x = p % W;
      for (const d of dirs) {
        const n = p + d;
        if (n < 0 || n >= mask.length || visited[n] || !mask[n]) continue;
        if ((d === 1 && x === W - 1) || (d === -1 && x === 0)) continue;
        visited[n] = 1;
        stack.push(n);
      }
    }
    if (current.length > best.length) {
      best = current.slice();
    }
  }

  const out = new Uint8Array(W * H);
  for (const p of best) out[p] = 1;
  return out;
}

function drawMaskPreview() {
  const source = sourceCtx.getImageData(0, 0, W, H);
  const src = source.data;
  for (let i = 0, j = 0; i < src.length; i += 4, j += 1) {
    if (state.mask[j]) {
      src[i] = Math.round(src[i] * 0.72 + 232 * 0.28);
      src[i + 1] = Math.round(src[i + 1] * 0.72 + 236 * 0.28);
      src[i + 2] = Math.round(src[i + 2] * 0.72 + 231 * 0.28);
    } else {
      src[i] = Math.round(src[i] * 0.58);
      src[i + 1] = Math.round(src[i + 1] * 0.58);
      src[i + 2] = Math.round(src[i + 2] * 0.58);
    }
  }
  maskCtx.putImageData(source, 0, 0);
}

function buildEdgesFromMask() {
  const edgeMap = new Uint8Array(W * H);
  const edgePixels = [];
  for (let y = 1; y < H - 1; y += 1) {
    for (let x = 1; x < W - 1; x += 1) {
      const i = y * W + x;
      if (!state.mask[i]) continue;
      if (
        !state.mask[i - 1] ||
        !state.mask[i + 1] ||
        !state.mask[i - W] ||
        !state.mask[i + W]
      ) {
        edgeMap[i] = 1;
        if ((x + y) % 2 === 0) edgePixels.push({ x, y });
      }
    }
  }
  state.edgeMap = edgeMap;
  state.edgePixels = edgePixels;
  state.outerContour = traceOuterContour(state.mask);
  if (edgePixels.length < 20) {
    els.statusText.textContent = "边缘不足";
  }
}

function traceOuterContour(mask) {
  const dirs = [
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1]
  ];
  const isForeground = (x, y) => x >= 0 && x < W && y >= 0 && y < H && mask[y * W + x];
  const isBoundary = (x, y) =>
    isForeground(x, y) && dirs.some(([dx, dy]) => !isForeground(x + dx, y + dy));

  let sx = -1;
  let sy = -1;
  findStart: for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (isBoundary(x, y)) {
        sx = x;
        sy = y;
        break findStart;
      }
    }
  }
  if (sx < 0) return [];

  let p = { x: sx, y: sy };
  let backtrack = { x: sx - 1, y: sy };
  const startBacktrack = { ...backtrack };
  const contour = [];
  const guardLimit = W * H * 2;

  for (let guard = 0; guard < guardLimit; guard += 1) {
    contour.push({ ...p });
    let backtrackIndex = dirs.findIndex(
      ([dx, dy]) => p.x + dx === backtrack.x && p.y + dy === backtrack.y
    );
    if (backtrackIndex < 0) backtrackIndex = 0;

    let next = null;
    let nextIndex = -1;
    for (let k = 1; k <= 8; k += 1) {
      const idx = (backtrackIndex + k) % 8;
      const [dx, dy] = dirs[idx];
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (isForeground(nx, ny)) {
        next = { x: nx, y: ny };
        nextIndex = idx;
        break;
      }
    }
    if (!next) break;

    const previousIndex = (nextIndex + 7) % 8;
    const [pdx, pdy] = dirs[previousIndex];
    backtrack = { x: p.x + pdx, y: p.y + pdy };
    p = next;

    if (
      p.x === sx &&
      p.y === sy &&
      backtrack.x === startBacktrack.x &&
      backtrack.y === startBacktrack.y &&
      contour.length > 1
    ) {
      break;
    }
  }

  return simplifyContour(contour, 2);
}

function simplifyContour(points, minDistance) {
  if (points.length < 2) return points;
  const out = [points[0]];
  let last = points[0];
  for (let i = 1; i < points.length; i += 1) {
    if (dist(points[i], last) >= minDistance) {
      out.push(points[i]);
      last = points[i];
    }
  }
  return out.length > 2 ? out : points;
}

function estimateBoundsFromMask(mask) {
  let minX = W;
  let maxX = 0;
  let minY = H;
  let maxY = 0;
  let count = 0;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (!mask[y * W + x]) continue;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      count += 1;
    }
  }
  if (!count) return { cx: W / 2, cy: H / 2, rx: 190, ry: 150 };
  return {
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    rx: Math.max(70, (maxX - minX) / 2),
    ry: Math.max(70, (maxY - minY) / 2)
  };
}

function resetSnake() {
  stop();
  state.iteration = 0;
  state.energyHistory = [];
  state.trail = [];
  state.stableCount = 0;
  state.lastMove = 0;
  state.matrixCache = null;
  state.statusOverride = "";
  const n = Number(els.pointCountSlider.value);
  const b = state.lastBounds;
  const mode = els.initModeSelect.value;
  let cx = b.cx;
  let cy = b.cy;
  let rx = b.rx * 1.24;
  let ry = b.ry * 1.24;

  if (mode === "wide") {
    rx = b.rx * 1.65;
    ry = b.ry * 1.65;
  } else if (mode === "offset") {
    cx = clamp(b.cx - b.rx * 0.26, 90, W - 90);
    cy = clamp(b.cy + b.ry * 0.18, 90, H - 90);
    rx = b.rx * 1.32;
    ry = b.ry * 1.2;
  }

  state.snake = [];
  for (let i = 0; i < n; i += 1) {
    const t = (i / n) * TAU;
    const wobble = mode === "noisy" ? 1 + 0.16 * Math.sin(t * 5) + 0.08 * Math.cos(t * 9) : 1;
    state.snake.push({
      x: clamp(cx + Math.cos(t) * rx * wobble, 8, W - 8),
      y: clamp(cy + Math.sin(t) * ry * wobble, 8, H - 8)
    });
  }
  state.initialSnake = state.snake.map((p) => ({ ...p }));
  refreshTargetSnake();
  computeEnergy();
  draw();
}

function refreshTargetSnake() {
  if (state.outerContour.length < 3 || state.snake.length < 3) {
    state.targetSnake = [];
    return;
  }
  const sampled = resampleClosed(state.outerContour, state.snake.length);
  state.targetSnake = alignContourToSnake(sampled, state.snake);
}

function alignContourToSnake(contour, snake) {
  const reversed = [...contour].reverse();
  const forward = bestShiftedContour(contour, snake);
  const backward = bestShiftedContour(reversed, snake);
  return forward.score <= backward.score ? forward.points : backward.points;
}

function bestShiftedContour(contour, snake) {
  let bestScore = Infinity;
  let bestShift = 0;
  const n = snake.length;
  const skip = Math.max(1, Math.floor(n / 24));

  for (let shift = 0; shift < n; shift += 1) {
    let score = 0;
    for (let i = 0; i < n; i += skip) {
      const c = contour[(i + shift) % n];
      const dx = c.x - snake[i].x;
      const dy = c.y - snake[i].y;
      score += dx * dx + dy * dy;
    }
    if (score < bestScore) {
      bestScore = score;
      bestShift = shift;
    }
  }

  return {
    score: bestScore,
    points: snake.map((_, i) => ({ ...contour[(i + bestShift) % n] }))
  };
}

function getInternalInverse(alpha, beta, gamma, n) {
  const key = `${alpha.toFixed(4)}:${beta.toFixed(4)}:${gamma.toFixed(4)}:${n}`;
  if (state.matrixCache && state.matrixCache.key === key) return state.matrixCache.inverse;

  const matrix = [];
  for (let r = 0; r < n; r += 1) {
    matrix[r] = new Float64Array(n);
  }

  const a = 2 * alpha + 6 * beta + gamma;
  const b = -(alpha + 4 * beta);
  const c = beta;
  for (let i = 0; i < n; i += 1) {
    matrix[i][i] += a;
    matrix[i][(i - 1 + n) % n] += b;
    matrix[i][(i + 1) % n] += b;
    matrix[i][(i - 2 + n) % n] += c;
    matrix[i][(i + 2) % n] += c;
  }

  const inverse = invertMatrix(matrix);
  state.matrixCache = { key, inverse };
  return inverse;
}

function invertMatrix(matrix) {
  const n = matrix.length;
  const augmented = [];
  for (let r = 0; r < n; r += 1) {
    augmented[r] = new Float64Array(n * 2);
    for (let c = 0; c < n; c += 1) augmented[r][c] = matrix[r][c];
    augmented[r][n + r] = 1;
  }

  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    let pivotAbs = Math.abs(augmented[col][col]);
    for (let r = col + 1; r < n; r += 1) {
      const value = Math.abs(augmented[r][col]);
      if (value > pivotAbs) {
        pivot = r;
        pivotAbs = value;
      }
    }
    if (pivotAbs < 1e-10) continue;
    if (pivot !== col) {
      const tmp = augmented[col];
      augmented[col] = augmented[pivot];
      augmented[pivot] = tmp;
    }

    const pivotValue = augmented[col][col];
    for (let c = 0; c < n * 2; c += 1) augmented[col][c] /= pivotValue;

    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = augmented[r][col];
      if (Math.abs(factor) < 1e-12) continue;
      for (let c = 0; c < n * 2; c += 1) {
        augmented[r][c] -= factor * augmented[col][c];
      }
    }
  }

  const inverse = [];
  for (let r = 0; r < n; r += 1) {
    inverse[r] = new Float64Array(n);
    for (let c = 0; c < n; c += 1) inverse[r][c] = augmented[r][n + c];
  }
  return inverse;
}

function multiplyMatrixVector(matrix, vector) {
  const out = new Float64Array(vector.length);
  for (let r = 0; r < matrix.length; r += 1) {
    let sum = 0;
    const row = matrix[r];
    for (let c = 0; c < vector.length; c += 1) sum += row[c] * vector[c];
    out[r] = sum;
  }
  return out;
}

function stepMany(count) {
  for (let i = 0; i < count; i += 1) {
    if (!iterateSnake()) break;
  }
  draw();
}

function iterateSnake() {
  if (state.edgePixels.length === 0) return false;
  const alpha = Number(els.alphaSlider.value);
  const beta = Number(els.betaSlider.value);
  const edgeWeight = Number(els.edgeWeightSlider.value);
  const gamma = 1.0;
  const maxPxMove = 1.8;
  const convergence = 0.055;
  const maxIterations = 1200;
  const next = [];
  const n = state.snake.length;
  if (state.targetSnake.length !== n) refreshTargetSnake();
  const inverse = getInternalInverse(alpha, beta, gamma, n);
  const rhsX = new Float64Array(n);
  const rhsY = new Float64Array(n);

  for (let i = 0; i < n; i += 1) {
    const p = state.snake[i];
    const target = state.targetSnake[i] || nearestEdge(p);
    const edgeDx = target.x - p.x;
    const edgeDy = target.y - p.y;
    const forceScale = state.currentShape === "gear" ? cornerForceScale(i) : 1;
    rhsX[i] = gamma * p.x + edgeWeight * forceScale * edgeDx * 0.18;
    rhsY[i] = gamma * p.y + edgeWeight * forceScale * edgeDy * 0.18;
  }

  const solvedX = multiplyMatrixVector(inverse, rhsX);
  const solvedY = multiplyMatrixVector(inverse, rhsY);
  let totalMove = 0;

  for (let i = 0; i < n; i += 1) {
    const p = state.snake[i];
    let dx = solvedX[i] - p.x;
    let dy = solvedY[i] - p.y;
    const move = Math.hypot(dx, dy);
    if (move > maxPxMove) {
      dx = (dx / move) * maxPxMove;
      dy = (dy / move) * maxPxMove;
    }
    totalMove += Math.min(move, maxPxMove);
    next.push({
      x: clamp(p.x + dx, 3, W - 4),
      y: clamp(p.y + dy, 3, H - 4)
    });
  }

  state.snake = next;
  state.iteration += 1;
  state.lastMove = totalMove / n;
  state.stableCount = state.lastMove < convergence ? state.stableCount + 1 : 0;
  if (state.iteration % 5 === 0) {
    state.trail.push(state.snake.map((p) => ({ ...p })));
    if (state.trail.length > 14) state.trail.shift();
  }
  computeEnergy();

  const distanceGoal = state.currentShape === "gear" ? 4.5 : 7.5;
  if (state.stableCount >= 14 && state.lastDistance < distanceGoal) {
    state.statusOverride = "已收敛";
    stop();
    els.statusText.textContent = state.statusOverride;
    return false;
  }
  if (state.iteration >= maxIterations) {
    state.statusOverride = "达到最大迭代";
    stop();
    els.statusText.textContent = state.statusOverride;
    return false;
  }
  return true;
}

function cornerForceScale(index) {
  const points = state.targetSnake;
  const n = points.length;
  if (n < 3) return 1;
  const prev = points[(index - 1 + n) % n];
  const current = points[index];
  const next = points[(index + 1) % n];
  const dot = cornerDot(prev, current, next);
  const sharpness = clamp((dot + 0.2) / 1.2, 0, 1);
  return 1 + sharpness * 1.8;
}

function nearestEdge(point) {
  let best = state.edgePixels[0];
  let bestD = Infinity;
  const stride = state.edgePixels.length > 2400 ? 2 : 1;
  for (let i = 0; i < state.edgePixels.length; i += stride) {
    const e = state.edgePixels[i];
    const dx = e.x - point.x;
    const dy = e.y - point.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

function computeEnergy() {
  if (!state.snake.length || !state.edgePixels.length) {
    state.lastDistance = 0;
    return;
  }
  if (state.targetSnake.length !== state.snake.length) refreshTargetSnake();
  let total = 0;
  for (let i = 0; i < state.snake.length; i += 1) {
    const p = state.snake[i];
    const e = state.targetSnake[i] || nearestEdge(p);
    total += Math.hypot(e.x - p.x, e.y - p.y);
  }
  state.lastDistance = total / state.snake.length;
  state.energyHistory.push(state.lastDistance);
  if (state.energyHistory.length > 120) state.energyHistory.shift();
  els.distanceMetric.textContent = `${state.lastDistance.toFixed(2)} px`;
  els.iterationBadge.textContent = `iter ${state.iteration}`;
  els.statusText.textContent =
    state.statusOverride || (state.running ? "拟合中" : state.iteration ? "已暂停" : "等待运行");
}

function resampleClosed(points, count) {
  const lengths = [];
  let perimeter = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    perimeter += dist(a, b);
    lengths.push(perimeter);
  }

  const out = [];
  for (let i = 0; i < count; i += 1) {
    const target = (i / count) * perimeter;
    let segment = lengths.findIndex((v) => v >= target);
    if (segment < 0) segment = 0;
    const prevLength = segment === 0 ? 0 : lengths[segment - 1];
    const a = points[segment];
    const b = points[(segment + 1) % points.length];
    const local = (target - prevLength) / Math.max(1e-6, lengths[segment] - prevLength);
    out.push({
      x: a.x + (b.x - a.x) * local,
      y: a.y + (b.y - a.y) * local
    });
  }
  return out;
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  if (state.freehandMode) {
    drawFreehandPreview();
    drawChart();
    return;
  }
  ctx.drawImage(maskCanvas, 0, 0);
  if (els.showEdgesToggle.checked) drawEdges();
  if (els.showTrailToggle.checked) drawTrail();
  drawCurve(state.initialSnake, "rgba(255, 206, 92, 0.52)", 2, [9, 9]);
  drawCurve(state.snake, "#4fd1b3", 3, []);
  drawControlPoints();
  drawChart();
}

function drawFreehandPreview() {
  ctx.save();
  ctx.fillStyle = "#0c1015";
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(79, 209, 179, 0.2)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  if (state.freehandPoints.length > 1) {
    ctx.beginPath();
    ctx.moveTo(state.freehandPoints[0].x, state.freehandPoints[0].y);
    for (let i = 1; i < state.freehandPoints.length; i += 1) {
      ctx.lineTo(state.freehandPoints[i].x, state.freehandPoints[i].y);
    }
    ctx.strokeStyle = "#4fd1b3";
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();

    if (state.freehandPoints.length > 4) {
      ctx.lineTo(state.freehandPoints[0].x, state.freehandPoints[0].y);
      ctx.fillStyle = "rgba(79, 209, 179, 0.12)";
      ctx.fill();
    }
  }

  ctx.fillStyle = "rgba(11, 14, 18, 0.74)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = 1;
  roundRect(ctx, 22, 22, 276, 42, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f4f0e8";
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillText("按住鼠标绘制目标形状，完成后自动闭合", 36, 48);
  ctx.restore();
}

function roundRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}

function drawEdges() {
  ctx.save();
  ctx.fillStyle = "rgba(255, 109, 122, 0.75)";
  for (let i = 0; i < state.edgePixels.length; i += 2) {
    const p = state.edgePixels[i];
    ctx.fillRect(p.x, p.y, 1.5, 1.5);
  }
  ctx.restore();
}

function drawTrail() {
  ctx.save();
  state.trail.forEach((line, i) => {
    const alpha = (i + 1) / state.trail.length;
    drawCurve(line, `rgba(79, 209, 179, ${0.06 + alpha * 0.15})`, 1.2, []);
  });
  ctx.restore();
}

function drawCurve(points, color, width, dash) {
  if (points.length < 3) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i % n];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    if (i === 0) ctx.moveTo(p1.x, p1.y);
    const s1 = cornerTangentScale(p0, p1, p2);
    const s2 = cornerTangentScale(p1, p2, p3);
    const cp1 = {
      x: p1.x + ((p2.x - p0.x) / 6) * s1,
      y: p1.y + ((p2.y - p0.y) / 6) * s1
    };
    const cp2 = {
      x: p2.x - ((p3.x - p1.x) / 6) * s2,
      y: p2.y - ((p3.y - p1.y) / 6) * s2
    };
    ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, p2.x, p2.y);
  }
  ctx.stroke();
  ctx.restore();
}

function cornerTangentScale(prev, current, next) {
  const dot = cornerDot(prev, current, next);
  return clamp((1 - dot) / 2, 0.14, 1);
}

function drawControlPoints() {
  ctx.save();
  for (let i = 0; i < state.snake.length; i += 1) {
    const p = state.snake[i];
    ctx.beginPath();
    ctx.arc(p.x, p.y, state.draggingIndex === i ? 5.4 : 3.4, 0, TAU);
    ctx.fillStyle = state.draggingIndex === i ? "#ffffff" : "#0e1116";
    ctx.strokeStyle = "#4fd1b3";
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawChart() {
  const cw = chart.width;
  const ch = chart.height;
  chartCtx.clearRect(0, 0, cw, ch);
  chartCtx.fillStyle = "#171b22";
  chartCtx.fillRect(0, 0, cw, ch);
  chartCtx.strokeStyle = "rgba(255,255,255,0.08)";
  chartCtx.lineWidth = 1;
  for (let y = 16; y < ch; y += 18) {
    chartCtx.beginPath();
    chartCtx.moveTo(0, y);
    chartCtx.lineTo(cw, y);
    chartCtx.stroke();
  }
  if (state.energyHistory.length < 2) return;
  const max = Math.max(...state.energyHistory, 1);
  const min = Math.min(...state.energyHistory, max - 1);
  chartCtx.beginPath();
  state.energyHistory.forEach((value, i) => {
    const x = (i / (state.energyHistory.length - 1)) * cw;
    const y = ch - 9 - ((value - min) / Math.max(1e-6, max - min)) * (ch - 18);
    if (i === 0) chartCtx.moveTo(x, y);
    else chartCtx.lineTo(x, y);
  });
  chartCtx.strokeStyle = "#4fd1b3";
  chartCtx.lineWidth = 2.5;
  chartCtx.stroke();
}

function loop() {
  if (!state.running) return;
  stepMany(Number(els.speedSlider.value));
  requestAnimationFrame(loop);
}

function start() {
  if (state.running) return;
  state.statusOverride = "";
  state.running = true;
  els.runButton.textContent = "暂停";
  els.statusText.textContent = "拟合中";
  requestAnimationFrame(loop);
}

function stop() {
  state.running = false;
  els.runButton.textContent = "开始拟合";
}

function toggleRun() {
  if (state.running) {
    stop();
    els.statusText.textContent = "已暂停";
  } else {
    start();
  }
}

function canvasPoint(event) {
  const rect = stage.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H
  };
}

function pointerDown(event) {
  const p = canvasPoint(event);
  if (state.freehandMode) {
    stop();
    state.freehandDrawing = true;
    state.freehandPoints.push(p);
    stage.setPointerCapture(event.pointerId);
    updateFreehandButtons();
    draw();
    return;
  }
  let best = -1;
  let bestD = 16 * 16;
  for (let i = 0; i < state.snake.length; i += 1) {
    const dx = state.snake[i].x - p.x;
    const dy = state.snake[i].y - p.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  if (best >= 0) {
    stop();
    state.draggingIndex = best;
    stage.setPointerCapture(event.pointerId);
    draw();
  }
}

function pointerMove(event) {
  if (state.freehandMode) {
    if (!state.freehandDrawing) return;
    const p = canvasPoint(event);
    const last = state.freehandPoints[state.freehandPoints.length - 1];
    if (!last || dist(p, last) >= 2.5) {
      state.freehandPoints.push(p);
      updateFreehandButtons();
      draw();
    }
    return;
  }
  if (state.draggingIndex < 0) return;
  const p = canvasPoint(event);
  state.snake[state.draggingIndex] = {
    x: clamp(p.x, 3, W - 4),
    y: clamp(p.y, 3, H - 4)
  };
  state.initialSnake = state.snake.map((point) => ({ ...point }));
  state.iteration = 0;
  state.energyHistory = [];
  state.stableCount = 0;
  state.lastMove = 0;
  state.statusOverride = "";
  refreshTargetSnake();
  computeEnergy();
  draw();
}

function pointerUp(event) {
  if (state.freehandMode) {
    if (state.freehandDrawing) {
      stage.releasePointerCapture(event.pointerId);
    }
    state.freehandDrawing = false;
    updateFreehandButtons();
    draw();
    return;
  }
  if (state.draggingIndex >= 0) {
    stage.releasePointerCapture(event.pointerId);
  }
  state.draggingIndex = -1;
  draw();
}

function startFreehandMode() {
  stop();
  applyFreehandPreset();
  state.freehandMode = true;
  state.freehandDrawing = false;
  state.freehandPoints = [];
  state.sourceType = "freehand";
  state.currentShape = "custom";
  state.iteration = 0;
  state.energyHistory = [];
  state.trail = [];
  state.statusOverride = "";
  state.edgePixels = [];
  state.outerContour = [];
  state.targetSnake = [];
  stage.classList.add("is-drawing");
  els.sourceBadge.textContent = "手绘输入";
  els.statusText.textContent = "手绘模式";
  updateFreehandButtons();
  draw();
}

function exitFreehandMode(redraw = true) {
  if (!state.freehandMode && state.freehandPoints.length === 0) return;
  state.freehandMode = false;
  state.freehandDrawing = false;
  stage.classList.remove("is-drawing");
  updateFreehandButtons();
  if (redraw) draw();
}

function clearFreehand() {
  stop();
  state.freehandPoints = [];
  state.freehandDrawing = false;
  els.statusText.textContent = state.freehandMode ? "手绘模式" : "等待绘制";
  updateFreehandButtons();
  draw();
}

function finishFreehand() {
  if (state.freehandPoints.length < 12) {
    els.statusText.textContent = "手绘点不足";
    return;
  }
  stop();
  state.freehandDrawing = false;
  renderFreehandSource(smoothFreehandPoints(state.freehandPoints));
  state.sourceType = "freehand";
  state.currentShape = "custom";
  els.sourceBadge.textContent = "手绘形状";
  exitFreehandMode(false);
  els.invertToggle.checked = false;
  els.thresholdSlider.value = "128";
  computeMaskFromSource(false);
}

function renderFreehandSource(points) {
  sourceCtx.clearRect(0, 0, W, H);
  sourceCtx.fillStyle = "#0c1015";
  sourceCtx.fillRect(0, 0, W, H);
  sourceCtx.save();
  sourceCtx.beginPath();
  sourceCtx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) {
    sourceCtx.lineTo(points[i].x, points[i].y);
  }
  sourceCtx.closePath();
  sourceCtx.fillStyle = "#e9ece7";
  sourceCtx.strokeStyle = "#ffffff";
  sourceCtx.lineWidth = 4;
  sourceCtx.lineJoin = "round";
  sourceCtx.lineCap = "round";
  sourceCtx.fill();
  sourceCtx.stroke();
  sourceCtx.restore();
}

function smoothFreehandPoints(points) {
  const limit = Math.min(180, Math.max(40, Math.round(points.length / 2)));
  const sampled = resampleClosed(points, limit);
  return sampled.map((point, index) => {
    const prev = sampled[(index - 1 + sampled.length) % sampled.length];
    const next = sampled[(index + 1) % sampled.length];
    return {
      x: (prev.x + point.x * 2 + next.x) / 4,
      y: (prev.y + point.y * 2 + next.y) / 4
    };
  });
}

function updateFreehandButtons() {
  els.drawButton.textContent = state.freehandMode ? "重新手绘" : "开始手绘";
  els.finishDrawButton.disabled = !state.freehandMode || state.freehandPoints.length < 12;
  els.clearDrawButton.disabled = !state.freehandMode || state.freehandPoints.length === 0;
}

function loadImage(file) {
  exitFreehandMode(false);
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      state.uploadedImage = img;
      drawUploadedImage(img);
      state.sourceType = "upload";
      state.currentShape = "custom";
      els.sourceBadge.textContent = "上传图片";
      computeMaskFromSource(true);
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function drawUploadedImage(img) {
  sourceCtx.clearRect(0, 0, W, H);
  sourceCtx.fillStyle = "#0c1015";
  sourceCtx.fillRect(0, 0, W, H);
  const scale = Math.min(W / img.width, H / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  sourceCtx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
}

async function toggleCamera() {
  if (state.cameraStream) {
    stopCamera();
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
    state.cameraStream = stream;
    video.srcObject = stream;
    await video.play();
    video.classList.add("is-visible");
    els.captureButton.disabled = false;
    els.cameraButton.textContent = "关闭摄像头";
  } catch (error) {
    els.statusText.textContent = "摄像头不可用";
  }
}

function stopCamera() {
  if (!state.cameraStream) return;
  for (const track of state.cameraStream.getTracks()) track.stop();
  state.cameraStream = null;
  video.srcObject = null;
  video.classList.remove("is-visible");
  els.captureButton.disabled = true;
  els.cameraButton.textContent = "打开摄像头";
}

function captureCamera() {
  if (!state.cameraStream || !video.videoWidth) return;
  exitFreehandMode(false);
  sourceCtx.clearRect(0, 0, W, H);
  sourceCtx.fillStyle = "#0c1015";
  sourceCtx.fillRect(0, 0, W, H);
  const scale = Math.min(W / video.videoWidth, H / video.videoHeight);
  const dw = video.videoWidth * scale;
  const dh = video.videoHeight * scale;
  sourceCtx.drawImage(video, (W - dw) / 2, (H - dh) / 2, dw, dh);
  state.sourceType = "camera";
  state.currentShape = "custom";
  els.sourceBadge.textContent = "摄像头照片";
  computeMaskFromSource(true);
}

els.shapeSelect.addEventListener("change", () => drawBuiltinShape(els.shapeSelect.value));
els.initModeSelect.addEventListener("change", resetSnake);
els.pointCountSlider.addEventListener("input", resetSnake);
els.thresholdSlider.addEventListener("input", () => {
  if (state.sourceType === "builtin") return;
  computeMaskFromSource(false);
});
els.invertToggle.addEventListener("change", () => computeMaskFromSource(false));
els.largestToggle.addEventListener("change", () => computeMaskFromSource(false));
els.extractButton.addEventListener("click", () => computeMaskFromSource(false));
els.edgeWeightSlider.addEventListener("input", draw);
els.alphaSlider.addEventListener("input", draw);
els.betaSlider.addEventListener("input", draw);
els.showEdgesToggle.addEventListener("change", draw);
els.showTrailToggle.addEventListener("change", draw);
els.resetSnakeButton.addEventListener("click", resetSnake);
els.stepButton.addEventListener("click", () => {
  stop();
  stepMany(1);
});
els.runButton.addEventListener("click", toggleRun);
els.uploadInput.addEventListener("change", (event) => {
  const file = event.target.files && event.target.files[0];
  if (file) loadImage(file);
});
els.cameraButton.addEventListener("click", toggleCamera);
els.captureButton.addEventListener("click", captureCamera);
els.drawButton.addEventListener("click", startFreehandMode);
els.finishDrawButton.addEventListener("click", finishFreehand);
els.clearDrawButton.addEventListener("click", clearFreehand);

stage.addEventListener("pointerdown", pointerDown);
stage.addEventListener("pointermove", pointerMove);
stage.addEventListener("pointerup", pointerUp);
stage.addEventListener("pointercancel", pointerUp);

drawBuiltinShape(els.shapeSelect.value);
