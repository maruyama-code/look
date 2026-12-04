const stage = document.getElementById("stage");
const photo = document.getElementById("photo");
const frame = document.getElementById("zone");
const hint = document.getElementById("hint");
const dot = document.getElementById("dot");
const error = document.getElementById("error");
const bar = document.getElementById("bar");

let token = 0;
let pointing = false;

function stageSize() {
  return { w: stage.clientWidth, h: stage.clientHeight };
}

function zone() {
  const { w, h } = stageSize();
  const hintSpace = 48;
  const maxH = Math.max(160, h - hintSpace - 16);
  let zw = w;
  let zh = (zw * 5) / 4;
  if (zh > maxH) {
    zh = maxH;
    zw = (zh * 4) / 5;
  }
  const left = (w - zw) / 2;
  const top = (h - zh) / 2;
  return { left, top, right: left + zw, bottom: top + zh };
}

function layoutZone() {
  const box = zone();
  frame.style.left = box.left + "px";
  frame.style.top = box.top + "px";
  frame.style.width = box.right - box.left + "px";
  frame.style.height = box.bottom - box.top + "px";
  hint.style.top = box.top - 40 + "px";
  bar.style.left = box.left + "px";
  bar.style.width = box.right - box.left + "px";
  bar.style.top = box.bottom + 14 + "px";
  error.style.top = box.bottom + 28 + "px";
}

function insideZone(x, y) {
  const box = zone();
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}

function placement(item, tapX, tapY) {
  const box = zone();
  const bw = box.right - box.left;
  const bh = box.bottom - box.top;
  const ax = item.width / item.height;
  const tx = Math.min(0.985, Math.max(0.015, item.thumb.x));
  const ty = Math.min(0.985, Math.max(0.015, item.thumb.y));
  const coverW = Math.max((tapX - box.left) / tx, (box.right - tapX) / (1 - tx), bw);
  const coverH = Math.max((tapY - box.top) / ty, (box.bottom - tapY) / (1 - ty), bh);
  const dw = Math.max(coverW, coverH * ax);
  const dh = dw / ax;
  const left = tapX - tx * dw;
  const top = tapY - ty * dh;
  return {
    w: dw,
    h: dh,
    left,
    top,
    area: (bw * bh) / (dw * dh),
  };
}

function closest(x, y) {
  let best = PHOTOS[0];
  let bestArea = -1;
  for (const item of PHOTOS) {
    const area = placement(item, x, y).area;
    if (area > bestArea) {
      bestArea = area;
      best = item;
    }
  }
  return best;
}

function place(item, x, y) {
  const box = placement(item, x, y);
  photo.src = item.src;
  photo.alt = "";
  photo.hidden = false;
  photo.style.width = box.w + "px";
  photo.style.height = box.h + "px";
  photo.style.left = box.left + "px";
  photo.style.top = box.top + "px";
}

function showDot(x, y) {
  dot.hidden = false;
  dot.style.left = x + "px";
  dot.style.top = y + "px";
}

function setState(name) {
  stage.classList.remove("is-loading", "is-error");
  if (name === "is-loading" || name === "is-error") stage.classList.add(name);
  bar.hidden = name !== "is-loading";
  if (name !== "is-error") error.hidden = true;
}

function pointFromEvent(event) {
  const rect = stage.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  if (!insideZone(x, y)) return null;
  return { x, y };
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("load"));
    img.src = src;
  });
}

async function showAt(x, y) {
  const mine = ++token;
  showDot(x, y);
  setState("is-loading");
  const item = closest(x, y);
  const started = performance.now();
  try {
    await loadImage(item.src);
    const elapsed = performance.now() - started;
    if (elapsed < 650) await wait(650 - elapsed);
    if (mine !== token) return;
    place(item, x, y);
    setState("");
  } catch (err) {
    if (mine !== token) return;
    photo.hidden = true;
    error.hidden = false;
    setState("is-error");
  }
}

function begin(event) {
  if (event.target.closest("a, button")) return;
  if (event.button != null && event.button !== 0) return;
  const point = pointFromEvent(event);
  if (!point) return;
  event.preventDefault();
  pointing = true;
  stage.setPointerCapture(event.pointerId);
  showDot(point.x, point.y);
  stage._point = point;
}

function end(event) {
  if (!pointing) return;
  pointing = false;
  const point = stage._point || pointFromEvent(event);
  setState("is-loading");
  showAt(point.x, point.y);
}

stage.addEventListener("pointerdown", begin);
stage.addEventListener("pointerup", end);
stage.addEventListener("pointercancel", end);
layoutZone();
window.addEventListener("resize", layoutZone);
