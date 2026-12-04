const stage = document.getElementById("stage");
const photo = document.getElementById("photo");
const frame = document.getElementById("zone");
const hint = document.getElementById("hint");
const dot = document.getElementById("dot");
const error = document.getElementById("error");
const bar = document.getElementById("bar");

const BORDER = 1;
const STORE = "look.deck.v2";

let token = 0;
let pointing = false;
let memoryDeck = null;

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

function innerBox() {
  const box = zone();
  return {
    left: box.left + BORDER,
    top: box.top + BORDER,
    right: box.right - BORDER,
    bottom: box.bottom - BORDER,
  };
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
  placeBrand(box);
}

function placeBrand(box) {
  const brand = document.getElementById("brand");
  if (!brand) return;
  const { h } = stageSize();
  const margin = 12;
  const aspect = 247 / 360;
  const width = 64;
  const height = width * aspect;
  const top = h - margin - height;
  const overlapsFrame = top < box.bottom + 8;
  if (!overlapsFrame) {
    brand.style.width = width + "px";
    brand.style.bottom = "";
    return;
  }
  const room = Math.max(28, h - box.bottom - margin - 16);
  brand.style.width = (room / aspect).toFixed(1) + "px";
  brand.style.bottom = "";
}

function insideZone(x, y) {
  const box = zone();
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}

function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

function layoutFor(item, u, v, W, H, flip) {
  const iw = item.width;
  const ih = item.height;
  const ax = iw / ih;
  const tx = flip ? 1 - item.thumb.x : item.thumb.x;
  const ty = item.thumb.y;
  if (tx <= 0.012 || tx >= 0.988 || ty <= 0.012 || ty >= 0.988) return null;
  const src = item.face;
  const f = flip
    ? { x: 1 - (src.x + src.w), y: src.y, w: src.w, h: src.h }
    : src;
  const fx0 = Math.max(0, f.x - 0.1 * f.w);
  const fy0 = Math.max(0, f.y - 0.18 * f.h);
  const fx1 = Math.min(1, f.x + f.w + 0.1 * f.w);
  const fy1 = Math.min(1, f.y + f.h + 0.06 * f.h);
  const dwMin = Math.max(
    (u * W) / tx,
    ((1 - u) * W) / (1 - tx),
    ((v * H) / ty) * ax,
    (((1 - v) * H) / (1 - ty)) * ax,
    (0.16 * H * ax) / f.h
  );
  const caps = [iw * 1.3, (0.58 * H * ax) / f.h, (0.92 * W) / Math.max(f.w, 1e-3)];
  if (tx > fx0 + 1e-4) caps.push((u * W) / (tx - fx0));
  if (fx1 > tx + 1e-4) caps.push(((1 - u) * W) / (fx1 - tx));
  if (ty > fy0 + 1e-4) caps.push((v * H * ax) / (ty - fy0));
  if (fy1 > ty + 1e-4) caps.push(((1 - v) * H * ax) / (fy1 - ty));
  const dwMax = Math.min.apply(null, caps);
  if (!(dwMin <= dwMax)) return null;
  return { dw: dwMin, dh: dwMin / ax, u, v, flip: flip };
}

function compose(item, tapX, tapY) {
  if (!item.face || !item.thumb) return null;
  const inn = innerBox();
  const W = inn.right - inn.left;
  const H = inn.bottom - inn.top;
  if (W < 8 || H < 8) return null;
  const u = clamp((tapX - inn.left) / W, 0, 1);
  const v = clamp((tapY - inn.top) / H, 0, 1);
  const natural = layoutFor(item, u, v, W, H, false);
  if (natural) return natural;
  if (item.mirror) return layoutFor(item, u, v, W, H, true);
  return null;
}

function catalogKey() {
  return PHOTOS.map((item) => item.id)
    .sort()
    .join(",");
}

function shuffle(ids, avoid) {
  const order = ids.slice();
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const swap = order[i];
    order[i] = order[j];
    order[j] = swap;
  }
  if (avoid && order.length > 1 && order[0] === avoid) {
    const j = 1 + Math.floor(Math.random() * (order.length - 1));
    const swap = order[0];
    order[0] = order[j];
    order[j] = swap;
  }
  return order;
}

