"use client";

import { PauseIcon, PlayIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { checkSample } from "@/app/actions";
import { Logo, Slot } from "@/components/brand";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassCard } from "@/components/liquid-glass/glass-card";
import { MatchField } from "./match-field";

type Step = "idle" | "caught" | "whole" | "failed";

const ENTRIES = [
  { date: "1 Nov", what: "Opening sale", amount: "+ 48,000" },
  { date: "9 Nov", what: "Rent", amount: "− 22,000" },
  { date: "22 Nov", what: "Supplier payment", amount: "− 31,500" },
];
const ADDED = [
  { date: "27 Nov", what: "Card sales", amount: "+ 40,250" },
  { date: "30 Nov", what: "Electricity", amount: "− 6,200" },
];

export function Hero() {
  const [step, setStep] = useState<Step>("idle");
  const [message, setMessage] = useState("");
  const [moving, setMoving] = useState(true);
  const [pending, start] = useTransition();

  const check = (which: "short" | "whole") =>
    start(async () => {
      const result = await checkSample(which).catch(() => null);
      if (!result?.ok) return void (setStep("failed"), setMessage("The check did not run. Please try again."));
      setMessage(result.data.message);
      setStep(result.data.complete ? "whole" : "caught");
    });

  const entries = step === "whole" ? [...ENTRIES, ...ADDED] : ENTRIES;

  return (
    <section className="ground-pine relative isolate flex min-h-dvh flex-col overflow-hidden">
      <div className="absolute inset-x-0 top-0 -z-10 h-[22rem] lg:bottom-0 lg:left-[46%] lg:h-auto">
        <MatchField moving={moving} complete={step === "whole"} className="match-fade absolute inset-0" />
        <div aria-hidden className="absolute inset-x-0 top-[4.9rem] grid grid-cols-2 font-semibold text-mint lg:top-[5.4rem]">
          <p className="pr-4 text-right">Client&apos;s books</p><p className="pl-4">GST portal</p>
        </div>
      </div>

      <header className="flex items-center justify-between gap-4 px-5 pt-5 sm:px-10">
        <Logo />
        <div className="flex items-center gap-2">
          <GlassButton tint={0.12} className="!text-white w-10 !px-0 motion-reduce:hidden" aria-label={moving ? "Pause the moving background" : "Play the moving background"} icon={<HugeiconsIcon icon={moving ? PauseIcon : PlayIcon} />} onClick={() => setMoving(!moving)} />
          <GlassButton asChild tint={0.12} className="!text-white"><Link href="/sign-in">Staff sign in</Link></GlassButton>
        </div>
      </header>

      <div className="mt-auto flex flex-col gap-10 px-5 pt-[19rem] pb-10 sm:px-10 sm:pb-12 lg:flex-row lg:items-end lg:justify-between lg:pt-40">
        <div className="max-w-[44rem]">
          <h1 className="text-hero">
            <span className="block overflow-hidden pb-[0.1em]"><span className="line-enter block [animation-delay:150ms]">Never start work</span></span>
            <span className="-mt-[0.1em] block overflow-hidden pb-[0.14em]"><span className="line-enter block [animation-delay:270ms]">on half a file.</span></span>
          </h1>
          <p className="soft-enter mt-4 max-w-[33rem] text-[1.2rem] leading-snug text-white/85 [animation-delay:460ms]">
            Clients send your accounting firm their bank statements and bills. True-up checks each one, tells them in plain words what is missing, and shows your team which files are ready.
          </p>
          <div className="soft-enter mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 [animation-delay:560ms]">
            <GlassButton size="lg" material="tinted" className="bg-white text-pine" disabled={pending} onClick={() => check("short")}>Check a sample statement</GlassButton>
            <a href="#how" className="font-semibold underline decoration-mint decoration-2 underline-offset-4">See how it works</a>
          </div>
        </div>

        <GlassCard live={moving} tint={0.88} blur={5} className="soft-enter w-full rounded-[1.6rem] p-5 text-ink [--glass-tint:#ffffff] sm:w-[23rem] lg:shrink-0" role="group" aria-label="Sample bank statement">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-display text-lg font-semibold">Bank statement</p>
            <p className="text-sm font-medium">November 2026</p>
          </div>
          {/* As tall as its fullest step, so nothing on the page moves between steps. */}
          <div className="min-h-[18rem]">
            <ul className="mt-3 text-[0.95rem]">
              {entries.map((e) => (
                <li key={e.date} className="flex gap-3 border-t border-ink/15 py-1.5">
                  <span className="w-14 shrink-0 font-medium">{e.date}</span><span className="grow">{e.what}</span><span>{e.amount}</span>
                </li>
              ))}
              {(step === "caught" || step === "failed") && <li className="border-t-2 border-dashed border-alert py-1.5 font-semibold text-alert">23 to 30 Nov is missing</li>}
            </ul>
            <div aria-live="polite" className="pt-3">
              {step === "idle" ? <p className="text-[0.95rem]">This statement looks fine at a glance. Is it?</p> : (
                <div className="flex items-start gap-3">
                  <Slot state={step === "whole" ? "ok" : "issue"} />
                  <p className="text-[0.95rem] leading-snug font-medium">{step === "whole" && "Nothing is missing. "}{message}</p>
                </div>
              )}
            </div>
          </div>
          {step === "caught"
            ? <GlassButton key="add" material="tinted" className="w-full bg-pine text-white" disabled={pending} onClick={() => check("whole")}>Add 23 to 30 Nov</GlassButton>
            : <GlassButton key="check" material="tinted" className="w-full bg-pine text-white" disabled={pending} onClick={() => (step === "whole" ? setStep("idle") : check("short"))}>
                {pending ? "Checking" : step === "whole" ? "Start again" : "Check it"}
              </GlassButton>}
        </GlassCard>
      </div>
    </section>
  );
}
