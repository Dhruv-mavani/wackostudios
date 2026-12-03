"use client";

import { useEffect } from "react";
import { FOCUS, LOGO_W } from "@/lib/wedge";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const eio = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

type Marquee = { track: HTMLElement; dir: number; speed: number; x: number | undefined; L: number; drag?: { id: number; sx: number; mx: number; lx: number; lt: number }; glide: number; steady: boolean };

/**
 * Drives every scroll-linked effect from a single rAF loop: the intro logo diving into its orange W and becoming the orange next page,
 * stacking work cards, velocity-reactive marquees, the progress rail and
 * reveal-on-view. It writes styles straight to elements, so the components it touches must not set those styles.
 */
export default function ScrollEngine() {
  useEffect(() => {
    const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
    const $$ = <T extends HTMLElement = HTMLElement>(s: string) => Array.from(document.querySelectorAll<T>(s));
    const root = document.documentElement;
    const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (RM) root.classList.add("rm");

    // The page's tall sections are sized in viewport-height units. On a phone, opening the keyboard shrinks those units, the sections above
    // the form shrink by thousands of pixels, and (iOS has no scroll anchoring) the page lands far below where you were. So the units are
    // measured once, and only measured again when the width changes (turning the phone), never when only the height changes.
    let lockW = 0;
    const lockUnits = () => {
      if (innerWidth === lockW) return;
      lockW = innerWidth;
      const one = (u: string) => { const d = document.createElement("div"); d.style.cssText = `position:fixed;visibility:hidden;pointer-events:none;height:100${u}`; document.body.appendChild(d); const h = d.offsetHeight; d.remove(); return h / 100; };
      root.style.setProperty("--vh", one("vh") + "px"); root.style.setProperty("--svh", one("svh") + "px");
    };
    lockUnits(); addEventListener("resize", lockUnits);
    let vw = innerWidth, vh = innerHeight, lastY = scrollY, vel = 0, raf = 0;

    const intro = $("#intro"), stage = $("#stage"), logoWrap = $("#logoWrap"), logoArea = $("#logoArea"), apex = $("#apex"), flood = $("#flood");
    const starPath = document.getElementById("starPath") as unknown as SVGElement;
    const tagline = $("#tagline"), cue = $("#cue");
    const fws = $$(".fw"), mWords = $$("#manifesto .mw"), manifesto = $(".manifesto");
    const railFill = $("#railFill"), railWedge = $("#railWedge"), bigWedge = $("#bigWedge");
    const wks = $$(".wk");
    const mqs: Marquee[] = $$("[data-mq]").map((track) => ({ track, dir: +(track.dataset.dir ?? -1) || -1, speed: +(track.dataset.speed ?? 0.6) || 0.6, x: undefined, L: 1, glide: 0, steady: track.hasAttribute("data-steady") }));

    const measure = () => {
      vw = innerWidth; vh = innerHeight;
      mqs.forEach((m) => {
        // The track holds four identical copies, so one loop is a quarter of its width. Use the exact (fractional) used width, not the
        // rounded scrollWidth, so the wrap lands on precisely the same pixel and the loop has no seam. (Unaffected by a rotated parent.)
        m.L = (parseFloat(getComputedStyle(m.track).width) || m.track.scrollWidth) / 4;
        if (m.x === undefined) m.x = m.dir < 0 ? 0 : -m.L; });
    };

    /* Drag-to-scroll for the client logo rows (mouse, touch and pen). The row keeps drifting on its own; a drag
       takes over while held, and a quick flick carries on for a moment before the drift resumes. */
    const wrap = (m: Marquee) => { let x = m.x ?? 0; while (x <= -m.L) x += m.L; while (x > 0) x -= m.L; m.x = x; };
    const dragOff: (() => void)[] = [];
    mqs.filter((m) => m.track.hasAttribute("data-drag")).forEach((m) => {
      const el = m.track.parentElement!;
      const down = (e: PointerEvent) => {
        if (RM || (e.pointerType === "mouse" && e.button !== 0)) return;
        m.drag = { id: e.pointerId, sx: e.clientX, mx: m.x ?? 0, lx: e.clientX, lt: performance.now() };
        m.glide = 0;
        el.setPointerCapture(e.pointerId);
        el.classList.add("grabbing");
      };
      const move = (e: PointerEvent) => {
        const d = m.drag;
        if (!d || e.pointerId !== d.id) return;
        const now = performance.now();
        m.x = d.mx + (e.clientX - d.sx);
        wrap(m);
        m.glide = (e.clientX - d.lx) / Math.max(1, now - d.lt) * 16; // px per frame
        d.lx = e.clientX; d.lt = now;
      };
      const up = (e: PointerEvent) => {
        if (!m.drag || e.pointerId !== m.drag.id) return;
        if (performance.now() - m.drag.lt > 90) m.glide = 0; // held still before letting go: no flick
        m.drag = undefined;
        el.classList.remove("grabbing");
      };
      el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
      dragOff.push(() => { el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); });
    });

    const io = new IntersectionObserver(
      (es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in-view"); io.unobserve(e.target); } }),
      { threshold: 0.18, rootMargin: "0px 0px -6% 0px" },
    );
    $$(".rv,[data-split],.wk").forEach((el) => io.observe(el));

    const frame = () => {
      const sy = scrollY;
      vel += (sy - lastY - vel) * 0.18; lastY = sy;
      const doc = root.scrollHeight - vh;
      const pg = doc > 0 ? clamp(sy / doc) : 0;
      railFill.style.transform = `scaleY(${pg})`;
      railWedge.style.top = pg * 100 + "%";
      // Still on the opening screen: phones keep Waz's speech bubble away so it doesn't cover the logo text.
      document.documentElement.classList.toggle("at-hero", !!intro && sy < vh * 0.35);

      if (!RM) {
        /* intro */
        const ir = intro.getBoundingClientRect();
        if (ir.bottom > -50 && ir.top < vh) {
          const p = clamp(-ir.top / (ir.height - stage.offsetHeight));
          // The tagline and cue fade in with a CSS animation that holds its end state, so release it once scrolling starts.
          const anim = p > 0.005 ? "none" : "";
          const fade = String(1 - clamp(p / 0.08));
          tagline.style.opacity = fade; cue.style.opacity = fade;
          tagline.style.animation = cue.style.animation = anim;

          /* The camera dives into the middle of the orange W. The whole logo (mark, asterisk and wordmark) scales up about that
             point while the point glides to the middle of the screen, until the W's solid orange fills the view. The zoom is
             exponential, so it feels like one steady push in. The apex marks where that point sits before any zoom. */
          const zt = eio(clamp((p - 0.05) / 0.45));
          const ap = apex.getBoundingClientRect();
          const u = logoWrap.offsetWidth / LOGO_W;                               // screen px per logo unit
          const sEnd = (Math.hypot(vw, vh) / 2 / (FOCUS.r * u)) * 1.04;          // scale at which the orange circle covers the screen
          const sc = Math.exp(Math.log(sEnd) * zt);
          logoWrap.style.transform = zt > 0 ? `translate(${(vw / 2 - ap.left) * zt}px,${(vh / 2 - ap.top) * zt}px) scale(${sc})` : "";
          // Only the front face of the W is needed once it is moving (the depth layers would all be rendered at full zoom).
          stage.classList.toggle("zooming", zt > 0.01);
          // The blue asterisk spins with the scroll (two and a half turns by the time the zoom is half done).
          starPath.style.transform = p > 0.003 ? `rotate(${(clamp(p / 0.5) * 900).toFixed(1)}deg)` : "";
          // The cursor tilt and depth shift (CSS) only apply while the logo sits still; they fade out as soon as it starts to move.
          stage.style.setProperty("--tf", (1 - clamp(p / 0.1)).toFixed(3));

          // The flood is the same orange as the W, so it fades in unseen once the W fills the screen; the logo is then dropped.
          const ft = eio(clamp((p - 0.4) / 0.12));
          flood.style.opacity = String(ft);
          flood.style.clipPath = ft > 0 ? "none" : "circle(0px at 50% 50%)";
          logoArea.style.visibility = ft >= 1 ? "hidden" : "";
          // The text block fades in over the orange, so it doesn't pop into view.
          manifesto.style.opacity = eio(clamp((p - 0.5) / 0.16)).toFixed(3);
          const q = clamp((p - 0.62) / 0.3), n = mWords.length;
          mWords.forEach((w, i) => { w.style.opacity = (0.16 + 0.84 * clamp(q * (n + 3) - i)).toFixed(3); });
          fws.forEach((f) => { f.style.transform = `translate3d(0,${-p * (+(f.dataset.sp ?? 80) || 80) * 3}px,0)`; });
        }

        /* Services: driven by its own component (ServiceGlass) */

        /* work stack */
        wks.forEach((c, i) => {
          const nx = wks[i + 1];
          if (!nx) { c.style.transform = ""; return; }
          const a = c.getBoundingClientRect().top, b = nx.getBoundingClientRect().top;
          const t = clamp(1 - (b - a - 16) / (c.offsetHeight * 0.95));
          c.style.setProperty("--t", t.toFixed(3));
          c.style.transform = `scale(${1 - 0.05 * t})`;
        });

        /* marquees */
        mqs.forEach((m) => {
          if (m.drag) { m.track.style.transform = `translate3d(${m.x}px,0,0)`; return; } // held: follow the pointer only
          const step = m.steady ? m.speed : m.speed + Math.min(Math.abs(vel), 70) * 0.14; // steady tracks ignore scroll speed: one calm, constant drift
          m.x = (m.x ?? 0) + m.dir * step + m.glide;
          m.glide *= 0.94;
          if (Math.abs(m.glide) < 0.05) m.glide = 0;
          wrap(m);
          m.track.style.transform = `translate3d(${m.x}px,0,0)`;
        });

        /* closing wedge */
        const cr = bigWedge.parentElement!.getBoundingClientRect();
        if (cr.bottom > 0 && cr.top < vh) {
          const cp = clamp(-cr.top / cr.height);
          bigWedge.style.transform = `translate3d(0,${cp * 160}px,0) rotate(${-14 + cp * 70}deg)`;
        }
      }
      raf = requestAnimationFrame(frame);
    };

    addEventListener("resize", measure);
    addEventListener("load", measure);
    document.fonts?.ready.then(measure);
    // Re-measure when the page's size changes (a font arriving late), not only on window resize.
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    measure();
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf); io.disconnect(); ro.disconnect();
      removeEventListener("resize", measure); removeEventListener("resize", lockUnits); removeEventListener("load", measure);
      dragOff.forEach((f) => f());
      root.classList.remove("rm");
    };
  }, []);

  return null;
}
