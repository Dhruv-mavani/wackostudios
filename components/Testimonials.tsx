"use client";

import { useEffect, useRef } from "react";
import { TESTIMONIALS, type Testimonial } from "@/lib/testimonials";
import Split from "./Split";

// Placeholder cards, clearly tagged "Sample", shown until real testimonials are added to lib/testimonials.ts.
// They contain no invented names, quotes or ratings, and they disappear as soon as one real testimonial exists.
const SAMPLE: (Testimonial & { sample: true })[] = [1, 2, 3].map((n) => ({
  sample: true,
  quote: "A real client's words go here: two or three honest sentences about what changed for their brand.",
  name: `Client name ${n}`,
  role: "Role",
  brand: "Their brand",
  rating: 5,
}));

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");

function Stars({ rating }: { rating: number }) {
  return (
    <span className="stars" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} viewBox="0 0 24 24" aria-hidden="true" className={i <= rating ? "on" : ""}>
          <path d="M12 2l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 18l-6.4 3.6L7 14.5 1.7 9.5l7.2-.9L12 2z" />
        </svg>
      ))}
    </span>
  );
}

const MIN_CARDS = 9; // the strip needs a few cards on screen at once; a short list is repeated (the repeats are hidden from screen readers)

/**
 * "Kind words": a 3D filmstrip. The card nearest the middle is raised and sharp, the rest fan out behind it. Move the
 * pointer, swipe, use the arrows or the arrow keys to browse. Only runs while on screen; reduced motion jumps instead of easing.
 */
