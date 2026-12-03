import Link from "next/link";
import LiveSite from "./LiveSite";
import { TIERS } from "@/lib/templates";

/**
 * The strip under Services that points to /templates: the three sample websites side by side in small windows.
 * Clicking any of them opens that level on the /templates page.
 */
export default function TemplatesTeaser() {
  return (
    <section className="tt" id="templates" aria-label="Website templates">
      <div className="in">
        <div className="tt-head">
          <div>
            <p className="eyebrow">Need a website?</p>
            <h2>See our website templates.</h2>
            <p className="lead">Three levels, clear prices and real websites we have built, so you can see what you get before you spend a rupee.</p>
          </div>
          <Link className="btn navy" href="/templates">See all website templates</Link>
        </div>

        <ul className="tt-cards">
          {TIERS.map((t, n) => (
            <li className="tt-card" key={t.id}>
              <div className="tt-meta">
                <span className="tt-lv">Level {n + 1}</span>
                <b className="tt-nm">{t.name}</b>
                <span className="tt-pr">{t.from ? "from " : ""}{t.price}</span>
              </div>
              <LiveSite site={t.sites[0]} preview />
              <p className="tt-tag">{t.tag}</p>
              <Link className="tt-go" href={`/templates#${t.id}`} aria-label={`See the ${t.name} website on the templates page`}>
                <span>See the {t.name} website →</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
