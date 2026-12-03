"use client";

import { useEffect, useRef, useState } from "react";
import { REELS } from "@/lib/reels";
import CountUp from "./CountUp";
import { CLIENTS } from "@/lib/data";
import Split from "./Split";

const poster = (i: number) => `/reels/${REELS[i].file}.jpg`;

const short = (n: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
const STATS = ["views", "likes", "comments"] as const;
const ICONS = {
  views: <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z" />,
  likes: <path d="M12 20s-8-4.8-8-11a4.4 4.4 0 018-2.6A4.4 4.4 0 0120 9c0 6.2-8 11-8 11z" />,
  comments: <path d="M20.5 11.5a8 8 0 01-11.8 7L3.5 20l1.6-4.8a8 8 0 1115.4-3.7z" />,
};
// Totals across the reels that have public figures. Rounded down, so the page never claims more than the sum.
const COUNTED = REELS.filter((r) => r.views);
const floorShort = (n: number) => { const unit = n >= 1e6 ? 1e6 : n >= 1e3 ? 1e3 : 1; return { to: Math.floor(n / unit), suffix: `${unit === 1e6 ? "M" : unit === 1e3 ? "K" : ""}+` }; };
// Three rows, dealt out in turn so each row has a mix of viral, brand and our own reels.
// Reels kept out of the rows and the player (text-only quote reels). They stay in REELS on purpose, so the totals above still count them.
const HIDDEN = new Set(["fh-CqTBzSbg4CS", "fh-Cp8BVJ-BRo0", "fh-CpIRNrdBG2E", "fh-CpvAPtFJ0UD", "fh-CqLTl7zBzNs", "fh-Cq3EqyAh3a5", "fh-Cpc7WYgBjFq", "fh-CpnVQG9Bsc1", "fh-CsbfeuIAtMt"]);
// Show a reel only if it has 10M+ views, or it has under 1M or no figure at all (client-brand reels and our own cards, always kept).
const SHOWN = REELS.map((_, i) => i).filter((i) => { const v = REELS[i].views; return !HIDDEN.has(REELS[i].file) && (!v || v < 1e6 || v >= 1e7); });
// Brand logos come from the client list (same names); our own cards use the Wacko Studios logo.
const LOGOS = new Map<string, { logo: string; w: number; h: number }>([...CLIENTS.map((c) => [c.name, c] as const), ["Wacko Studios", { logo: "/wacko-studios-lockup.webp", w: 700, h: 569 }] as const]);
const SHOWN_SET = new Set(SHOWN);
// Each row is repeated this many times so a wide screen is always filled, however few reels a row has.
const COPIES = 4;
const ROWS = [0, 1, 2].map((r) => SHOWN.filter((_, k) => k % 3 === r));
const TOTALS = STATS.map((k) => ({ k, v: floorShort(COUNTED.reduce((sum, r) => sum + (r[k] ?? 0), 0)) }));

/**
 * "Thumbs stopped": three rows of reel covers that slide on their own (left to right, right to left, left to right).
 * Hover pauses a row; click or tap a reel to open it full screen with sound.
 */
export default function Reels() {
  const rows = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const wantSound = useRef(true); // remembers a visitor who switched the sound off
  const [open, setOpen] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);

  /** Starts a reel in the player. Called straight from the click or tap, which is what lets phones play it with sound. */
  const show = (i: number, dir = 1) => {
    const d = dialog.current, v = video.current;
    if (!d || !v) return;
    let n = (i + REELS.length) % REELS.length;
    while (!SHOWN_SET.has(n)) n = (n + dir + REELS.length) % REELS.length; // prev and next skip the hidden ones
    if (!d.open) {
      d.showModal();
      d.ownerDocument.documentElement.style.overflow = "hidden";
    }
    setOpen(n); setFailed(false); setPaused(false);
    // H.264 plays almost everywhere; WebM is the backup for browsers built without it.
    const ext = !REELS[n].webm || v.canPlayType('video/mp4; codecs="avc1.42E01E"') ? "mp4" : "webm";
    v.poster = poster(n);
    v.src = `/reels/${REELS[n].file}.${ext}`;
    v.muted = !wantSound.current;
    setMuted(v.muted);
    v.play().catch((e: unknown) => {
      // A hover is not a click, so the browser may refuse sound: play it silent and offer "Tap for sound".
      if (e instanceof DOMException && e.name === "NotAllowedError") {
        v.muted = true; setMuted(true);
        v.play().catch(() => setPaused(true));
      }
    });
  };
  const closed = () => {
    const v = video.current;
    if (v) { v.pause(); v.removeAttribute("src"); v.load(); }
    document.documentElement.style.overflow = "";
    setOpen(null);
  };
  const close = () => dialog.current?.close();

  const sound = () => {
    const v = video.current;
    if (!v) return;
    v.muted = !v.muted;
    wantSound.current = !v.muted;
    setMuted(v.muted);
    if (v.paused) v.play().catch(() => {});
  };
  const playPause = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {}); else v.pause();
  };

  // The three rows slide on their own (row 2 the other way) and can be dragged with the mouse or a finger. Only runs on screen.
  useEffect(() => {
    const host = rows.current;
    if (!host) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const R = Array.from(host.querySelectorAll<HTMLElement>(".rl-row")).map((el, r) => ({
      el, track: el.firstElementChild as HTMLElement, dir: r === 1 ? -1 : 1, x: 0, half: 1, hover: false, drag: false, startX: 0, startPos: 0, moved: 0,
    }));
    let raf = 0, visible = false, prev = performance.now();
    const place = (o: (typeof R)[number]) => {
      if (o.half > 1) { o.x = ((o.x % o.half) + o.half) % o.half - o.half; } // keep it between -half and 0 so the loop never shows a seam
      o.track.style.transform = `translate3d(${o.x.toFixed(1)}px,0,0)`;
    };
    const measure = () => R.forEach((o) => { o.half = o.track.scrollWidth / COPIES; if (o.x === 0) o.x = -o.half / 2; place(o); });
    const tick = (t: number) => {
      raf = 0;
      const dt = Math.min(48, t - prev); prev = t;
      R.forEach((o) => { if (!calm && !o.hover && !o.drag) { o.x += o.dir * dt * 0.045; place(o); } });
      if (visible) raf = requestAnimationFrame(tick);
    };
    const start = () => { if (visible && !raf) { prev = performance.now(); raf = requestAnimationFrame(tick); } };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }, { rootMargin: "100px" });
    io.observe(host);
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    const off: (() => void)[] = [];
    R.forEach((o) => {
      const { el } = o;
      const down = (e: PointerEvent) => { if (e.pointerType === "mouse" && e.button !== 0) return; o.drag = true; o.moved = 0; o.startX = e.clientX; o.startPos = o.x; };
      const move = (e: PointerEvent) => { if (!o.drag) return; o.moved = Math.max(o.moved, Math.abs(e.clientX - o.startX)); if (o.moved > 5) { el.classList.add("dragging"); o.x = o.startPos + (e.clientX - o.startX); place(o); } };
      const up = () => { if (!o.drag) return; o.drag = false; el.classList.remove("dragging"); };
      const enter = (e: PointerEvent) => { if (e.pointerType === "mouse") o.hover = true; };
      const leave = (e: PointerEvent) => { if (e.pointerType === "mouse") { o.hover = false; start(); } };
      const click = (e: MouseEvent) => { if (o.moved > 5) { e.stopPropagation(); e.preventDefault(); o.moved = 0; } };
      // a sideways trackpad swipe or shift + wheel scrolls the row; plain up/down wheel still scrolls the page
      const wheel = (e: WheelEvent) => {
        const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
        if (!dx) return;
        e.preventDefault(); o.x -= dx; place(o);
      };
      el.addEventListener("wheel", wheel, { passive: false });
      el.addEventListener("pointerdown", down); addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
      el.addEventListener("pointerenter", enter); el.addEventListener("pointerleave", leave); el.addEventListener("click", click, true);
      off.push(() => { el.removeEventListener("wheel", wheel); el.removeEventListener("pointerdown", down); removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); el.removeEventListener("pointerenter", enter); el.removeEventListener("pointerleave", leave); el.removeEventListener("click", click, true); });
    });
    measure();
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); off.forEach((f) => f()); };
  }, []);

  return (
    <section className="reels" id="reels" aria-label="Our reels">
      <div className="in">
        <p className="eyebrow">Reels we made</p>
        <Split parts={["Thumbs ", { em: "stopped." }]} />
        <dl className="reel-totals rv">
          {TOTALS.map((t) => <div key={t.k}><dt>{t.k}</dt><dd><CountUp to={t.v.to} suffix={t.v.suffix} /></dd></div>)}
        </dl>
      </div>

      <div className="rl-rows" ref={rows}>
        {ROWS.map((row, r) => (
          <div className="rl-row" key={r}>
            <div className="rl-track">
              {Array.from({ length: COPIES }, (_, copy) => row.map((i) => {
                const rr = REELS[i];
                return (
                  <button
                    type="button"
                    className="rl-card"
                    key={`${copy}-${rr.file}`}
                    onClick={() => show(i)}
                    aria-hidden={copy > 0 || undefined}
                    tabIndex={copy > 0 ? -1 : 0}
                    aria-label={`Play reel ${i + 1} of ${REELS.length}${rr.brand ? `, ${rr.brand}` : ""}${rr.views ? `, ${short(rr.views)} views` : ""}`}
                  >
                    <span className="rl-shot">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={poster(i)} alt="" loading="lazy" decoding="async" draggable={false} />
                      <span className="rl-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" /></svg></span>
                    </span>
                    {(rr.brand || rr.views) && (
                      <span className="rl-cap">
                        {rr.brand && LOGOS.get(rr.brand) && (
                          <span className={`rl-logo${rr.brand === "Wacko Studios" ? " tall" : ""}`} aria-hidden="true">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={LOGOS.get(rr.brand)!.logo} alt="" width={LOGOS.get(rr.brand)!.w} height={LOGOS.get(rr.brand)!.h} loading="lazy" draggable={false} />
                          </span>
                        )}
                        {rr.brand && !LOGOS.get(rr.brand) && <b className="rl-name">{rr.brand}</b>}
                        {rr.views && <span className="rl-views"><b>{short(rr.views)}</b><small>views</small></span>}
                      </span>
                    )}
                  </button>
                );
              }))}
            </div>
          </div>
        ))}
      </div>
      <p className="orb-hint" aria-hidden="true">Drag any row · hover to pause · click a reel to play it</p>
      <noscript>
        <p className="in reel-ns">Turn on JavaScript to watch the reels, or open them directly: {REELS.map((r, i) => <a key={r.file} href={`/reels/${r.file}.mp4`}>Reel {i + 1}{i < REELS.length - 1 ? ", " : ""}</a>)}.</p>
      </noscript>

      <dialog
        ref={dialog}
        className="theatre"
        aria-label="Reel player"
        onClose={closed}
        onClick={(e) => { if (e.target === e.currentTarget) close(); }}
        onKeyDown={(e) => {
          if (open === null) return;
          if (e.key === "ArrowRight") show(open + 1, 1);
          if (e.key === "ArrowLeft") show(open - 1, -1);
        }}
        style={open === null ? undefined : ({ "--poster": `url(${poster(open)})` } as React.CSSProperties)}
      >
        <button type="button" className="th-btn th-close" onClick={close} aria-label="Close reel" autoFocus>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <button type="button" className="th-btn th-prev" onClick={() => open !== null && show(open - 1, -1)} aria-label="Previous reel">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <div className="th-col">
        <div className="th-frame">
          <video
            ref={video}
            playsInline
            loop
            onClick={playPause}
            onPlay={() => setPaused(false)}
            onPause={() => setPaused(true)}
            onError={() => { if (video.current?.getAttribute("src")) setFailed(true); }}
          />
          {paused && !failed && (
            <button type="button" className="th-resume" onClick={playPause} aria-label="Play reel">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" /></svg>
            </button>
          )}
          <button type="button" className={`th-sound${muted ? " off" : ""}`} onClick={sound} aria-pressed={!muted}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" />{muted ? <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" /> : <path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" />}</svg>
            {muted ? "Tap for sound" : "Sound on"}
          </button>
          {failed && open !== null && (
            <div className="reel-fail" role="alert">
              <p>This video can&apos;t play in your browser.</p>
              <a href={`/reels/${REELS[open].file}.mp4`} target="_blank" rel="noopener">Open it in a new tab</a>
            </div>
          )}
        </div>
        <div className="th-stats" aria-live="polite">
          {open !== null && REELS[open].brand && <p className="th-brand">{REELS[open].brand}</p>}
          {open !== null && REELS[open].views && (
            <ul>
              {STATS.map((k) => REELS[open][k] ? (
                <li key={k}><svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[k]}</svg><b>{short(REELS[open][k])}</b> {k}</li>
              ) : null)}
            </ul>
          )}
        </div>
        </div>
        <button type="button" className="th-btn th-next" onClick={() => open !== null && show(open + 1, 1)} aria-label="Next reel">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </dialog>
    </section>
  );
}
