"use client";

import { useEffect, useRef, useState } from "react";
import { Slot, Slots } from "@/components/brand";
import { BEATS, STEPS } from "./story";

const OTHERS = [{ label: "Sales register", state: "ok" as const }, { label: "Bank statement", state: "ok" as const }, { label: "GSTR-2B", state: "ok" as const }];

/** A client's phone and the firm's board, telling the same story. Plays while it is on screen. */
export function Demo() {
  const root = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [onScreen, setOnScreen] = useState(false);
  const [paused, setPaused] = useState(false);
  const beat = BEATS[at];

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) setPaused(true);
    const seen = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.25 });
    seen.observe(root.current!);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!onScreen || paused) return;
    const next = setTimeout(() => setAt((at + 1) % BEATS.length), beat.hold);
    return () => clearTimeout(next);
  }, [at, beat.hold, onScreen, paused]);

  return (
    <div ref={root} className="mt-14 grid items-center gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,22rem)_auto_minmax(0,1fr)]">
      <div>
        <ol className="space-y-2">
          {STEPS.map((s, i) => {
            const on = beat.step === i;
            return (
              <li key={s.title}>
                <button type="button" aria-current={on ? "step" : undefined} onClick={() => setAt(BEATS.findIndex((b) => b.step === i))}
                  className={`w-full cursor-pointer rounded-2xl p-4 text-left transition-[background-color,box-shadow] duration-300 ${on ? "bg-white shadow-[0_1px_2px_rgb(16_52_45/0.08),0_12px_28px_-14px_rgb(16_52_45/0.3)]" : "hover:bg-white/70"}`}>
                  <span className="flex items-center gap-3 font-display text-[1.2rem] leading-tight font-semibold">
                    <span className={`grid size-8 shrink-0 place-items-center rounded-full text-base transition-colors duration-300 ${on ? "bg-pine text-white" : "bg-line text-ink-soft"}`}>{i + 1}</span>
                    {s.title}
                  </span>
                  <span className="open-row mt-1 pl-11 text-ink-soft" data-open={on}><span className="block overflow-hidden">{s.text}</span></span>
                </button>
              </li>
            );
          })}
        </ol>
        <button type="button" onClick={() => setPaused(!paused)} className="mt-4 ml-4 cursor-pointer font-semibold text-leaf underline underline-offset-4">{paused ? "Play the demo" : "Pause the demo"}</button>
      </div>

      <Phone at={at} />
      <Board at={at} />
    </div>
  );
}

function Phone({ at }: { at: number }) {
  const beat = BEATS[at];
  const status = beat.checking ? "Sending and checking" : beat.register === "ok" ? "Done" : beat.register === "issue" ? "Please fix and send again" : "Not sent yet";
  return (
    <figure className="justify-self-center">
      <div aria-hidden className="relative h-[31rem] w-[17.5rem] overflow-hidden rounded-[2.6rem] border-[9px] border-ink bg-white shadow-[0_30px_60px_-30px_rgb(16_52_45/0.55)]">
        <div className="phone-screen flex flex-col bg-[#ece5dc]" data-on={beat.screen === "chat"} data-side="left">
          <div className="flex items-center gap-2.5 bg-leaf px-4 pt-6 pb-3 text-white">
            <span className="grid size-9 place-items-center rounded-full bg-white/20 text-sm font-bold">D</span>
            <span className="leading-tight"><span className="block font-semibold">Demo &amp; Co</span><span className="block text-xs opacity-80">your accountant</span></span>
          </div>
          <div className="flex flex-1 flex-col gap-2.5 p-3 text-[0.82rem] leading-snug">
            <Bubble mine>Sent the sales and bank files. Anything else?<Time>10:02</Time></Bubble>
            <Bubble key={beat.screen} arrive>
              {BEATS[0].message!.map((line) => <span key={line} className="block">{line}</span>)}
              <span className={`mt-1 block rounded-lg px-2.5 py-2 font-semibold text-leaf underline transition-[background-color,scale] duration-200 ${beat.pressing ? "scale-95 bg-mint" : "bg-leaf-pale"}`}>true-up.example/upload</span>
              <Time>10:04</Time>
            </Bubble>
          </div>
          <div className="m-3 rounded-full bg-white px-4 py-2 text-[0.82rem] text-ink-soft">Message</div>
        </div>

        <div className="phone-screen flex flex-col bg-mist" data-on={beat.screen === "upload"} data-side="right">
          <div className="ground-pine px-4 pt-7 pb-5">
            <p className="font-display text-[1.25rem] leading-tight font-semibold">{beat.register === "ok" ? "All your documents are in" : "1 document left to send"}</p>
            <p className="mt-1 text-xs opacity-80">GST monthly return, Nov 2026</p>
            <Slots className="mt-3" items={[OTHERS[0], { label: "Purchase register", state: beat.register }, OTHERS[1]]} />
          </div>
          <div className="p-4 text-[0.85rem] leading-snug">
            <div className="flex gap-2.5">
              <Slot state={beat.register} />
              <div>
                <p className="font-display text-base font-semibold">Purchase register</p>
                <p className={`font-semibold ${beat.register === "issue" ? "text-alert" : beat.register === "ok" ? "text-leaf" : "text-ink-soft"}`}>{status}</p>
              </div>
            </div>
            <div className="open-row" data-open={!!beat.answer}><p className="overflow-hidden"><span className="block pt-2 text-[0.92rem]">{BEATS.find((b) => b.answer)!.answer}</span></p></div>
            {beat.file && <p key={beat.file} className="pop mt-3 text-xs text-ink-soft">You sent {beat.file}</p>}
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-line">{beat.checking && <div className="sending h-full rounded-full bg-leaf" />}</div>
            <p className={`mt-3 rounded-full py-2.5 text-center font-semibold transition-colors duration-300 ${beat.register === "ok" ? "bg-line text-ink" : "bg-pine text-white"}`}>{beat.register === "missing" && !beat.checking ? "Choose file" : "Send a different file"}</p>
          </div>
        </div>
      </div>
      <figcaption className="mt-4 text-center font-semibold">Your client&apos;s phone</figcaption>
    </figure>
  );
}