function loadDeck() {
  const key = catalogKey();
  if (memoryDeck && memoryDeck.key === key) return memoryDeck;
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const data = JSON.parse(raw);
      if (
        data &&
        data.key === key &&
        Array.isArray(data.order) &&
        data.order.length === PHOTOS.length
      ) {
        memoryDeck = data;
        return data;
      }
    }
  } catch (err) {
    /* private mode */
  }
  memoryDeck = {
    key,
    order: shuffle(
      PHOTOS.map((item) => item.id),
      null
    ),
    cursor: 0,
    last: null,
  };
  saveDeck();
  return memoryDeck;
}

function saveDeck() {
  try {
    localStorage.setItem(STORE, JSON.stringify(memoryDeck));
  } catch (err) {
    /* private mode */
  }
}

function byId(id) {
  for (const item of PHOTOS) {
    if (item.id === id) return item;
  }
  return null;
}

function pickPhoto(tapX, tapY) {
  const deck = loadDeck();
  const eligible = [];
  for (const item of PHOTOS) {
    if (compose(item, tapX, tapY)) eligible.push(item.id);
  }
  if (!eligible.length) return null;
  const eligibleSet = new Set(eligible);
  for (let i = deck.cursor; i < deck.order.length; i++) {
    const id = deck.order[i];
    if (!eligibleSet.has(id)) continue;
    deck.order[i] = deck.order[deck.cursor];
    deck.order[deck.cursor] = id;
    deck.cursor += 1;
    deck.last = id;
    if (deck.cursor >= deck.order.length) {
      deck.order = shuffle(
        PHOTOS.map((item) => item.id),
        deck.last
      );
      deck.cursor = 0;
    }
    saveDeck();
    return byId(id);
  }
  const pool = eligible.filter((id) => id !== deck.last);
  const source = pool.length ? pool : eligible;
  const choice = source[Math.floor(Math.random() * source.length)];
  deck.last = choice;
  saveDeck();
  return byId(choice);
}

function place(item, tapX, tapY, layout) {
  const inn = innerBox();
  const tx = layout.flip ? 1 - item.thumb.x : item.thumb.x;
  photo.src = item.src;
  photo.alt = "";
  photo.hidden = false;
  photo.dataset.id = item.id;
  photo.dataset.flip = layout.flip ? "1" : "";
  photo.style.transform = layout.flip ? "scaleX(-1)" : "none";
  photo.style.width = layout.dw.toFixed(4) + "px";
  photo.style.height = layout.dh.toFixed(4) + "px";
  photo.style.left = (tapX - inn.left - tx * layout.dw).toFixed(4) + "px";
  photo.style.top = (tapY - inn.top - item.thumb.y * layout.dh).toFixed(4) + "px";
}

function showDot(x, y) {
  const inn = innerBox();
  dot.hidden = false;
  dot.style.left = x - inn.left + "px";
  dot.style.top = y - inn.top + "px";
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
  const inn = innerBox();
  return {
    x: clamp(x, inn.left, inn.right),
    y: clamp(y, inn.top, inn.bottom),
  };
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
  const item = pickPhoto(x, y);
  if (!item) {
    if (mine !== token) return;
    photo.hidden = true;
    photo.removeAttribute("src");
    photo.style.transform = "none";
    setState("");
    return;
  }
  const layout = compose(item, x, y);
  const started = performance.now();
  try {
    await loadImage(item.src);
    const elapsed = performance.now() - started;
    if (elapsed < 650) await wait(650 - elapsed);
    if (mine !== token) return;
    place(item, x, y, layout);
    setState("");
  } catch (err) {
    if (mine !== token) return;
    photo.hidden = true;
    photo.style.transform = "none";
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
  if (!point) return;
  setState("is-loading");
  showAt(point.x, point.y);
}

stage.addEventListener("pointerdown", begin);
stage.addEventListener("pointerup", end);
stage.addEventListener("pointercancel", end);
layoutZone();
window.addEventListener("resize", layoutZone);

window.__look = { compose, innerBox, place, pickPhoto, showAt, zone, layoutZone };