export default function Testimonials() {
  const real: (Testimonial & { sample?: boolean })[] = TESTIMONIALS.length > 0 ? TESTIMONIALS : SAMPLE;
  const reps = Math.max(1, Math.ceil(MIN_CARDS / real.length));
  const items = Array.from({ length: real.length * reps }, (_, i) => ({ t: real[i % real.length], dup: i >= real.length }));
  const count = items.length;

  const stage = useRef<HTMLDivElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  const go = useRef<(dir: number) => void>(() => {});
  const focus = useRef<(i: number) => void>(() => {});

  useEffect(() => {
    const st = stage.current, dk = deck.current;
    if (!st || !dk) return;
    const cards = Array.from(dk.children) as HTMLElement[];
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const S = { phase: 0, target: 0, base: 0, px: 0, py: 0, hover: false, drag: false, lastInput: performance.now() };
    let raf = 0, visible = false, prev = performance.now(), dragX = 0, dragBase = 0, w = innerWidth;

    const wrap = (i: number, p: number) => {
      let d = i - p;
      while (d > count / 2) d -= count;
      while (d < -count / 2) d += count;
      return d;
    };
    const nearest = () => ((Math.round(S.phase) % count) + count) % count;
    const poke = () => { S.lastInput = performance.now(); };
    const step = (dir: number) => { S.base = Math.round(S.base) + dir; S.target = S.base; S.hover = false; poke(); kick(); };
    go.current = step;
    focus.current = (i) => {
      let d = (i % count) - nearest();
      if (d > count / 2) d -= count;
      if (d < -count / 2) d += count;
      S.base = Math.round(S.phase) + d; S.target = S.base; S.hover = false; poke(); kick();
    };

    const draw = (time: number) => {
      raf = 0;
      const dt = Math.min(32, time - prev);
      prev = time;
      const ease = calm ? 1 : 1 - Math.pow(0.001, dt / 1000);
      if (!calm && !S.hover && !S.drag && time - S.lastInput > 3600) S.target = S.base + Math.sin((time - S.lastInput - 3600) * 0.00042) * 2.45;
      S.phase += (S.target - S.phase) * ease;
      const hs = Math.min(168, Math.max(100, w * 0.116)), cur = nearest();
      cards.forEach((c, i) => {
        const d = wrap(i, S.phase), a = Math.abs(d), f = Math.exp(-a * a * 1.28), side = Math.max(0, 1 - a / 5), dir = Math.sign(d);
        const x = d * hs, y = a * 8 + S.py * f * 10, z = f * 145 - a * 148, sc = 0.54 + side * 0.15 + f * 0.54;
        const rx = -S.py * f * 3.5, ry = -dir * (a > 0.2 ? 14 + Math.min(a, 3) * 5 : 0) + S.px * f * 3, rz = d * 0.7;
        c.style.setProperty("--focus", f.toFixed(3));
        c.style.zIndex = String(Math.round(1000 - a * 100));
        c.style.opacity = String(Math.max(0.13, side * 0.76 + f * 0.24));
        c.style.filter = a > 1.5 ? `blur(${((a - 1.5) * 0.38).toFixed(2)}px)` : "none";
        c.style.transform = `translate(-50%,-50%) translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,${z.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
        c.dataset.on = i === cur ? "1" : "0";
      });
      // keep animating while moving or swaying; otherwise sleep until the next input
      const settled = Math.abs(S.target - S.phase) < 0.0006;
      if (visible && (!settled || (!calm && !S.hover && !S.drag))) raf = requestAnimationFrame(draw);
    };
    const kick = () => { if (visible && !raf) { prev = performance.now(); raf = requestAnimationFrame(draw); } };

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }, { rootMargin: "80px" });
    io.observe(st);
    const ro = new ResizeObserver(() => { w = innerWidth; kick(); });
    ro.observe(st);

    const move = (e: PointerEvent) => {
      const r = st.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
      if (e.pointerType === "mouse") {
        S.px = nx; S.py = ny; S.hover = true; S.target = S.base + nx * 3.1; poke();
        st.style.setProperty("--px", `${(nx + 1) * 50}%`);
      } else if (S.drag) {
        const hs = Math.min(168, Math.max(100, w * 0.116));
        S.target = dragBase - (e.clientX - dragX) / hs; S.base = S.target; poke();
      }
      kick();
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      S.drag = true; dragX = e.clientX; dragBase = S.phase; S.hover = false;
    };
    const up = () => {
      if (!S.drag) return;
      S.drag = false; S.base = Math.round(S.target); S.target = S.base; poke(); kick();
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      S.hover = false; S.px = 0; S.py = 0; S.target = S.base; st.style.setProperty("--px", "50%"); poke(); kick();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
    };
    st.addEventListener("pointermove", move);
    st.addEventListener("pointerdown", down);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    st.addEventListener("pointerleave", leave);
    st.addEventListener("keydown", key);
    S.phase = S.target = S.base = Math.floor(count / 2);
    draw(performance.now());
    return () => {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      st.removeEventListener("pointermove", move); st.removeEventListener("pointerdown", down);
      removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      st.removeEventListener("pointerleave", leave); st.removeEventListener("keydown", key);
    };
  }, [count]);

  return (
    <section className="proof" id="testimonials" aria-label="What clients say">
      <div className="in">
        <p className="eyebrow">What clients say</p>
        <Split parts={["Kind words, ", { em: "earned." }]} />
      </div>
      <div className="rstrip" ref={stage} role="region" aria-roledescription="carousel" aria-label="Client reviews. Use the left and right arrow keys to browse.">
        <div className="rstrip-deck" ref={deck}>
          {items.map(({ t, dup }, i) => (
            <figure
              className="rstrip-card"
              key={i}
              tabIndex={dup ? -1 : 0}
              aria-hidden={dup || undefined}
              onClick={() => focus.current(i)}
              onFocus={() => focus.current(i)}
            >
              {t.sample && <span className="proof-tag">Sample</span>}
              <div className="rstrip-body">
                <Stars rating={t.rating ?? 5} />
                <blockquote>{t.quote}</blockquote>
              </div>
              <figcaption className="rstrip-foot">
                <span className="rstrip-av" aria-hidden="true">{initials(t.name)}</span>
                <span className="rstrip-meta">
                  <b>{t.name}</b>
                  <small>{[t.role, t.brand].filter(Boolean).join(", ")}</small>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
        <button type="button" className="rstrip-btn rstrip-prev" onClick={() => go.current(-1)} aria-label="Previous review">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <button type="button" className="rstrip-btn rstrip-next" onClick={() => go.current(1)} aria-label="Next review">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>
    </section>
  );
}
