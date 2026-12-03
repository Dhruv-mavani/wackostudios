"use client";

import { useEffect, useRef } from "react";
import type { ReceiptData } from "./Receipt";

/**
 * The booking receipt as a real piece of cloth-like paper, drawn with WebGL.
 *
 * The paper is a grid of points held together by springs. It prints out of the slot, then can be pulled: the points you grab
 * follow the pointer, the springs stretch (softest near the slot, so that is where it gives first), and the paper is torn
 * along the perforation by a crack that starts on the side you pull from and runs across as you keep pulling. The crack only
 * moves forward while you pull further, so if you stop halfway the paper stays half cut. Once torn off, the loose piece
 * keeps its momentum, flutters and bounces softly off the edges of the window.
 */

const W = 330, H = 396, S = 2; // paper size in px, and the sharpness of its texture
const TEAR_AT = 46; // where the perforation is, measured from the slot
const C = 52, CELL = W / (C - 1), R = Math.round(H / CELL) + 1, CY = H / (R - 1), N = C * R;
const PIN_ROWS = 3; // the rows inside the printer never move
const PRINT_END = 2.4, READY_AT = 3.2, STAMP_AT = 2.55;
const RP = Math.round(TEAR_AT / CY); // the perforation sits between row RP and row RP + 1
const NAVY = "#113462";

