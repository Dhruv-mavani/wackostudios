"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Site } from "@/lib/templates";

const noop = () => () => {};
const isTouch = () => matchMedia("(hover: none)").matches;

/**
 * A real website shown live inside a small browser window. The site is loaded at desktop size (phone size when the
 * window is narrow) and scaled down to fit. It only loads once it scrolls into view. On a computer, click it to try
 * it out right here with no extra click (the pointer is live as soon as it is over the window). On a phone, where a full-width
 * window would trap swipes meant for our page, a tap opens the site in a new tab instead.
 * `preview` makes it a small, non-interactive thumbnail (always the desktop layout) for a card that links elsewhere.
 */
export default function LiveSite({ site, load = true, wide = false, preview = false }: { site: Site; load?: boolean; wide?: boolean; preview?: boolean }) {
  const view = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [seen, setSeen] = useState(false);
  const [ready, setReady] = useState(false);
  const touch = useSyncExternalStore(noop, isTouch, () => false);
  const host = new URL(site.url).host;

  useEffect(() => {
    const el = view.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { rootMargin: "300px" });
    ro.observe(el); io.observe(el);
    return () => { ro.disconnect(); io.disconnect(); };
  }, []);

  const phone = !preview && w > 0 && w < 560; // on a narrow window the site loads at phone size, in a taller (4:5) window
  const vw = phone ? 480 : 1280;
  const vh = phone ? vw * 1.25 : (vw * (wide ? 9 : 10)) / 16; // computers: 16:10, or 16:9 when wide (the /templates page)
  // phones never load the live sites: three heavy sites (one with a 3D scene) inside the page can use up the browser's memory, and
  // Chrome then reloads the whole page while you scroll. They get a picture of the site instead (public/templates), and the button opens the real one.
  const slug = host.split(".")[0];
  const mount = load && seen && w > 0 && !touch;

  return (
    <div className={`ls${preview ? " ls-thumb" : ""}`} aria-hidden={preview || undefined}>
      <div className="ls-bar">
        <i /><i /><i />
        <b>{host}</b>
        {!preview && <a href={site.url} target="_blank" rel="noopener" aria-label={`Open the ${site.name} website in a new tab`}>Open ↗</a>}
      </div>
      <div className="ls-view" ref={view} style={{ aspectRatio: phone ? "4 / 5" : `16 / ${wide ? 9 : 10}` }}>
        {mount && (
          <iframe
            className={ready ? "on" : ""}
            src={site.url}
            title={`${site.name} website, live preview`}
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
            tabIndex={preview ? -1 : 0}
            onLoad={() => setReady(true)}
            style={{ width: vw, height: vh, transform: `scale(${w / vw})`, pointerEvents: preview ? "none" : "auto" }}
          />
        )}
        {touch && seen && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="ls-shot" src={`/templates/${slug}${phone ? "-m" : ""}.webp`} alt="" loading="lazy" decoding="async" />
        )}
        {!ready && !touch && <span className="ls-skel" aria-hidden="true">{site.name}</span>}
        {touch && !preview && (
          <a className="ls-cover" href={site.url} target="_blank" rel="noopener" aria-label={`Open the ${site.name} website in a new tab`}><span>Open site ↗</span></a>
        )}
      </div>
    </div>
  );
}
