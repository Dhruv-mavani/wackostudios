"use client";

import { useRef, useState } from "react";
import ReceiptCloth from "./ReceiptCloth";

const DN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dTxt = (iso: string) => { const d = new Date(iso + "T00:00:00Z"); return `${DN[d.getUTCDay()]} ${d.getUTCDate()} ${MN[d.getUTCMonth()]}`; };

export type ReceiptData = { name: string; date: string; time: string; topic: string; ref: string };

/**
 * The booking receipt. It prints out of the slot, gets stamped, and can then be pulled and torn off (see ReceiptCloth). If the
 * browser has no WebGL it is shown as a plain, still receipt instead.
 */
export default function Receipt({ data }: { data: ReceiptData }) {
  const [run, setRun] = useState(0);
  const [ready, setReady] = useState(false);
  const [torn, setTorn] = useState(false);
  const [flat, setFlat] = useState(false);
  const printerRef = useRef<HTMLDivElement>(null);
  const day = dTxt(data.date);
  const topic = data.topic === "Not sure yet" ? "Open discussion" : data.topic;

  return (
    <div className="rc">
      <p className="sr-only">Booking receipt {data.ref}: intro call, free, {day} at {data.time} IST, for {data.name}. Total 0 rupees.</p>
      <div className="rc-printer" ref={printerRef} aria-hidden="true"><i className="rp-t" /><i className="rp-b" /></div>
      {flat ? (
        <div className="rc-flat" aria-hidden="true">
          <b className="rc-brand">WACKO STUDIOS</b>
          <small>BOOKING RECEIPT · {data.ref}</small>
          <hr />
          <div className="rc-r"><span>Intro call · 30 min</span><b>Free</b></div>
          <div className="rc-r"><span>Day</span><b>{day}</b></div>
          <div className="rc-r"><span>Time</span><b>{data.time} IST</b></div>
          <div className="rc-r"><span>For</span><b>{data.name}</b></div>
          <div className="rc-r"><span>Topic</span><b>{topic}</b></div>
          <hr />
          <div className="rc-r rc-tot"><span>Total</span><b>₹0</b></div>
        </div>
      ) : (
        <>
          <div className="rc-space" aria-hidden="true" />
          <ReceiptCloth key={run} run={run} data={data} day={day} printerRef={printerRef} onReady={() => setReady(true)} onTorn={() => setTorn(true)} onFallback={() => setFlat(true)} />
        </>
      )}
      {/* the hint's space is always reserved, so nothing on the page shifts when it appears */}
      {!flat && (ready ? (
        <p className="rc-hint" key={torn ? "t" : "p"}>{torn ? "Drag it anywhere" : <><span aria-hidden="true">↓</span> {typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches ? "Drag the paper down to tear it off" : "Pull the paper down to tear it off"}</>}</p>
      ) : (
        <p className="rc-hint" style={{ visibility: "hidden", animation: "none" }} aria-hidden="true">&nbsp;</p>
      ))}
      {!flat && <button type="button" className="rc-again" onClick={() => { setReady(false); setTorn(false); setRun((n) => n + 1); }}>↻ Print again</button>}
    </div>
  );
}
