"use client";

import { useState } from "react";
import { EMAIL, INSTAGRAM_URL, PHONE } from "@/lib/data";
import { copyText } from "@/lib/copy";
import { goTo } from "@/lib/scroll";
import Split from "./Split";

function CopyButton({ text }: { text: string }) {
  const [label, setLabel] = useState("Copy");
  return <button className="btn sm" type="button" onClick={async () => { setLabel(await copyText(text)); setTimeout(() => setLabel("Copy"), 1600); }}>{label}</button>;
}

export default function Contact() {
  return (
    <section className="contact" id="contact" aria-label="Contact">
      {/* Background: the full logo, enlarged and faint, drifts from left to right across the lower contact area and footer (ScrollEngine drives data-mq tracks). */}
      <div className="logo-run" aria-hidden="true">
        <div className="mq-track" data-mq data-steady data-dir="1" data-speed="0.55">
          {[0, 1, 2, 3].map((k) => (
            <span key={k} className="lr-set"><i className="lr-logo" /><svg className="lr-star"><use href="#wedge" /></svg><i className="lr-logo" /><svg className="lr-star"><use href="#wedge" /></svg></span>
          ))}
        </div>
      </div>

      <div className="bigwedge" id="bigWedge" aria-hidden="true"><svg viewBox="0 0 128 120"><use href="#wedge" /></svg></div>
      <div className="in">
        <p className="eyebrow">Get in touch</p>
        <Split className="big" parts={["Let's work ", { em: "together." }]} />
        <p className="lead rv">Have a brand to build or a campaign to launch? Message us anywhere below and we will reply fast.</p>

        <div className="ct">
          <div className="ct-row rv">
            <span className="ct-tile ct-email" aria-hidden="true"><svg className="ct-logo" viewBox="0 0 48 48"><path fill="#4caf50" d="M45 16.2l-5 2.75-5 4.75L35 40h7c1.657 0 3-1.343 3-3V16.2z" /><path fill="#1e88e5" d="M3 16.2l3.614 1.71L13 23.7V40H6c-1.657 0-3-1.343-3-3V16.2z" /><polygon fill="#e53935" points="35,11.2 24,19.45 13,11.2 12,17 13,23.7 24,31.95 35,23.7 36,17" /><path fill="#c62828" d="M3 12.298V16.2l10 7.5V11.2L9.876 8.859C9.132 8.301 8.228 8 7.298 8h0C4.924 8 3 9.924 3 12.298z" /><path fill="#fbc02d" d="M45 12.298V16.2l-10 7.5V11.2l3.124-2.341C38.868 8.301 39.772 8 40.702 8h0C43.076 8 45 9.924 45 12.298z" /></svg></span>
            <div className="ct-main"><small>Email</small><div className="val">{EMAIL}</div></div>
            <div className="ct-act">
              <a className="btn sm" href={`mailto:${EMAIL}`}>Write to us</a>
              <CopyButton text={EMAIL} />
            </div>
          </div>
          <div className="ct-row rv">
            <span className="ct-tile ct-whatsapp" aria-hidden="true"><svg className="ct-logo" viewBox="0 0 24 24"><path fill="#fff" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg></span>
            <div className="ct-main"><small>Call or WhatsApp</small><div className="val">{PHONE}</div></div>
            <div className="ct-act">
              <a className="btn sm" href="https://wa.me/918733064171" target="_blank" rel="noopener">WhatsApp</a>
              <a className="btn sm" href="tel:+918733064171">Call</a>
              <CopyButton text={PHONE} />
            </div>
          </div>
          <div className="ct-row rv">
            <span className="ct-tile ct-instagram" aria-hidden="true"><svg className="ct-logo ct-ig" viewBox="0 0 24 24"><rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5" /><circle cx="12" cy="12" r="4.1" /><circle className="dot" cx="17.2" cy="6.8" r="1.15" /></svg></span>
            <div className="ct-main"><small>Instagram</small><div className="val">@wackostudios.in</div></div>
            <div className="ct-act"><a className="btn sm" href={INSTAGRAM_URL} target="_blank" rel="noopener">Follow us</a></div>
          </div>
        </div>

        <footer>
          <span>© 2026 Wacko Studios. Creative marketing agency, India.</span>
          <button type="button" onClick={() => goTo("#intro")}>Back to top ↑</button>
        </footer>
      </div>
    </section>
  );
}
