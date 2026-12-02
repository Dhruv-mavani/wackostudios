"use client";

import { useEffect, useRef, useState } from "react";
import { REELS, STATS_AS_OF } from "@/lib/reels";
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
const floorShort = (n: number) => { const unit = n >= 1e6 ? 1e6 : n >= 1e3 ? 1e3 : 1; return `${short(Math.floor(n / unit) * unit)}+`; };
const TOTALS = STATS.map((k) => ({ k, v: floorShort(COUNTED.reduce((sum, r) => sum + (r[k] ?? 0), 0)) }));

/**
 * "Thumbs stopped": a 3D filmstrip of reel covers. Move across it (or swipe, or use the arrows) to browse; click the card in
 * the middle, or tap any card, to open that reel full screen with sound.
 */
export default function Reels() {
  const stage = useRef<HTMLDivElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const wantSound = useRef(true); // remembers a visitor who switched the sound off
  const go = useRef<(dir: number) => void>(() => {});
  const pick = useRef<(i: number) => boolean>(() => false); // brings card i to the middle; true if it already was there
  const [open, setOpen] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);

  /** Starts a reel in the player. Called straight from the click or tap, which is what lets phones play it with sound. */
  const show = (i: number) => {
    const d = dialog.current, v = video.current;
    if (!d || !v) return;
    const n = (i + REELS.length) % REELS.length;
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

  // The strip: cards fan out in 3D around the middle one. Only animates while on screen.
  useEffect(() => {
    const st = stage.current, dk = deck.current;
    if (!st || !dk) return;
    const cards = Array.from(dk.children) as HTMLElement[];
    const n = cards.length;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const S = { phase: 0, target: 0, base: 0, px: 0, py: 0, hover: false, drag: false, moved: 0, last: performance.now() };
    let raf = 0, visible = false, prev = performance.now(), dragX = 0, dragBase = 0, w = innerWidth;
    const hs = () => Math.min(150, Math.max(80, w * 0.1));
    const wrap = (i: number, p: number) => { let d = i - p; while (d > n / 2) d -= n; while (d < -n / 2) d += n; return d; };
    const nearest = () => ((Math.round(S.phase) % n) + n) % n;
    const poke = () => { S.last = performance.now(); };
    const kick = () => { if (visible && !raf) { prev = performance.now(); raf = requestAnimationFrame(draw); } };
    function draw(time: number) {
      raf = 0;
      const dt = Math.min(32, time - prev); prev = time;
      const ease = calm ? 1 : 1 - Math.pow(0.001, dt / 1000);
      S.phase += (S.target - S.phase) * ease;
      const step = hs();
      cards.forEach((c, i) => {
        const d = wrap(i, S.phase), a = Math.abs(d);
        if (a > 6) { if (c.dataset.far !== "1") c.dataset.far = "1"; return; }
        c.dataset.far = "0";
        const f = Math.exp(-a * a * 1.28), side = Math.max(0, 1 - a / 6), dir = Math.sign(d);
        const x = d * step, y = a * 6 + S.py * f * 10, z = f * 160 - a * 150, sc = 0.52 + side * 0.16 + f * 0.5;
        const ry = -dir * (a > 0.2 ? 14 + Math.min(a, 3) * 5 : 0) + S.px * f * 3, rx = -S.py * f * 3;
        c.style.setProperty("--focus", f.toFixed(3));
        c.style.zIndex = String(Math.round(1000 - a * 100));
        c.style.opacity = String(Math.max(0.12, side * 0.8 + f * 0.2));
        c.style.transform = `translate(-50%,-50%) translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,${z.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
      });
      if (visible && Math.abs(S.target - S.phase) > 0.0006) raf = requestAnimationFrame(draw);
    }
    const to = (t: number) => { S.base = t; S.target = t; S.hover = false; poke(); kick(); };
    go.current = (dir) => to(Math.round(S.base) + dir);
    pick.current = (i) => {
      let d = i - nearest();
      if (d > n / 2) d -= n; if (d < -n / 2) d += n;
      if (d === 0 && Math.abs(S.target - S.phase) < 0.3) return true;
      to(Math.round(S.phase) + d);
      return false;
    };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }, { rootMargin: "80px" });
    io.observe(st);
    const ro = new ResizeObserver(() => { w = innerWidth; kick(); });
    ro.observe(st);
    const move = (e: PointerEvent) => {
      const r = st.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
      if (e.pointerType === "mouse") {
        S.px = nx; S.py = ny; S.hover = true; S.target = S.base + nx * 3.4; poke();
        st.style.setProperty("--px", `${(nx + 1) * 50}%`);
      } else if (S.drag) {
        S.moved = Math.max(S.moved, Math.abs(e.clientX - dragX));
        S.target = dragBase - (e.clientX - dragX) / hs(); S.base = S.target; poke();
      }
      kick();
    };
    const down = (e: PointerEvent) => { if (e.pointerType === "mouse") return; S.drag = true; S.moved = 0; dragX = e.clientX; dragBase = S.phase; };
    const up = () => { if (!S.drag) return; S.drag = false; S.base = Math.round(S.target); S.target = S.base; kick(); };
    const leave = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; S.hover = false; S.px = 0; S.py = 0; S.target = S.base; st.style.setProperty("--px", "50%"); kick(); };
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") { e.preventDefault(); go.current(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go.current(-1); }
    };
    st.addEventListener("pointermove", move); st.addEventListener("pointerdown", down);
    addEventListener("pointerup", up); addEventListener("pointercancel", up);
    st.addEventListener("pointerleave", leave); st.addEventListener("keydown", key);
    S.phase = S.target = S.base = 0;
    draw(performance.now());
    return () => {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      st.removeEventListener("pointermove", move); st.removeEventListener("pointerdown", down);
      removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      st.removeEventListener("pointerleave", leave); st.removeEventListener("keydown", key);
      document.documentElement.style.overflow = "";
    };
  }, []);


  return (
    <section className="reels" id="reels" aria-label="Our reels">
      <div className="in">
        <p className="eyebrow">Reels we made</p>
        <Split parts={["Thumbs ", { em: "stopped." }]} />
        <dl className="reel-totals rv">
          {TOTALS.map((t) => <div key={t.k}><dt>{t.k}</dt><dd>{t.v}</dd></div>)}
        </dl>
        <p className="reel-asof rv">Public Instagram figures for {COUNTED.length} of these reels, {STATS_AS_OF}.</p>
      </div>

      <div className="rl-stage" ref={stage} role="region" aria-roledescription="carousel" aria-label="Reels. Use the left and right arrow keys to browse, Enter to play.">
        <div className="rl-deck" ref={deck}>
          {REELS.map((r, i) => (
            <button
              type="button"
              className="rl-card"
              key={r.file}
              style={{ backgroundImage: `url(${poster(i)})` }}
              onClick={() => { if (pick.current(i)) show(i); }}
              onFocus={() => pick.current(i)}
              aria-label={`Play reel ${i + 1} of ${REELS.length}${r.brand ? `, ${r.brand}` : ""}${r.views ? `, ${short(r.views)} views` : ""}`}
            >
              <span className="rl-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" /></svg></span>
              {(r.brand || r.views) && (
                <span className="rl-meta">
                  {r.brand && <b>{r.brand}</b>}
                  {r.views && <span>{short(r.views)} views</span>}
                </span>
              )}
            </button>
          ))}
        </div>
        <button type="button" className="rl-btn rl-prev" onClick={() => go.current(-1)} aria-label="Previous reel">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <button type="button" className="rl-btn rl-next" onClick={() => go.current(1)} aria-label="Next reel">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>
      <p className="orb-hint" aria-hidden="true">
        <span className="on-mouse">Move across to browse · click the middle reel to play it</span>
        <span className="on-touch">Swipe to browse · tap a reel to play it</span>
      </p>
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
          if (e.key === "ArrowRight") show(open + 1);
          if (e.key === "ArrowLeft") show(open - 1);
        }}
        style={open === null ? undefined : ({ "--poster": `url(${poster(open)})` } as React.CSSProperties)}
      >
        <button type="button" className="th-btn th-close" onClick={close} aria-label="Close reel" autoFocus>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <button type="button" className="th-btn th-prev" onClick={() => open !== null && show(open - 1)} aria-label="Previous reel">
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
        <button type="button" className="th-btn th-next" onClick={() => open !== null && show(open + 1)} aria-label="Next reel">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </dialog>
    </section>
  );
}
