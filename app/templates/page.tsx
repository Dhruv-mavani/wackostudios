import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/Chrome";
import LiveSite from "@/components/LiveSite";
import { TIERS } from "@/lib/templates";
import { WA } from "@/lib/data";

export const metadata: Metadata = {
  title: "Website templates and packages",
  description: "Ready-made website designs and clear packages from Wacko Studios: Starter at ₹5,000, Growth at ₹15,000 and Custom from ₹25,000. See what you get at each level.",
  alternates: { canonical: "/templates" },
  openGraph: { url: "/templates", title: "Website templates and packages | Wacko Studios", description: "See sample websites and exactly what each package includes." },
};

export default function Page() {
  return (
    <main className="tpl">
      <Nav page="templates" />

      <section className="in tpl-hero">
        <p className="eyebrow">Website packages</p>
        <h1><span>Pick a level.</span> <em>See what you get.</em></h1>
        <p className="lead">Three clear packages, each with a real website we built and a full list of what is included, so you know what to expect before we talk.</p>
      </section>

      {TIERS.map((t, n) => (
        <section className="tpl-tier in" id={t.id} key={t.id} aria-labelledby={`${t.id}-h`}>
          <div className="tpl-head">
            <div className="tpl-info">
              <p className="eyebrow">Level {n + 1}</p>
              <h2 id={`${t.id}-h`}>{t.name}</h2>
              <p className="tpl-price"><b>{t.price}</b>{t.from ? <span> and above</span> : null}</p>
              <p className="tpl-who">{t.forWho}</p>
            </div>
            <div className="tpl-incl">
              <ul className="tpl-feats">{t.features.map((f) => <li key={f}>{f}</li>)}</ul>
              {t.extras.map((x) => <p className="tpl-note" key={x}>{x}</p>)}
            </div>
            <a className="btn tpl-cta" href={`https://wa.me/${WA}?text=${encodeURIComponent(`Hi Wacko Studios, I am interested in the ${t.name} website package.`)}`} target="_blank" rel="noopener">Get the {t.name} website</a>
          </div>
          <div className="tpl-demos">
            {t.sites.map((x) => (
              <article className="tpl-card" key={x.name}>
                <p className="tpl-hint">
                  <span className="tpl-live"><i aria-hidden="true" />Live sample</span>
                  <span>This is how your <b>{t.name}</b> website can look. It is a real, working site, so click it and scroll through.</span>
                </p>
                <LiveSite site={x} wide />
              </article>
            ))}
          </div>
        </section>
      ))}

      <section className="in tpl-end">
        <h2>Not sure which level fits?</h2>
        <p className="lead">Tell us what your business does. We will point you to the right one, no pressure.</p>
        <div className="ty-act">
          <Link className="btn" href="/#book">Book a 30 minute call</Link>
          <a className="btn ghost" href={`https://wa.me/${WA}`} target="_blank" rel="noopener">Message us on WhatsApp</a>
        </div>
      </section>
    </main>
  );
}
