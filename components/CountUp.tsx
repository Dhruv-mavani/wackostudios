"use client";

import { useEffect, useRef } from "react";

/**
 * A number that counts up from 0 the first time it scrolls into view. The finished text is already in the HTML, so
 * it reads correctly without JavaScript, for screen readers (the counting is hidden from them) and with reduced motion.
 */
export default function CountUp({ to, suffix = "", ms = 1800 }: { to: number; suffix?: string; ms?: number }) {
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = el.current;
    if (!node || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const set = (v: number) => { node.textContent = `${Math.round(v)}${suffix}`; };
    set(0);
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / ms);
        set(to * (1 - Math.pow(1 - p, 4))); // fast start, slow landing
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.6 });
    io.observe(node);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to, suffix, ms]);
  return <span ref={el} aria-label={`${to}${suffix}`}>{to}{suffix}</span>;
}
