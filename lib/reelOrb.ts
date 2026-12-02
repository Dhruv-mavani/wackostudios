/**
 * The orb of reels in the "Thumbs stopped" section (components/Reels.tsx): a slowly turning sphere of reel covers.
 *
 * The sphere (one card per lattice cell, so cards never overlap), the drag, and the hover lift are adapted from the
 * "orb.gallery" code the studio supplied. What is ours: tall 9:16 cards made from the reel posters, resting the pointer
 * on a card (or tapping it) to open that reel, and loading / clean-up for use inside the site.
 * Runs on three.js r149, the version the code was written for.
 */
import * as T from "three";

export type OrbOptions = {
  /** One poster per reel, in the same order as the reel list. */
  posters: string[];
  /** A card was chosen: tapped / clicked, or the pointer rested on it. */
  onOpen: (reel: number) => void;
  /** Progress (0 to 1) of the "rest to play" timer, with the pointer position inside the canvas. */
  onDwell: (progress: number, x: number, y: number) => void;
};

const R_NEAR = 1.06;
const GAP = 0.09;
const ASPECT = 9 / 16;
const SEG = 7, PER = 4 * (SEG + 1); // outline points, and triangles, per card
const HOVER_POP = 1.12; // lift and scale share one factor, so a card never reaches into a neighbour's cell
const DWELL = 0.75; // seconds the pointer must rest on a card before it opens
const STILL = 18; // pixels the pointer may wander and still count as resting
const AUTO = (Math.PI * 2) / 26; // one turn every 26 seconds

type Card = { lat: number; lon: number; rad: number; w: number; h: number; roll: number; tile: number; v: number; outline: number[][]; n: number[]; r: number[]; u: number[] };

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cardOutline(w: number, h: number, rad: number) {
  const a = w / 2, b = h / 2, q = Math.min(rad, a * 0.9, b * 0.9), pts: number[][] = [];
  const corners = [[a - q, b - q, 0], [-a + q, b - q, Math.PI / 2], [-a + q, -b + q, Math.PI], [a - q, -b + q, -Math.PI / 2]];
  for (const [cx, cy, a0] of corners) {
    for (let s = 0; s <= SEG; s++) {
      const t = a0 + (s / SEG) * (Math.PI / 2);
      pts.push([cx + Math.cos(t) * q, cy + Math.sin(t) * q]);
    }
  }
  return pts;
}

/** Cards sit one per cell on rings of latitude, each sized to fit inside its cell. */
function buildCards(count: number, perRing: number, latLimit: number): Card[] {
  const r = mulberry32(424242), out: Card[] = [];
  const lim = (latLimit * Math.PI) / 180;
  const cellEq = (2 * Math.PI) / perRing;
  const rings = Math.max(1, Math.round((lim * 2) / (cellEq / ASPECT)));
  const pitch = (lim * 2) / rings;
  const add = (lat: number, lon: number, w: number, roll: number, rad: number) => {
    const c: Card = { lat, lon, rad, w, h: w / ASPECT, roll, tile: 0, v: 0, outline: cardOutline(w, w / ASPECT, w * 0.09), n: [], r: [], u: [] };
    const sl = Math.sin(lat), cs = Math.cos(lon), sn = Math.sin(lon), c0 = Math.cos(lat);
    const nn = [c0 * sn, sl, c0 * cs], up = [-sl * sn, c0, -sl * cs];
    const g = [up[1] * nn[2] - up[2] * nn[1], up[2] * nn[0] - up[0] * nn[2], up[0] * nn[1] - up[1] * nn[0]];
    const cr = Math.cos(roll), sr = Math.sin(roll);
    c.n = nn;
    c.r = [g[0] * cr + up[0] * sr, g[1] * cr + up[1] * sr, g[2] * cr + up[2] * sr];
    c.u = [up[0] * cr - g[0] * sr, up[1] * cr - g[1] * sr, up[2] * cr - g[2] * sr];
    out.push(c);
  };
  for (let j = 0; j <= rings; j++) {
    const lat = -lim + j * pitch;
    const cl = Math.max(0.05, Math.cos(lat));
    const n = Math.max(1, Math.round(perRing * cl));
    const cellW = (2 * Math.PI * cl) / n;
    const off = r() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const roll = (r() - 0.5) * 0.07;
      const ca = Math.cos(roll), sa = Math.abs(Math.sin(roll));
      const w = Math.min((cellW * (1 - GAP)) / (ca + sa / ASPECT), (pitch * (1 - GAP)) / (ca / ASPECT + sa)) * (0.91 + r() * 0.05);
      add(lat, off + (i / n) * Math.PI * 2, w, roll, 1 + r() * 0.02);
    }
  }
  // One more card on the top and on the bottom, so there is no hole when the orb is rolled over. Each is sized to fit
  // inside the circle the outer ring leaves free.
  const edge = Math.max(...out.map((c) => Math.abs(c.lat) + Math.atan(c.h / 2)));
  const height = ((Math.PI / 2 - edge) * 0.97) / (0.5 * Math.hypot(1, ASPECT));
  add(Math.PI / 2, 0, height * ASPECT, 0, 1.01);
  add(-Math.PI / 2, 0, height * ASPECT, 0, 1.01);

  // Hand out the reels in list order, starting at the front of the middle row. With at least as many reels as cards,
  // none appears twice (extra ones are reached with the player's arrows). With fewer, copies sit as far apart as possible.
  const order = out.slice().sort((a, b) => Math.abs(a.lat) - Math.abs(b.lat) || a.lat - b.lat || Math.cos(b.lon) - Math.cos(a.lon));
  const used = new Array(count).fill(0);
  order.forEach((c, i) => {
    const most = Math.floor(i / count) + 1;
    let best = 0, bestScore = -Infinity;
    for (let t = 0; t < count; t++) {
      if (used[t] >= most) continue;
      let nearest = -1; // cosine of the angle to the closest copy: lower is further away
      for (let k = 0; k < i; k++) {
        const o = order[k];
        if (o.tile !== t) continue;
        const d = c.n[0] * o.n[0] + c.n[1] * o.n[1] + c.n[2] * o.n[2];
        if (d > nearest) nearest = d;
      }
      const score = -nearest - used[t] * 0.001;
      if (score > bestScore) { bestScore = score; best = t; }
    }
    c.tile = best; used[best]++;
  });
  return out;
}

