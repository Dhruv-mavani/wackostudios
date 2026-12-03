"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { EMAIL, SERVICES, TIMES, WA } from "@/lib/data";
import { copyText } from "@/lib/copy";
import { EMAIL_ERROR, isValidEmail, normalizeEmail } from "@/lib/validate";
import { bookingError, dayState, istNow, slotState } from "@/lib/booking";
import DatePicker from "./DatePicker";
import Split from "./Split";

const DN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// A minute-by-minute clock so today's slots close as they pass. 0 on the server and before hydration.
const subscribe = (cb: () => void) => { const t = setInterval(cb, 20_000); return () => clearInterval(t); };
const minute = () => Math.floor(Date.now() / 60_000);
// Declarative WebMCP attributes (not yet in React's types) that let browser agents discover the form as a tool.
const WEBMCP_FORM = { toolname: "request_meeting_slot", tooldescription: "Request a free 30 minute intro call with Wacko Studios. Choose a day and time, add name and email, then submit to send the request to the team." };
// Web3Forms access keys are public by design (they only route submissions to your inbox). Set it in .env.local and in Vercel.
const WEB3FORMS_KEY = process.env.NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY;

export default function Book() {
  const tick = useSyncExternalStore(subscribe, minute, () => 0);
  const now = tick ? istNow(tick * 60_000) : null;
  const [pickedDate, setDate] = useState<string | null>(null);
  const [pickedTime, setTime] = useState<number | null>(null);
  // What was chosen can stop being valid while the page is open (midnight passes, today's slots run out), so the choice is
  // re-checked against the clock on every render and quietly dropped when it no longer works.
  const date = pickedDate && now && dayState(pickedDate, now) === "ok" ? pickedDate : pickedDate && !now ? pickedDate : null;
  const time = pickedTime !== null && (!date || !now || slotState(date, TIMES[pickedTime], now)) ? pickedTime : null;
  const dropped = (pickedDate && !date) ? "That day is no longer available. Please choose another." : (pickedTime !== null && time === null) ? "That time has passed for today. Please choose another." : "";
  const [err, setErr] = useState("");
  const [step, setStep] = useState(0); // 0 Day, 1 Time, 2 Details, 3 Confirmation
  const [editing, setEditing] = useState<string | null>(null);
  const [nudge, setNudge] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const confirmed = useRef(false); // set only by a click on the Confirm button
  const nudgeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(nudgeTimer.current), []);
  const [msg, setMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [copyLabel, setCopyLabel] = useState("Copy details");
  const [form, setForm] = useState({ name: "", brand: "", email: "", topic: "Not sure yet", notes: "" });

  const dTxt = (iso: string) => { const d = new Date(iso + "T00:00:00Z"); return `${DN[d.getUTCDay()]} ${d.getUTCDate()} ${MN[d.getUTCMonth()]}`; };
  const label = date !== null && time !== null ? `${dTxt(date)}, ${TIMES[time]} IST` : null;

  const emailOk = isValidEmail(normalizeEmail(form.email));
  const detailsOk = !!form.name.trim() && emailOk;
  // How far the visitor may be: a step opens only once the ones before it are complete (and still valid against the clock).
  const allowed = date === null ? 0 : time === null ? 1 : !detailsOk ? 2 : 3;
  const eff = Math.min(step, allowed);
  const STEPS = ["Day", "Time", "Details", "Confirm"];
  const topicLabel = form.topic === "Not sure yet" ? "Open discussion" : form.topic;
  const goStep = (n: number) => { setStep(n); setErr(""); setEditing(null); setNudge(null); };
  const next = () => {
    if (eff === 0) return date === null ? setErr("Please choose a day first.") : goStep(1);
    if (eff === 1) return time === null ? setErr("Please choose a time first.") : goStep(2);
    if (eff === 2) {
      if (!form.name.trim()) return setErr("Please add your name.");
      if (!emailOk) return setErr(EMAIL_ERROR);
      return goStep(3);
    }
  };

  // The page's agent tools (and nothing else) can pick a slot on the visitor's behalf through this event.
  useEffect(() => {
    const onPick = (e: Event) => {
      const { date: d, time: t } = (e as CustomEvent<{ date: string; time: string }>).detail;
      if (bookingError(d, t, istNow())) return;
      setDate(d); setTime(TIMES.indexOf(t)); setErr(""); setStep(2);
    };
    window.addEventListener("ws:pick-slot", onPick);
    return () => window.removeEventListener("ws:pick-slot", onPick);
  }, []);

  const message = () =>
    `Hi Wacko Studios! I would like to book a 30 minute meeting.\nWhen: ${label}\nName: ${form.name.trim()}\n${form.brand.trim() ? `Brand: ${form.brand.trim()}\n` : ""}Email: ${normalizeEmail(form.email)}\nTopic: ${form.topic}` +
    (form.notes.trim() ? `\nNotes: ${form.notes.trim()}` : "");

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending || printing) return;
    if (eff < 3) return next();
    if (!confirmed.current) return; // Enter key or a stray submit never books; only the Confirm button does
    confirmed.current = false;
    if (label === null || date === null || time === null) return setErr(dropped || "Please choose a day and a time first.");
    const slotErr = bookingError(date, TIMES[time], istNow());
    if (slotErr) return setErr(slotErr);
    if (!form.name.trim()) return setErr("Please add your name.");
    const email = normalizeEmail(form.email);
    if (!isValidEmail(email)) return setErr(EMAIL_ERROR);
    setErr("");
    const text = message();

    // Honeypot: real visitors never tick this hidden box.
    if (new FormData(e.currentTarget).get("botcheck")) return;

    setSending(true);
    try {
      // 1) Our own route: sends the fully branded email. 2) If it is unavailable, Web3Forms as a safety net.
      let delivered = false;
      try {
        const res = await fetch("/api/book", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: form.name.trim(), brand: form.brand.trim(), email, topic: form.topic, notes: form.notes.trim(), date, time: TIMES[time], label }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) delivered = true;
        else if (res.status === 400 || res.status === 429) { setErr(data.error || "Please check your details and try again."); return; }
      } catch { /* network hiccup: fall through to the backup */ }

      if (!delivered && WEB3FORMS_KEY) {
        const res = await fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            access_key: WEB3FORMS_KEY,
            subject: `New meeting request: ${label} (${form.name.trim()})`,
            from_name: "Wacko Studios website",
            name: form.name.trim(),
            brand: form.brand.trim() || "-",
            email,
            when: label,
            topic: form.topic,
            notes: form.notes.trim() || "-",
            message: text,
          }),
        });
        const data = await res.json();
        if (data.success) delivered = true;
        else { setErr(data.message || "Something went wrong sending your request. Please try again."); return; }
      }

      if (delivered) {
        // Hand over to the confirmation page (a real URL, so ad platforms can count it as a conversion). Personal
        // details travel in sessionStorage, never in the URL.
        try { sessionStorage.setItem("ws:booking", JSON.stringify({ name: form.name.trim(), label, topic: form.topic, date, time: TIMES[time], ref: `WS-${date.slice(2).replace(/-/g, "")}-${String(time + 1).padStart(2, "0")}` })); } catch { /* storage blocked: the page still works without it */ }
        // The "Request sent" screen stays for 3 seconds, then a full page load on purpose: ad tags count conversions most
        // reliably on a real page view. The receipt prints there.
        setPrinting(true);
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        setTimeout(() => window.location.assign("/thank-you"), 3000);
        return;
      }
      setMsg(text); // nothing configured: ready-made WhatsApp / email request, nothing was sent
    } catch {
      setErr("We couldn't send that right now. Please try again, or message us on WhatsApp.");
    } finally {
      setSending(false);
    }
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const clearErr = () => setErr("");

  // Clicking a value on the confirmation page (instead of its Edit button) makes that Edit button glow and say what to do.
  const nudgeRow = (k: string) => {
    if (editing === k) return;
    setNudge(k);
    clearTimeout(nudgeTimer.current);
    nudgeTimer.current = setTimeout(() => setNudge(null), 2400);
  };
  const closeEdit = (k: string) => {
    if (k === "name" && !form.name.trim()) return setErr("Please add your name.");
    if (k === "email" && !emailOk) return setErr(EMAIL_ERROR);
    setErr(""); setEditing(null);
  };
  const enterSaves = (k: string) => (e: React.KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); closeEdit(k); } };

  const rows: { k: string; label: string; value: string }[] = [
    { k: "day", label: "Day", value: date ? dTxt(date) : "" },
    { k: "time", label: "Time", value: time !== null ? `${TIMES[time]} IST` : "" },
    { k: "name", label: "Name", value: form.name.trim() },
    { k: "brand", label: "Brand", value: form.brand.trim() || "Not added" },
    { k: "email", label: "Email", value: normalizeEmail(form.email) },
    { k: "topic", label: "Topic", value: topicLabel },
    { k: "notes", label: "Notes", value: form.notes.trim() || "None" },
  ];

  const editor = (k: string) => {
    if (k === "day") return <DatePicker id="fDateEdit" inline value={date} now={now} onChange={(d) => { setDate(d); setErr(""); setEditing(null); }} />;
    if (k === "time") return (
      <div className="slots" role="group" aria-label="Choose a time">
        {TIMES.map((t, i) => (
          <button key={t} type="button" className="slot" aria-pressed={i === time} disabled={!!(date && now && !slotState(date, t, now))} onClick={() => { setTime(i); setEditing(null); }}>{t}</button>
        ))}
      </div>
    );
    return (
      <div className="ck-ed">
        {k === "name" && <input aria-label="Name" autoFocus autoComplete="name" value={form.name} onChange={set("name")} onKeyDown={enterSaves(k)} />}
        {k === "brand" && <input aria-label="Brand" autoFocus autoComplete="organization" maxLength={80} value={form.brand} onChange={set("brand")} onKeyDown={enterSaves(k)} />}
        {k === "email" && <input aria-label="Email" autoFocus type="email" inputMode="email" autoComplete="email" maxLength={254} value={form.email} onChange={set("email")} onKeyDown={enterSaves(k)} />}
        {k === "topic" && <select aria-label="Topic" autoFocus value={form.topic} onChange={set("topic")}>{["Not sure yet", ...SERVICES.map((x) => x.n)].map((t) => <option key={t}>{t}</option>)}</select>}
        {k === "notes" && <textarea aria-label="Notes" autoFocus value={form.notes} onChange={set("notes")} />}
        <button type="button" className="ck-save" onClick={() => closeEdit(k)}>Done</button>
      </div>
    );
  };

  return (
    <section className="book" id="book" aria-label="Schedule a meeting">
      <div className="in book-grid">
        <div>
          <p className="eyebrow">Free intro call</p>
          <Split parts={["Schedule a ", { em: "meeting." }]} />
          <p className="lead rv">Tell us about your brand and your goals. We will tell you what we would do first. No long pitch, no pressure.</p>
          <ul className="facts rv">
            <li><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>30 minutes, on a video or phone call</li>
            <li><svg viewBox="0 0 24 24"><path d="M5 12l4 4 10-10" /></svg>Free, with a clear next step at the end</li>
            <li><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></svg>All times shown in IST (India)</li>
          </ul>
        </div>

        <div className="sched rv">
          {printing ? (
            <div className="rc-wait" role="status" aria-live="polite"><i aria-hidden="true" /><b>Request sent!</b><span>Printing your receipt…</span></div>
          ) : msg === null ? (
            <form id="bookForm" onSubmit={submit} noValidate {...WEBMCP_FORM}>
              <h3>Book your free call</h3>
              <ol className="ck-steps" aria-label="Booking progress">
                {STEPS.map((t, i) => (
                  <li key={t} className={i < eff ? "is-done" : i === eff ? "is-now" : ""}>
                    <button type="button" disabled={i > allowed || i === eff} aria-current={i === eff ? "step" : undefined} onClick={() => goStep(i)}>
                      <i>{i < eff ? <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg> : i + 1}</i><span>{t}</span>
                    </button>
                  </li>
                ))}
              </ol>

              <div className="bk-step" key={eff}>
                {eff === 0 && (
                  <>
                    <div className="step">1 · Choose a day</div>
                    <DatePicker id="fDate" inline value={date} now={now} onChange={(d) => { setDate(d); setErr(""); }} />
                  </>
                )}
                {eff === 1 && (
                  <>
                    <div className="step">2 · Choose a time (IST) for {date ? dTxt(date) : ""}</div>
                    <div className="slots" role="group" aria-label="Choose a time">
                      {TIMES.map((t, i) => (
                        <button key={t} type="button" className="slot" data-time={t} aria-pressed={i === time} disabled={!!(date && now && !slotState(date, t, now))} onClick={() => { setTime(i); clearErr(); }}>{t}</button>
                      ))}
                    </div>
                  </>
                )}
                {eff === 2 && (
                  <>
                    <div className="step">3 · Your details</div>
                    <div className="fields">
                      <div><label htmlFor="fName">Name</label><input id="fName" name="name" autoComplete="name" placeholder="Your name" value={form.name} onChange={set("name")} /></div>
                      <div><label htmlFor="fBrand">Brand / business name</label><input id="fBrand" name="brand" autoComplete="organization" maxLength={80} placeholder="Your brand / business" value={form.brand} onChange={set("brand")} /></div>
                      <div className="full"><label htmlFor="fEmail">Email</label><input id="fEmail" name="email" type="email" inputMode="email" autoComplete="email" maxLength={254} placeholder="you@brand.com" value={form.email} onChange={set("email")} /></div>
                      <div className="full">
                        <label htmlFor="fTopic">What do you want to talk about?</label>
                        <select id="fTopic" name="topic" value={form.topic} onChange={set("topic")}>
                          {["Not sure yet", ...SERVICES.map((x) => x.n)].map((t) => <option key={t}>{t}</option>)}
                        </select>
                      </div>
                      <div className="full"><label htmlFor="fNotes">Anything we should know? (optional)</label><textarea id="fNotes" name="notes" placeholder="Your brand, goals, timeline…" value={form.notes} onChange={set("notes")} /></div>
                    </div>
                  </>
                )}
                {eff === 3 && (
                  <>
                    <div className="step">4 · Confirm your booking</div>
                    <div className="ck-cart" aria-label="Your booking">
                      <div className="ck-head"><svg viewBox="0 0 24 24"><path d="M3 4h2.5l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.2a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.2" /><circle cx="9.5" cy="19.5" r="1.3" /><circle cx="17" cy="19.5" r="1.3" /></svg>Your booking<b>1 item</b></div>
                      <div className="ck-item">
                        <span className="ck-thumb" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg></span>
                        <div><b>Intro call with Wacko Studios</b><small>30 min · video or phone</small></div>
                        <span className="ck-price"><s>₹2,000</s> Free</span>
                      </div>
                      <ul className="ck-rows">
                        {rows.map((r) => (
                          <li key={r.k} className={`${editing === r.k ? "is-editing" : ""}${nudge === r.k ? " is-nudged" : ""}`}>
                            <div className="ck-rowline">
                              <span className="ck-k">{r.label}</span>
                              <button type="button" className="ck-v" onClick={() => nudgeRow(r.k)} aria-label={`${r.label}: ${r.value}. Use the Edit button to change it.`}>{r.value}</button>
                              {editing === r.k
                                ? null
                                : <button type="button" className="ck-edit" onClick={() => { setEditing(r.k); setNudge(null); setErr(""); }} aria-label={`Edit ${r.label}`}>
                                    {nudge === r.k && <em className="ck-tip" role="status">Click Edit to change this</em>}
                                    <svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" /></svg>Edit
                                  </button>}
                            </div>
                            {editing === r.k && <div className="ck-editor">{editor(r.k)}</div>}
                          </li>
                        ))}
                      </ul>
                      <div className="ck-total"><span>Total</span><b>₹0</b></div>
                      <ul className="ck-trust"><li>No payment needed</li><li>No obligation</li><li>Reply within hours</li></ul>
                    </div>
                  </>
                )}
              </div>

              <input type="checkbox" name="botcheck" className="sr-only" tabIndex={-1} autoComplete="off" aria-hidden="true" />
              <p className="pick" aria-live="polite">{dropped ? <span className="warn">{dropped}</span> : ""}</p>
              <p className="err" role="alert">{err}</p>
              <div className="bk-nav">
                {eff > 0 && <button className="btn ghost" type="button" onClick={() => goStep(eff - 1)}>Back</button>}
                {eff < 3
                  ? <button key="next" className="btn" type="button" onClick={next} disabled={eff === 0 ? date === null : eff === 1 ? time === null : false}>Next</button>
                  : <button key="confirm" className="btn" type="button" disabled={sending} onClick={(e) => { confirmed.current = true; e.currentTarget.form?.requestSubmit(); }}>{sending ? "Confirming…" : "Confirm booking · ₹0"}</button>}
              </div>
            </form>
          ) : (
            <div className="done">
              <h3>Your request is ready</h3>
              <div className="sum">
                {msg.split("\n").slice(1).map((l, i) => { const k = l.indexOf(":"); return <div key={i}><b>{l.slice(0, k)}</b>{l.slice(k)}</div>; })}
              </div>
              <div className="row">
                <a className="btn" href={`https://wa.me/${WA}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener">Send on WhatsApp</a>
                <button className="btn ghost" type="button" onClick={async () => { setCopyLabel(await copyText(msg)); setTimeout(() => setCopyLabel("Copy details"), 1600); }}>{copyLabel}</button>
                <button className="btn ghost" type="button" onClick={() => setMsg(null)}>Change slot</button>
              </div>
              <small>Nothing has been sent yet. Tap Send on WhatsApp, or email the details to <span className="mail">{EMAIL}</span>, and we will confirm your slot.</small>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
