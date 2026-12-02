"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { REELS, STATS_AS_OF } from "@/lib/reels";
import type { ReelOrb } from "@/lib/reelOrb";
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

const CALM = "(prefers-reduced-motion: reduce)";
const watchCalm = (changed: () => void) => {
  const m = matchMedia(CALM);
  m.addEventListener("change", changed);
  return () => m.removeEventListener("change", changed);
};

/**
 * "Thumbs stopped": an orb of reel covers (lib/reelOrb.ts). Resting the pointer on a card, or tapping it, opens that reel
 * full screen. With reduced motion, or no WebGL, the reels are a plain grid of covers that open the same player.
 */
export default function Reels() {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const orb = useRef<ReelOrb | null>(null);
  const wantSound = useRef(true); // remembers a visitor who switched the sound off
  const calm = useSyncExternalStore(watchCalm, () => matchMedia(CALM).matches, () => false);
  const [noOrb, setNoOrb] = useState(false); // no WebGL
  const flat = calm || noOrb;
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
      orb.current?.hold(true);
      document.documentElement.style.overflow = "hidden";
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
  const showRef = useRef(show);
  useEffect(() => { showRef.current = show; });

  const closed = () => {
    const v = video.current;
    if (v) { v.pause(); v.removeAttribute("src"); v.load(); }
    document.documentElement.style.overflow = "";
    orb.current?.hold(false);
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

  // The orb: three.js is only downloaded when the section is close, and only draws while it is near the screen.
  useEffect(() => {
    const cv = canvas.current, sec = section.current;
    if (!cv || !sec || calm) return;
    let seen = false, loading = false, alive = true;
    const load = async () => {
      loading = true;
      try {
        const { createReelOrb } = await import("@/lib/reelOrb");
        const made = await createReelOrb(cv, {
          posters: REELS.map((_, i) => poster(i)),
          onOpen: (i) => showRef.current(i),
          onDwell: (p, x, y) => {
            const el = ring.current;
            if (!el) return;
            el.style.opacity = p > 0.12 ? "1" : "0";
            if (p > 0) { el.style.transform = `translate(${x}px,${y}px)`; el.style.setProperty("--p", `${p * 360}deg`); }
          },
        });
        if (!alive) { made.dispose(); return; }
        orb.current = made;
        sec.classList.add("orb-live");
        if (seen) made.start();
      } catch {
        if (alive) setNoOrb(true); // no WebGL: plain covers
      }
    };
    // Load a little before the section arrives; draw only while the orb is actually on screen.
    const soon = new IntersectionObserver(([e]) => { if (e.isIntersecting && !loading) void load(); }, { rootMargin: "60% 0px" });
    const onScreen = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (seen) orb.current?.start(); else orb.current?.stop();
    });
    soon.observe(cv); onScreen.observe(cv);
    return () => {
      alive = false; soon.disconnect(); onScreen.disconnect();
      sec.classList.remove("orb-live");
      orb.current?.dispose(); orb.current = null;
      document.documentElement.style.overflow = "";
    };
  }, [calm]);

  return (
    <section className={`reels${flat ? " orb-flat" : ""}`} id="reels" aria-label="Our reels" ref={section}>
      <div className="in">
        <p className="eyebrow">Reels we made</p>
        <Split parts={["Thumbs ", { em: "stopped." }]} />
        <dl className="reel-totals rv">
          {TOTALS.map((t) => <div key={t.k}><dt>{t.k}</dt><dd>{t.v}</dd></div>)}
        </dl>
        <p className="reel-asof rv">Public Instagram figures for {COUNTED.length} of these reels, {STATS_AS_OF}.</p>
      </div>

      <div
        className="orb-stage"
        ref={stage}
        onPointerMove={(e) => {
          const s = stage.current;
          if (!s || e.pointerType !== "mouse") return;
          const b = s.getBoundingClientRect();
          s.style.setProperty("--mx", `${e.clientX - b.left}px`); s.style.setProperty("--my", `${e.clientY - b.top}px`); s.style.setProperty("--lit", "1");
        }}
        onPointerLeave={() => stage.current?.style.setProperty("--lit", "0")}
      >
        <canvas ref={canvas} className="orb-canvas" aria-hidden="true" />
        <div ref={ring} className="orb-ring" aria-hidden="true"><span /></div>
      </div>
      <p className="orb-hint" aria-hidden="true">
        <span className="on-mouse">Drag any way to spin · rest on a reel to play it</span>
        <span className="on-touch">Swipe sideways, then spin any way · tap to play</span>
      </p>

      {/* Every reel as a button: the grid when there is no orb, and the way in for keyboards and screen readers. */}
      <ul className="orb-list in">
        {REELS.map((r, i) => (
          <li key={r.file}>
            <button type="button" onClick={() => show(i)} aria-label={`Play reel ${i + 1} of ${REELS.length}${r.brand ? `, ${r.brand}` : ""}${r.views ? `, ${short(r.views)} views` : ""}`} style={flat ? { backgroundImage: `url(${poster(i)})` } : undefined}>
              <span>Reel {i + 1}</span>
            </button>
          </li>
        ))}
      </ul>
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