/** Writes one card's vertices. */
function writeCard(pos: Float32Array, c: Card, k: number) {
  const rad = c.rad * k;
  const ox = c.n[0] * rad, oy = c.n[1] * rad, oz = c.n[2] * rad;
  let p = c.v * 3;
  pos[p++] = ox; pos[p++] = oy; pos[p++] = oz;
  for (const [px, py] of c.outline) {
    const x = px * k, y = py * k;
    pos[p++] = ox + c.r[0] * x + c.u[0] * y;
    pos[p++] = oy + c.r[1] * x + c.u[1] * y;
    pos[p++] = oz + c.r[2] * x + c.u[2] * y;
  }
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((res) => {
    const im = new Image();
    im.onload = () => res(im); im.onerror = () => res(null); im.src = src;
  });

/** All posters on one texture, each with a small play mark so the cards read as videos. */
async function buildAtlas(posters: string[], maxSize: number) {
  const n = posters.length;
  const cols = Math.min(n, Math.ceil(Math.sqrt(n / ASPECT)));
  const rows = Math.ceil(n / cols);
  const tw = Math.floor(Math.min(360, maxSize / cols, (maxSize / rows) * ASPECT));
  const th = Math.floor(tw / ASPECT);
  const canvas = document.createElement("canvas");
  canvas.width = tw * cols; canvas.height = th * rows;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d canvas");
  ctx.fillStyle = "#1a3f70"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const imgs = await Promise.all(posters.map(loadImage));
  imgs.forEach((im, i) => {
    const x = (i % cols) * tw, y = Math.floor(i / cols) * th;
    if (im) {
      const s = Math.max(tw / im.width, th / im.height); // cover
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, tw, th); ctx.clip();
      ctx.drawImage(im, x + (tw - im.width * s) / 2, y + (th - im.height * s) / 2, im.width * s, im.height * s);
      ctx.restore();
    }
    const m = tw * 0.1, cx = x + tw - m * 1.7, cy = y + m * 1.7;
    ctx.fillStyle = "rgba(8,22,48,.55)"; ctx.beginPath(); ctx.arc(cx, cy, m, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath();
    ctx.moveTo(cx - m * 0.28, cy - m * 0.42); ctx.lineTo(cx + m * 0.46, cy); ctx.lineTo(cx - m * 0.28, cy + m * 0.42); ctx.fill();
  });
  return { canvas, cols, rows, tw };
}

export async function createReelOrb(canvas: HTMLCanvasElement, { posters, onOpen, onDwell }: OrbOptions) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" }); // throws without WebGL
  // Phones and tablets get a lighter orb: fewer pixels, a smaller texture, and half the frame rate while it only drifts.
  const lite = window.matchMedia("(pointer: coarse)").matches;
  const narrow = (canvas.parentElement?.clientWidth ?? window.innerWidth) < 600; // fewer, bigger cards that are easy to tap
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.setClearColor(0x000000, 0);

  const cards = narrow ? buildCards(posters.length, 13, 49) : buildCards(posters.length, 18, 64); // both have a row on the middle line
  // Only the covers that are on the orb get downloaded (a phone's orb has fewer cards than a computer's).
  const atlas = await buildAtlas(posters.slice(0, cards.length), Math.min(lite ? 2048 : 4096, renderer.capabilities.maxTextureSize));
  const texture = new T.CanvasTexture(atlas.canvas);
  texture.flipY = false;
  texture.encoding = T.sRGBEncoding;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const vCount = cards.length * (PER + 1);
  const pos = new Float32Array(vCount * 3), uv = new Float32Array(vCount * 2), col = new Float32Array(vCount * 3).fill(1);
  const idx = new Uint32Array(cards.length * PER * 3);
  const inset = 0.5 / atlas.tw;
  const clamp = (v: number) => Math.min(1 - inset, Math.max(inset, v));
  let up = 0, ip = 0, base = 0;
  for (const c of cards) {
    c.v = base;
    writeCard(pos, c, 1);
    const tx = c.tile % atlas.cols, ty = Math.floor(c.tile / atlas.cols);
    uv[up++] = (tx + 0.5) / atlas.cols; uv[up++] = (ty + 0.5) / atlas.rows;
    for (const [px, py] of c.outline) {
      uv[up++] = (tx + clamp(0.5 + px / c.w)) / atlas.cols;
      uv[up++] = (ty + (1 - clamp(0.5 + py / c.h))) / atlas.rows;
    }
    for (let i = 0; i < PER; i++) { idx[ip++] = base; idx[ip++] = base + 1 + i; idx[ip++] = base + 1 + ((i + 1) % PER); }
    base += PER + 1;
  }
  const geometry = new T.BufferGeometry();
  const posAttr = new T.BufferAttribute(pos, 3), colAttr = new T.BufferAttribute(col, 3);
  geometry.setAttribute("position", posAttr);
  geometry.setAttribute("uv", new T.BufferAttribute(uv, 2));
  geometry.setAttribute("color", colAttr);
  geometry.setIndex(new T.BufferAttribute(idx, 1));
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 1.35);

  const material = new T.MeshBasicMaterial({ map: texture, vertexColors: true, toneMapped: false });
  const mesh = new T.Mesh(geometry, material);
  const scene = new T.Scene();
  scene.add(mesh);
  const camera = new T.PerspectiveCamera(19, 1, 0.1, 60);

  let fitW = 0, fitH = 0;
  const fit = () => {
    const el = canvas.parentElement;
    if (!el) return;
    const w = el.clientWidth, h = el.clientHeight;
    if (w < 2 || h < 2 || (w === fitW && h === fitH)) return;
    fitW = w; fitH = h;
    const D = 4; // camera distance in sphere radii
    const diameter = Math.min(0.94 * w, 0.94 * h);
    camera.fov = (2 * Math.atan((Math.tan(Math.asin(1 / D)) * h) / diameter) * 180) / Math.PI;
    camera.aspect = w / h;
    camera.position.set(0, 0, D);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 2));
    renderer.setSize(w, h, false);
    renderer.render(scene, camera); // resizing clears the canvas, so draw again straight away
  };

  /* ---------- picking ---------- */
  const raycaster = new T.Raycaster(), ndc = new T.Vector2();
  const ball = new T.Sphere(new T.Vector3(), R_NEAR);
  const cardAt = (x: number, y: number): number => {
    ndc.set((x / (canvas.clientWidth || 1)) * 2 - 1, -(y / (canvas.clientHeight || 1)) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    if (!raycaster.ray.intersectsSphere(ball)) return -2; // off the orb
    const hit = raycaster.intersectObject(mesh, false)[0];
    return hit && hit.faceIndex != null ? Math.floor(hit.faceIndex / PER) : -1; // -1: in a gap
  };

  /* ---------- pointer ---------- */
  let velX = 0, velY = 0, dragging = false, travelled = 0; // coasting speeds about the screen's up and sideways axes
  const UP = new T.Vector3(0, 1, 0), SIDE = new T.Vector3(1, 0, 0), step = new T.Quaternion();
  // Turn about the screen's own axes, not the orb's, so it follows the pointer whichever way up it has been rolled.
  const spin = (axis: T.Vector3, angle: number) => mesh.quaternion.premultiply(step.setFromAxisAngle(axis, angle)).normalize();
  let last: { x: number; y: number } | null = null;
  let hover: { x: number; y: number } | null = null; // mouse only: touch screens have no hover
  let anchor = { x: 0, y: 0 }, dwell = 0, blocked = -1, hoverIdx = -1, dimT = 0, held = false;
  const at = (e: PointerEvent | MouseEvent) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const resetDwell = () => { if (dwell > 0) { dwell = 0; onDwell(0, 0, 0); } };

  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    dragging = true; travelled = 0; velX = velY = 0; last = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
    resetDwell();
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType === "mouse") {
      hover = at(e);
      if (Math.hypot(hover.x - anchor.x, hover.y - anchor.y) > STILL) { anchor = hover; resetDwell(); }
    }
    if (!dragging || !last) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y;
    last = { x: e.clientX, y: e.clientY };
    travelled += Math.abs(dx) + Math.abs(dy);
    if (travelled > 6) canvas.classList.add("dragging");
    const k = 2.6 / (Math.min(canvas.clientWidth, canvas.clientHeight) || 1);
    spin(UP, dx * k); spin(SIDE, dy * k);
    velX = dx * k * 21; velY = dy * k * 21;
  };
  const end = () => { dragging = false; last = null; canvas.classList.remove("dragging"); };
  const leave = () => { hover = null; blocked = -1; resetDwell(); end(); };
  // Scrolling the page can slide a card under a still pointer; that must not open it.
  const scrolled = () => { hover = null; resetDwell(); };
  const click = (e: MouseEvent) => {
    if (travelled > 8) return; // that was a spin, not a tap
    const p = at(e), i = cardAt(p.x, p.y);
    if (i >= 0) { resetDwell(); blocked = i; onOpen(cards[i].tile); }
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("click", click);
  window.addEventListener("scroll", scrolled, { passive: true });

  /* ---------- hover: lift the card, settle the rest back, and open it if the pointer rests there ---------- */
  const lifted = new Float32Array(cards.length), live = new Set<number>();
  const updateHover = (dt: number) => {
    let want = -1;
    if (hover && !dragging) {
      const i = cardAt(hover.x, hover.y);
      want = i >= 0 ? i : i === -1 ? hoverIdx : -1; // hold through the gaps between cards
    }
    if (want !== hoverIdx) {
      if (hoverIdx >= 0) live.add(hoverIdx);
      if (want >= 0) live.add(want);
      hoverIdx = want;
      resetDwell();
      if (want !== blocked) blocked = -1;
    }
    canvas.classList.toggle("over", hoverIdx >= 0);

    if (hoverIdx >= 0 && hoverIdx !== blocked && hover) {
      dwell += dt / DWELL;
      if (dwell >= 1) { resetDwell(); blocked = hoverIdx; onOpen(cards[hoverIdx].tile); }
      else onDwell(dwell, hover.x, hover.y);
    }

    const ease = 1 - Math.pow(0.0009, dt);
    dimT += ((hoverIdx >= 0 ? 1 : 0) - dimT) * ease;
    const dim = 1 - 0.42 * dimT;
    material.color.setScalar(dim);
    let moved = false;
    for (const i of Array.from(live)) {
      const target = i === hoverIdx ? 1 : 0;
      const t = lifted[i] + (target - lifted[i]) * ease;
      lifted[i] = Math.abs(t - target) < 0.0015 ? target : t;
      const c = cards[i];
      writeCard(pos, c, 1 + lifted[i] * (HOVER_POP - 1));
      col.fill(1 + lifted[i] * (1 / dim - 1), c.v * 3, (c.v + PER + 1) * 3);
      moved = true;
      if (lifted[i] === 0 && i !== hoverIdx) live.delete(i);
    }
    if (moved) { posAttr.needsUpdate = true; colAttr.needsUpdate = true; }
  };

  /* ---------- loop ---------- */
  let raf = 0, prev = 0;
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (lite && !dragging && Math.hypot(velX, velY) < 0.05 && now - prev < 30) return; // drifting: 30 frames a second is enough
    const dt = Math.min(0.1, Math.max(0, (now - prev) / 1000));
    prev = now;
    if (held) return;
    if (!dragging) {
      // It stays whichever way up it was left; a card under the pointer holds it still.
      spin(UP, (AUTO + velX) * (1 - dimT) * dt);
      spin(SIDE, velY * (1 - dimT) * dt);
      const decay = Math.pow(0.0016, dt);
      velX *= decay; velY *= decay;
    }
    updateHover(dt);
    renderer.render(scene, camera);
  };
  const start = () => { if (raf) return; prev = performance.now(); raf = requestAnimationFrame(tick); };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; resetDwell(); };

  fit();
  const ro = new ResizeObserver(fit);
  if (canvas.parentElement) ro.observe(canvas.parentElement);

  return {
    start,
    stop,
    /** Freeze while a reel is open. */
    hold(on: boolean) { held = on; hover = null; end(); resetDwell(); },
    dispose() {
      stop(); ro.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", end);
      canvas.removeEventListener("pointercancel", end);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("click", click);
      window.removeEventListener("scroll", scrolled);
      geometry.dispose(); material.dispose(); texture.dispose(); renderer.dispose();
    },
  };
}

export type ReelOrb = Awaited<ReturnType<typeof createReelOrb>>;