function Bubble({ mine, arrive, children }: { mine?: boolean; arrive?: boolean; children: React.ReactNode }) {
  return <div className={`max-w-[88%] rounded-xl px-3 py-2 shadow-sm ${mine ? "self-end rounded-tr-sm bg-[#d5f2c8]" : "self-start rounded-tl-sm bg-white"} ${arrive ? "arrive" : ""}`}>{children}</div>;
}
const Time = ({ children }: { children: string }) => <span className="mt-0.5 block text-right text-[0.65rem] text-ink-soft">{children}</span>;

function Board({ at }: { at: number }) {
  const beat = BEATS[at];
  const row = (name: string, items: React.ComponentProps<typeof Slots>["items"], note: string) => (
    <div className="flex h-full flex-wrap content-center items-center gap-x-4 gap-y-1.5 px-4">
      <p className="w-full font-display text-lg leading-none font-semibold">{name}</p><Slots items={items} /><p className="text-[0.95rem] text-ink-soft">{note}</p>
    </div>
  );
  const all = [...OTHERS, { label: "Purchase register", state: "ok" as const }];
  return (
    <figure className="w-full max-w-[30rem] min-w-0 max-lg:justify-self-center">
      <div aria-hidden className="relative h-[27rem] overflow-hidden rounded-3xl border border-line bg-white">
        <div className="ground-pine px-5 py-4 font-display text-xl font-semibold">{beat.ready ? "2 files are ready to start." : "1 file is ready to start."}</div>
        <p className="absolute top-[4.8rem] left-4 font-semibold text-ink-soft">Ready to start</p>
        <div className="absolute inset-x-0 top-[6.4rem] h-20 border-t border-line">{row("Lakshmi Textiles", all, "Start prep")}</div>
        <p className="board-move absolute top-[12.4rem] left-4 font-semibold text-ink-soft" data-down={beat.ready}>Waiting on client</p>
        <div className="board-move absolute inset-x-0 top-[14rem] h-20 border-t border-line" data-up={beat.ready}>
          <div className={`h-full transition-colors duration-700 ${beat.ready ? "bg-leaf-pale" : ""}`}>{row("Sharma Traders", [...OTHERS, { label: "Purchase register", state: beat.register }], beat.ready ? "Start prep" : "Needs Purchase register")}</div>
        </div>
        <div className="absolute inset-x-0 top-[19.4rem] h-20 border-t border-line">{row("Verma Foods", [OTHERS[0], { label: "Bank statement", state: "missing" }, OTHERS[2], { label: "Purchase register", state: "ok" }], "Needs Bank statement")}</div>
      </div>
      <figcaption className="mt-4 text-center font-semibold">Your firm&apos;s board</figcaption>
    </figure>
  );
}
