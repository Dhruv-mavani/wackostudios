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
const SHIFT = 0.4; // how far the sparks slide (screen units) per radian the orb turns; the nearest ones move this much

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

/**
 * One layout of cards: rings of latitude, every card the same size, fewer cards on the rings nearer the poles (a ring
 * there is shorter, and a card is as wide at its pole end as anywhere), and one card on each pole. Neighbours never overlap.
 */
function plan(Ha: number) { // Ha: a card's height as an angle round the sphere
  const h = 2 * Math.tan(Ha / 2);
  const room = Math.PI / 2 - Math.atan(0.5 * Math.hypot(1, ASPECT) * h * 1.04) - Ha / 2; // how far the outermost ring's middle may sit from the equator
  const m = Math.max(0, Math.round(room / (Ha * (1 + GAP)))); // rings each side of the equator
  const P = m ? room / m : 0;
  const Hn = m ? Math.min(Ha, P / (1 + GAP)) : Ha;
  const hn = 2 * Math.tan(Hn / 2), wn = hn * ASPECT;
  const rows: { lat: number; n: number }[] = [];
  for (let k = -m; k <= m; k++) {
    const lat = k * P, edge = Math.abs(lat) + Hn / 2; // the pole end of the card is the tightest place
    rows.push({ lat, n: Math.max(1, Math.floor((2 * Math.PI * Math.cos(edge)) / (wn * (1 + GAP)))) });
  }
  const r = Math.PI / 2 - (m * P + Hn / 2); // the free circle round each pole
  const hp = Math.min(hn, (Math.tan(r) / (0.5 * Math.hypot(1, ASPECT))) * 0.96);
  const pole = r > 0 && hp >= hn * 0.55;
  return { rows, wn, hn, hp, pole, count: rows.reduce((t, x) => t + x.n, 0) + (pole ? 2 : 0) };
}