function drawArt(ctx: CanvasRenderingContext2D, d: ReceiptData, display: string, stampT: number, day: string) {
  const mono = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
  ctx.setTransform(S, 0, 0, S, 0, 0);
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
  const lsp = (v: string) => { (ctx as unknown as { letterSpacing: string }).letterSpacing = v; };
  ctx.textBaseline = "alphabetic"; ctx.fillStyle = NAVY; ctx.textAlign = "center";
  ctx.font = `800 17px ${display}`; lsp("2.4px"); ctx.fillText("WACKO STUDIOS", W / 2, 46);
  ctx.font = `10.5px ${mono}`; lsp("1px"); ctx.fillStyle = "rgba(17,52,98,.68)"; ctx.fillText(`BOOKING RECEIPT · ${d.ref}`, W / 2, 66);
  lsp("0px");
  const dash = (y: number) => { ctx.save(); ctx.setLineDash([4, 3]); ctx.strokeStyle = "rgba(17,52,98,.3)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(W - 20, y); ctx.stroke(); ctx.restore(); };
  dash(84);
  const fit = (t: string, max: number) => { let s = t; while (ctx.measureText(s).width > max && s.length > 1) s = s.slice(0, -1); return s === t ? t : s.trimEnd() + "…"; };
  const rows: [string, string][] = [["Intro call · 30 min", "Free"], ["Day", day], ["Time", `${d.time} IST`], ["For", d.name], ["Topic", d.topic === "Not sure yet" ? "Open discussion" : d.topic]];
  rows.forEach(([k, v], i) => {
    const y = 112 + i * 26;
    ctx.textAlign = "left"; ctx.font = `12.5px ${mono}`; ctx.fillStyle = NAVY; ctx.fillText(k, 20, y);
    const kw = ctx.measureText(k).width;
    ctx.textAlign = "right"; ctx.font = `700 12.5px ${mono}`; ctx.fillText(fit(v, W - 40 - kw - 12), W - 20, y);
  });
  dash(236);
  ctx.textAlign = "left"; ctx.font = `800 16px ${mono}`; ctx.fillText("Total", 20, 266);
  ctx.textAlign = "right"; ctx.fillText("₹0", W - 20, 266);
  // barcode
  let seed = 0; for (const ch of d.ref) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  ctx.fillStyle = NAVY; let x = W * 0.11; const x1 = W * 0.89;
  while (x < x1) { seed = (seed * 1664525 + 1013904223) >>> 0; const w = 1 + (seed >>> 29) % 3, gap = 1.5 + ((seed >>> 26) % 3); ctx.fillRect(x, 346, w, 30); x += w + gap; }
  // the stamp slams down
  if (stampT > 0) {
    const t = Math.min(1, stampT), sc = 1 + 1.2 * Math.pow(1 - t, 2) * (t < 1 ? 1 : 0), a = Math.min(1, t * 2.4);
    ctx.save(); ctx.translate(W / 2, 312); ctx.rotate((-6 * Math.PI) / 180); ctx.scale(sc, sc); ctx.globalAlpha = a;
    ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.strokeStyle = "#1a8f4a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.roundRect(-76, -18, 152, 36, 9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#1a8f4a"; ctx.textAlign = "center"; ctx.font = `800 15px ${mono}`; lsp("1.8px"); ctx.fillText("RECEIVED", 10, 5);
    lsp("0px"); ctx.strokeStyle = "#1a8f4a"; ctx.lineWidth = 3.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(-57, 0); ctx.lineTo(-52, 5); ctx.lineTo(-44, -5); ctx.stroke();
    ctx.restore();
  }
}

const VS = `#version 300 es
in vec3 aPos; in vec2 aUv; in vec2 aFlags;
uniform vec2 uRes; uniform vec2 uShOff; uniform float uShadow;
out vec2 vUv; out vec3 vPos; out vec2 vFlags;
void main(){
  vec3 p = aPos;
  vec2 c = uRes * 0.5;
  vec2 xy = p.xy + (p.xy - c) * (p.z / 1100.0);
  if (uShadow > 0.0) xy += uShOff + vec2(0.18, 0.34) * max(p.z, 0.0);
  gl_Position = vec4(xy.x / uRes.x * 2.0 - 1.0, 1.0 - xy.y / uRes.y * 2.0, 0.0, 1.0);
  vUv = aUv; vPos = aPos; vFlags = aFlags;
}`;
const FS = `#version 300 es
precision highp float;
in vec2 vUv; in vec3 vPos; in vec2 vFlags;
uniform sampler2D uTex; uniform float uY0; uniform vec2 uSize; uniform float uShadow;
out vec4 o;
void main(){
  if (vFlags.y < 0.5 && vPos.y < uY0) discard;
  float xPx = vUv.x * uSize.x, yPx = vUv.y * uSize.y;
  float tri = abs(mod(xPx, 12.0) - 6.0) / 6.0;
  if (yPx > uSize.y - 8.0 * tri) discard;
  if (uShadow > 0.0) { o = vec4(0.0, 0.0, 0.0, uShadow); return; }
  vec4 t = texture(uTex, vUv);
  vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
  if (n.z < 0.0) n = -n;
  float d = max(dot(n, normalize(vec3(-0.35, -0.55, 0.76))), 0.0);
  float sh = 0.8 + 0.26 * d;
  float lip = vFlags.y < 0.5 ? mix(0.5, 1.0, smoothstep(0.0, 26.0, vPos.y - uY0)) : 1.0;
  vec3 col = t.rgb * sh * lip;
  col = mix(col, vec3(0.94, 0.93, 0.89) * sh, vFlags.x * 0.7);
  o = vec4(col, 1.0);
}`;

type Props = { data: ReceiptData; day: string; printerRef: React.RefObject<HTMLElement | null>; run: number; onReady: () => void; onTorn: () => void; onFallback: () => void };

export default function ReceiptCloth({ data, day, printerRef, run, onReady, onTorn, onFallback }: Props) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const cb = useRef({ onReady, onTorn, onFallback });
  useEffect(() => { cb.current = { onReady, onTorn, onFallback }; });

  useEffect(() => {
    const cv = cvRef.current, printer = printerRef.current;
    if (!cv || !printer) return;
    const gl = cv.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) { cb.current.onFallback(); return; }
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = matchMedia("(pointer: coarse)").matches;
    // no 3D paper for people who asked for less motion, or on screens too narrow for a 330px receipt: a still receipt instead
    if (still || innerWidth < 350) { cb.current.onFallback(); return; }

    /* ---------- the printed art, as a texture ---------- */
    const art = document.createElement("canvas"); art.width = W * S; art.height = H * S;
    const actx = art.getContext("2d")!;
    const display = getComputedStyle(document.documentElement).getPropertyValue("--f-display").trim() || "sans-serif";
    const tex = gl.createTexture();
    const upload = (stamp: number) => {
      drawArt(actx, data, display, stamp, day);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
    };
    upload(0);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    let fontsDone = false;
    let started = false, t0 = 0; // printing waits for the fonts, so the text never changes while the paper comes out
    document.fonts.ready.then(() => { fontsDone = true; upload(0); gl.generateMipmap(gl.TEXTURE_2D); t0 = performance.now(); started = true; });

    /* ---------- the program ---------- */
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn("Receipt shader:", gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { cb.current.onFallback(); return; }
    gl.useProgram(prog);
    const U = (n: string) => gl.getUniformLocation(prog, n);
    const uRes = U("uRes"), uShOff = U("uShOff"), uShadow = U("uShadow"), uY0 = U("uY0"), uSize = U("uSize");
    gl.uniform1i(U("uTex"), 0); gl.uniform2f(uSize, W, H);
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const mkBuf = (data: BufferSource, loc: string, size: number, usage: number) => {
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage);
      const l = gl.getAttribLocation(prog, loc); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); return b;
    };

    /* ---------- the cloth ---------- */
    const P = new Float32Array(N * 3), Q = new Float32Array(N * 3), UV = new Float32Array(N * 2), FL = new Float32Array(N * 2);
    const pinned = new Uint8Array(N), held = new Uint8Array(N), attached = new Uint8Array(N).fill(1), side = new Uint8Array(N), drawn = new Uint8Array(N).fill(1);
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const p = j * C + i; UV[p * 2] = i / (C - 1); UV[p * 2 + 1] = j / (R - 1); if (j < PIN_ROWS) pinned[p] = 1; }
    const posBuf = mkBuf(P, "aPos", 3, gl.DYNAMIC_DRAW);
    mkBuf(UV, "aUv", 2, gl.STATIC_DRAW);
    const flBuf = mkBuf(FL, "aFlags", 2, gl.DYNAMIC_DRAW);
    const idxBuf = gl.createBuffer();

    const ca: number[] = [], cbb: number[] = [], cr: number[] = [], cs: number[] = [], ck: number[] = [], cx1: number[] = [], cx2: number[] = [];
    const hId = new Int32Array(N).fill(-1), vId = new Int32Array(N).fill(-1);
    const dist = (a: number, b: number) => { const ax = (a % C) * CELL, ay = Math.floor(a / C) * CY, bx = (b % C) * CELL, by = Math.floor(b / C) * CY; return Math.hypot(ax - bx, ay - by); };
    const add = (a: number, b: number, stiff: number, kind: number, x1 = -1, x2 = -1) => { ca.push(a); cbb.push(b); cr.push(dist(a, b)); cs.push(stiff); ck.push(kind); cx1.push(x1); cx2.push(x2); return ca.length - 1; };
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
      const p = j * C + i;
      if (i < C - 1) hId[p] = add(p, p + 1, 0.9, 0);
      if (j < R - 1) vId[p] = add(p, p + C, j <= RP + 3 ? 0.22 : 0.85, 1); // softest near the slot, so the paper gives there first
    }
    const diag1 = new Int32Array(N).fill(-1);
    for (let j = 0; j < R - 1; j++) for (let i = 0; i < C - 1; i++) { const p = j * C + i; diag1[p] = add(p, p + C + 1, 0.5, 2); add(p + 1, p + C, 0.5, 2); }
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
      const p = j * C + i;
      if (i < C - 2) add(p, p + 2, 0.55, 3, hId[p], hId[p + 1]);
      if (j < R - 2) add(p, p + 2 * C, 0.55, 3, vId[p], vId[p + C]);
    }
    const M = ca.length, alive = new Uint8Array(M).fill(1);
    const tris: number[] = []; // 3 vertices and 3 edges per triangle
    const triE: number[] = [];
    for (let j = 0; j < R - 1; j++) for (let i = 0; i < C - 1; i++) {
      const p = j * C + i;
      tris.push(p, p + 1, p + C + 1); triE.push(hId[p], vId[p + 1], diag1[p]);
      tris.push(p, p + C + 1, p + C); triE.push(vId[p], hId[p + C], diag1[p]);
    }
    const T = tris.length / 3;
    const nbr = new Int32Array(N * 4).fill(-1); // structural neighbours, for working out what is still attached
    for (let p = 0; p < N; p++) { if (hId[p] >= 0) { nbr[p * 4 + 1] = hId[p]; nbr[(p + 1) * 4] = hId[p]; } if (vId[p] >= 0) { nbr[p * 4 + 3] = vId[p]; nbr[(p + C) * 4 + 2] = vId[p]; } }

    // the crack: it wanders a little around the perforation, so the tear is ragged
    const cut = new Int32Array(C); let r = RP;
    for (let i = 0; i < C; i++) { const u = Math.random(); r = Math.max(RP - 1, Math.min(RP + 1, r + (u < 0.28 ? -1 : u > 0.72 ? 1 : 0))); cut[i] = r; }
    for (let p = 0; p < N; p++) side[p] = Math.floor(p / C) > cut[p % C] ? 1 : 0;
    const crossing: number[] = [];
    for (let k = 0; k < M; k++) if (side[ca[k]] !== side[cbb[k]]) crossing.push(k);
    let order: number[] = [], tearP = 0, broken = 0, fromLeft = true, orderBuilt = false, tornOff = false, maxPull = 0;

    let idxCount = 0;
    const rebuild = () => {
      const idx: number[] = []; drawn.fill(0);
      for (let t = 0; t < T; t++) if (alive[triE[t * 3]] && alive[triE[t * 3 + 1]] && alive[triE[t * 3 + 2]]) { const a = tris[t * 3], b = tris[t * 3 + 1], c = tris[t * 3 + 2]; idx.push(a, b, c); drawn[a] = drawn[b] = drawn[c] = 1; }
      idxCount = idx.length;
      gl.bindVertexArray(vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.DYNAMIC_DRAW);
      // which points are still attached to the slot, and which edges have been torn (the paper fibres show pale there)
      attached.fill(0); const stack: number[] = [];
      for (let p = 0; p < N; p++) if (pinned[p]) { attached[p] = 1; stack.push(p); }
      while (stack.length) { const p = stack.pop()!; for (let d = 0; d < 4; d++) { const k = nbr[p * 4 + d]; if (k < 0 || !alive[k]) continue; const q = ca[k] === p ? cbb[k] : ca[k]; if (!attached[q]) { attached[q] = 1; stack.push(q); } } }
      for (let p = 0; p < N; p++) {
        let edge = 0; for (let d = 0; d < 4; d++) { const k = nbr[p * 4 + d]; if (k >= 0 && !alive[k]) edge = 1; }
        FL[p * 2] = edge; FL[p * 2 + 1] = attached[p] ? 0 : 1;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, flBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, FL);
      if (!tornOff) { let any = false; for (let p = 0; p < N; p++) if (side[p] && attached[p]) { any = true; break; } if (!any) { tornOff = true; cb.current.onTorn(); } }
    };
    rebuild();

    /* ---------- placing the paper under the slot ---------- */
    let ax = 0, ay = 0;
    const anchor = () => { const q = printer.getBoundingClientRect(); ax = q.left + q.width / 2 - W / 2; ay = q.top + 17; };
    const place = (off: number) => { for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const p = (j * C + i) * 3; P[p] = ax + i * CELL; P[p + 1] = ay + j * CY + off; P[p + 2] = 0; } };
    anchor(); place(-H - 40); Q.set(P);

    /* ---------- the pointer ---------- */
    let ptrX = 0, ptrY = 0, holding = false, startX = 0, startY = 0, lift = 0, moved = 0, lastX = 0, lastY = 0, ready = false;
    const cluster: number[] = [], offX: number[] = [], offY: number[] = [];
    const hit = (x: number, y: number) => {
      const reach = coarse ? 46 : 26; let best = -1, bd = reach * reach;
      for (let p = RP * C + C; p < N; p++) { if (!drawn[p]) continue; const dx = P[p * 3] - x, dy = P[p * 3 + 1] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = p; } }
      return best;
    };
    const setCursor = (c: string) => { document.documentElement.style.cursor = c; };
    const down = (e: PointerEvent) => {
      if (!ready || e.button > 0) return;
      const g = hit(e.clientX, e.clientY); if (g < 0) return;
      e.preventDefault(); e.stopPropagation();
      holding = true; ptrX = startX = lastX = e.clientX; ptrY = startY = lastY = e.clientY; moved = 0; cluster.length = offX.length = offY.length = 0;
      for (let p = 0; p < N; p++) if (drawn[p] && !pinned[p] && Math.hypot(P[p * 3] - P[g * 3], P[p * 3 + 1] - P[g * 3 + 1]) < (coarse ? 26 : 15)) { cluster.push(p); offX.push(P[p * 3] - e.clientX); offY.push(P[p * 3 + 1] - e.clientY); held[p] = 1; }
      if (!orderBuilt) { fromLeft = P[g * 3] < ax + W / 2; }
      setCursor("grabbing");
    };
    const move = (e: PointerEvent) => {
      if (!holding) { if (ready) setCursor(hit(e.clientX, e.clientY) >= 0 ? "grab" : ""); return; }
      ptrX = e.clientX; ptrY = e.clientY; moved += Math.hypot(e.clientX - lastX, e.clientY - lastY); lastX = e.clientX; lastY = e.clientY;
      if (!tornOff) maxPull = Math.max(maxPull, Math.hypot(ptrX - startX, ptrY - startY));
      e.preventDefault();
    };
    const up = () => {
      if (!holding) return;
      holding = false; for (const p of cluster) held[p] = 0; cluster.length = 0; setCursor("");
    };
    const swallow = (e: MouseEvent) => { if (moved > 4) { e.stopPropagation(); e.preventDefault(); moved = 0; } };
    let touchGrab = false;
    const tStart = (e: TouchEvent) => { const t = e.touches[0]; touchGrab = !!t && ready && e.touches.length === 1 && hit(t.clientX, t.clientY) >= 0; if (touchGrab && e.cancelable) e.preventDefault(); };
    const tMove = (e: TouchEvent) => { if (touchGrab && e.cancelable) e.preventDefault(); };
    const tEnd = () => { touchGrab = false; };
    window.addEventListener("touchstart", tStart, { capture: true, passive: false }); window.addEventListener("touchmove", tMove, { capture: true, passive: false });
    window.addEventListener("touchend", tEnd, true); window.addEventListener("touchcancel", tEnd, true);
    window.addEventListener("pointerdown", down, true); window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true); window.addEventListener("pointercancel", up, true); window.addEventListener("click", swallow, true);

    /* ---------- the loop ---------- */
    const dpr = Math.min(coarse ? 1.5 : 2, window.devicePixelRatio || 1);
    const resize = () => { cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr); };
    resize(); window.addEventListener("resize", resize);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    let slowN = 0, slowT = 0, prevNow = performance.now(), judged = false;
    let raf = 0, stampDrawn = 0, last = performance.now(), acc = 0;

    const breakTo = (n: number) => {
      if (!orderBuilt) {
        order = crossing.slice().sort((a, b) => {
          const ka = fromLeft ? Math.min(ca[a] % C, cbb[a] % C) : -Math.max(ca[a] % C, cbb[a] % C), kb = fromLeft ? Math.min(ca[b] % C, cbb[b] % C) : -Math.max(ca[b] % C, cbb[b] % C);
          return ka - kb || a - b;
        });
        orderBuilt = true;
      }
      const target = Math.min(order.length, n);
      if (target <= broken) return;
      for (let k = broken; k < target; k++) alive[order[k]] = 0;
      broken = target; rebuild();
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) { last = now; return; }
      if (!started) { anchor(); place(-H - 40); Q.set(P); draw(); return; }
      const t = (now - t0) / 1000;
      if (t > 0.5 && t < PRINT_END) { slowN++; slowT += now - prevNow; }
      if (t >= PRINT_END && !judged) { judged = true; if (slowN > 10 && slowT / slowN > 42) { cb.current.onFallback(); return; } }
      prevNow = now;
      anchor();
      if (t < PRINT_END + 0.3) { // printing: the paper steps out of the slot
        const u = Math.max(0, Math.min(1, (t - 0.3) / (PRINT_END - 0.3)));
        place((Math.floor(u * 34) / 34 - 1) * (H + 40));
        Q.set(P);
      } else {
        if (!ready && t >= READY_AT) { ready = true; cb.current.onReady(); }
        acc += Math.min(0.05, (now - last) / 1000); last = now;
        while (acc >= 1 / 60) { acc -= 1 / 60; stepSim(t); }
      }
      if (t >= STAMP_AT && stampDrawn < 1 && fontsDone) { const s = (t - STAMP_AT) / 0.5; upload(Math.min(1, s)); gl.generateMipmap(gl.TEXTURE_2D); if (s >= 1) stampDrawn = 1; }
      draw();
    };

    const stepSim = (t: number) => {
      const iw = innerWidth, ih = innerHeight;
      // the pull: it only ever moves the crack forward, so letting go halfway leaves the paper half torn
      if (holding && !tornOff) { const want = Math.max(0, Math.min(1, (maxPull - 70) / 250)); if (want > tearP) { tearP = want; breakTo(Math.floor(tearP * crossing.length)); } }
      lift += ((holding ? (tornOff ? 16 : 5) : 0) - lift) * 0.15;
      // move
      for (let p = 0; p < N; p++) {
        const b = p * 3;
        if (pinned[p] && attached[p]) { const i = p % C, j = Math.floor(p / C); Q[b] = P[b] = ax + i * CELL; Q[b + 1] = P[b + 1] = ay + j * CY; Q[b + 2] = P[b + 2] = 0; continue; }
        if (held[p]) { Q[b] = P[b]; Q[b + 1] = P[b + 1]; Q[b + 2] = P[b + 2]; continue; }
        const free = !attached[p], damp = free ? 0.982 : 0.96;
        const vx = (P[b] - Q[b]) * damp, vy = (P[b + 1] - Q[b + 1]) * damp, vz = (P[b + 2] - Q[b + 2]) * 0.85;
        Q[b] = P[b]; Q[b + 1] = P[b + 1]; Q[b + 2] = P[b + 2];
        P[b] += vx; P[b + 1] += vy; P[b + 2] += vz - P[b + 2] * (free ? 0.05 : 0.04); // paper wants to lie flat
        if (!still && free) P[b + 2] += Math.sin(t * 1.9 + p * 0.011 + (p % C) * 0.17) * 0.05 * (Math.floor(p / C) / R);
      }
      for (let it = 0; it < 4; it++) {
        for (let k = 0; k < M; k++) {
          if (!alive[k]) continue;
          if (ck[k] === 3 && (!alive[cx1[k]] || !alive[cx2[k]])) continue;
          const a = ca[k], bq = cbb[k], wa = pinned[a] && attached[a] || held[a] ? 0 : 1, wb = pinned[bq] && attached[bq] || held[bq] ? 0 : 1, ws = wa + wb;
          if (!ws) continue;
          const A = a * 3, B = bq * 3, dx = P[B] - P[A], dy = P[B + 1] - P[A + 1], dz = P[B + 2] - P[A + 2];
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, f = (cs[k] * (d - cr[k])) / d / ws;
          P[A] += dx * f * wa; P[A + 1] += dy * f * wa; P[A + 2] += dz * f * wa;
          P[B] -= dx * f * wb; P[B + 1] -= dy * f * wb; P[B + 2] -= dz * f * wb;
        }
        for (let n = 0; n < cluster.length; n++) { const p = cluster[n], b = p * 3; P[b] = ptrX + offX[n]; P[b + 1] = ptrY + offY[n]; P[b + 2] += (lift - P[b + 2]) * 0.3; }
      }
      // paper remembers its shape: the loose piece is gently pulled back towards a flat, undamaged copy of itself, so it
      // swings and flutters while it is moved but straightens out once let go (it never ends up a crumpled wad)
      if (tornOff) {
        let n = 0, cx = 0, cy = 0, rx = 0, ry = 0;
        for (let p = 0; p < N; p++) if (!attached[p] && drawn[p]) { n++; cx += P[p * 3]; cy += P[p * 3 + 1]; rx += (p % C) * CELL; ry += Math.floor(p / C) * CY; }
        if (n > 20) {
          cx /= n; cy /= n; rx /= n; ry /= n;
          let sn = 0, cs2 = 0;
          for (let p = 0; p < N; p++) if (!attached[p] && drawn[p]) { const ux = (p % C) * CELL - rx, uy = Math.floor(p / C) * CY - ry, vx = P[p * 3] - cx, vy = P[p * 3 + 1] - cy; cs2 += ux * vx + uy * vy; sn += ux * vy - uy * vx; }
          const th = Math.atan2(sn, cs2), co = Math.cos(th), si = Math.sin(th), k = holding ? 0.035 : 0.16;
          for (let p = 0; p < N; p++) {
            if (attached[p] || !drawn[p] || held[p]) continue;
            const ux = (p % C) * CELL - rx, uy = Math.floor(p / C) * CY - ry, b = p * 3;
            P[b] += (cx + co * ux - si * uy - P[b]) * k; P[b + 1] += (cy + si * ux + co * uy - P[b + 1]) * k; P[b + 2] -= P[b + 2] * (holding ? 0.03 : 0.2);
          }
        }
      }
      // loose paper stays inside the window and bounces softly
      for (let p = 0; p < N; p++) {
        if (attached[p]) continue;
        const b = p * 3, by = b + 1;
        if (P[b] < 0) { const v = Math.abs(P[b] - Q[b]); P[b] = 0; Q[b] = -0.4 * v; } else if (P[b] > iw) { const v = Math.abs(P[b] - Q[b]); P[b] = iw; Q[b] = iw + 0.4 * v; }
        if (P[by] < 0) { const v = Math.abs(P[by] - Q[by]); P[by] = 0; Q[by] = -0.4 * v; } else if (P[by] > ih) { const v = Math.abs(P[by] - Q[by]); P[by] = ih; Q[by] = ih + 0.4 * v; }
      }
    };

    const draw = () => {
      gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, P);
      gl.uniform2f(uRes, innerWidth, innerHeight); gl.uniform1f(uY0, ay);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1f(uShadow, 0.13); gl.uniform2f(uShOff, 11, 19); gl.drawElements(gl.TRIANGLES, idxCount, gl.UNSIGNED_INT, 0);
      gl.uniform1f(uShadow, 0.2); gl.uniform2f(uShOff, 4, 8); gl.drawElements(gl.TRIANGLES, idxCount, gl.UNSIGNED_INT, 0);
      gl.uniform1f(uShadow, 0); gl.drawElements(gl.TRIANGLES, idxCount, gl.UNSIGNED_INT, 0);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf); setCursor("");
      window.removeEventListener("touchstart", tStart, true); window.removeEventListener("touchmove", tMove, true);
      window.removeEventListener("touchend", tEnd, true); window.removeEventListener("touchcancel", tEnd, true);
      window.removeEventListener("pointerdown", down, true); window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true); window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("click", swallow, true); window.removeEventListener("resize", resize);
      // (the context is not force-lost: React may mount this twice on the same canvas in development)
      gl.deleteProgram(prog); gl.deleteTexture(tex); gl.deleteVertexArray(vao);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, data.ref, data.name, data.time, data.topic, data.date, day]);

  return <canvas ref={cvRef} className="rc-cloth" aria-hidden="true" />;
}