/** The biggest-count layout that has no more cards than `target`, so no reel has to appear twice. */
function buildCards(count: number, target: number): Card[] {
  const r = mulberry32(424242), out: Card[] = [];
  let best = plan(0.9);
  for (let Ha = 0.2; Ha <= 0.9; Ha += 0.004) {
    const p = plan(Ha);
    if (p.count <= target && (p.count > best.count || best.count > target || (p.count === best.count && p.hn > best.hn))) best = p;
  }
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
  for (const row of best.rows) {
    const off = r() * Math.PI * 2;
    for (let i = 0; i < row.n; i++) add(row.lat, off + (i / row.n) * Math.PI * 2, best.wn * (0.95 + r() * 0.05), (r() - 0.5) * 0.05, 1 + r() * 0.02);
  }
  if (best.pole) { add(Math.PI / 2, 0, best.hp * ASPECT, 0, 1.01); add(-Math.PI / 2, 0, best.hp * ASPECT, 0, 1.01); }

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

  const cards = buildCards(posters.length, Math.min(posters.length, narrow ? 33 : 66));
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

  /* ---------- the sparks behind the orb: drifting dots and asterisks that follow the spin and shy away from the pointer ---------- */
  // They are drawn straight onto the screen (no 3D), in one draw call, behind everything the orb covers.
  const SPARKS = narrow ? 240 : lite ? 420 : 760;
  const sp = new Float32Array(SPARKS * 3), seeds = new Float32Array(SPARKS), rnd = mulberry32(7771);
  for (let i = 0; i < SPARKS; i++) { sp[i * 3] = rnd() * 2 - 1; sp[i * 3 + 1] = rnd() * 2 - 1; sp[i * 3 + 2] = 0.2 + rnd() * 0.8; seeds[i] = rnd(); } // z: how near (0.2 far to 1 near)
  const sparkGeo = new T.BufferGeometry();
  sparkGeo.setAttribute("position", new T.BufferAttribute(sp, 3));
  sparkGeo.setAttribute("seed", new T.BufferAttribute(seeds, 1));
  const sparkMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uAspect: { value: 1 }, uPx: { value: 1 }, uHot: { value: 0 }, uMouseOn: { value: 0 }, uShift: { value: new T.Vector2() }, uMouse: { value: new T.Vector2() } },
    vertexShader: `
      attribute float seed;
      uniform float uTime, uAspect, uPx, uHot, uMouseOn; uniform vec2 uShift, uMouse;
      varying float vA, vKind, vTone;
      void main() {
        float depth = position.z;
        vec2 p = position.xy + uShift * depth;
        p.x += sin(uTime * 0.15 + seed * 40.0) * 0.015 * depth;
        p.y += cos(uTime * 0.12 + seed * 31.0) * 0.02 * depth;
        p = fract(p * 0.5 + 0.5) * 2.0 - 1.0;
        vec2 d = (p - uMouse) * vec2(uAspect, 1.0);
        float k = uMouseOn * pow(max(0.0, 1.0 - length(d) / 0.45), 2.0); // how close the pointer is, 0 to 1
        p += normalize(d + 1e-5) / vec2(uAspect, 1.0) * k * 0.16 * depth;
        gl_Position = vec4(p, 0.9995, 1.0); // far back: the orb always covers them
        vKind = step(0.86, fract(seed * 7.31));
        vTone = fract(seed * 13.7);
        float twinkle = 0.65 + 0.35 * sin(uTime * (0.8 + seed * 1.6) + seed * 60.0);
        vA = (0.25 + 0.6 * depth) * twinkle * (1.0 + 0.5 * uHot + 0.9 * k);
        gl_PointSize = (1.3 + 3.2 * depth * fract(seed * 5.1 + 0.3) + vKind * 5.0 * depth + 6.0 * k * depth) * uPx;
      }`,
    fragmentShader: `
      varying float vA, vKind, vTone;
      void main() {
        vec2 c = gl_PointCoord - 0.5; float r = length(c) * 2.0, shape;
        if (vKind > 0.5) { // the asterisk
          float f = mix(0.18, 1.0, pow(abs(cos(atan(c.y, c.x) * 3.0)), 5.0));
          shape = 1.0 - smoothstep(f - 0.18, f, r);
        } else shape = 1.0 - smoothstep(0.2, 1.0, r);
        vec3 col = mix(vec3(0.75, 0.84, 1.0), vec3(0.906, 0.447, 0.286), clamp(step(0.55, vTone) + vKind, 0.0, 1.0));
        gl_FragColor = vec4(col, shape * vA);
      }`,
  });
  const sparks = new T.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  scene.add(sparks);
  const mouseNow = new T.Vector2(); // smoothed pointer position, in screen units (-1 to 1)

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
    sparkMat.uniforms.uAspect.value = w / h; sparkMat.uniforms.uPx.value = renderer.getPixelRatio();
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
  let ptr: { x: number; y: number } | null = null; // the finger or mouse, for the sparks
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
    if (e.pointerType === "mouse" || dragging) ptr = at(e);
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
    sparkMat.uniforms.uShift.value.x += dx * k * SHIFT; sparkMat.uniforms.uShift.value.y -= dy * k * SHIFT;
    velX = dx * k * 21; velY = dy * k * 21;
  };
  const end = () => { dragging = false; last = null; if (!hover) ptr = null; canvas.classList.remove("dragging"); };
  const leave = () => { hover = ptr = null; blocked = -1; resetDwell(); end(); };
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
      const u = sparkMat.uniforms.uShift.value; // the sparks drift with the orb's turn, and a little upwards on their own
      u.x += (AUTO + velX) * (1 - dimT) * dt * SHIFT; u.y += (0.012 - velY * (1 - dimT) * SHIFT) * dt;
    }
    const su = sparkMat.uniforms, to = ptr ? { x: (ptr.x / (canvas.clientWidth || 1)) * 2 - 1, y: 1 - (ptr.y / (canvas.clientHeight || 1)) * 2 } : null;
    if (to) { if (su.uMouseOn.value < 0.05) mouseNow.set(to.x, to.y); else mouseNow.lerp(new T.Vector2(to.x, to.y), 1 - Math.pow(0.0004, dt)); }
    su.uMouse.value.copy(mouseNow);
    su.uMouseOn.value += ((to ? 1 : 0) - su.uMouseOn.value) * (1 - Math.pow(0.002, dt));
    su.uTime.value += dt; su.uHot.value = dimT;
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
      geometry.dispose(); material.dispose(); texture.dispose(); sparkGeo.dispose(); sparkMat.dispose(); renderer.dispose();
    },
  };
}

export type ReelOrb = Awaited<ReturnType<typeof createReelOrb>>;
