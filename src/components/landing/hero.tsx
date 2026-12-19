"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { checkSample } from "@/app/actions";
import { Art, Logo, Scale } from "@/components/brand";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassCard } from "@/components/liquid-glass/glass-card";

type Layers = { body: string; gap: string };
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

export function Hero({ open, whole }: { open: Layers; whole: Layers }) {
  const [step, setStep] = useState<Step>("idle");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  const check = (which: "short" | "whole") =>
    start(async () => {
      const result = await checkSample(which).catch(() => null);
      if (!result?.ok) return void (setStep("failed"), setMessage("The check did not run. Please try again."));
      setMessage(result.data.message);
      setStep(result.data.complete ? "whole" : "caught");
    });

  const layers = step === "whole" ? whole : open;
  const entries = step === "whole" ? [...ENTRIES, ...ADDED] : ENTRIES;

  return (
    <section className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-haldi">
      {/* 180 characters wide: larger than the page, so the tail leaves the screen. */}
      <Art
        body={layers.body}
        gap={layers.gap.trim() ? layers.gap : undefined}
        className="art-enter absolute top-24 left-[4vw] -z-10 text-[1.5vw] lg:top-[3.25rem] lg:left-[27vw] lg:text-[min(0.76vw,1.16vh)]"
      />

      <header className="flex items-center justify-between gap-4 px-5 pt-5 sm:px-10">
        <Logo />
        <GlassButton asChild tint={0.25}><Link href="/sign-in">Staff sign in</Link></GlassButton>
      </header>

      <div className="mt-auto flex flex-col gap-8 px-5 pt-[76vw] pb-8 sm:px-10 sm:pb-12 lg:pt-[23rem] lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[52rem]">
          <h1 className="text-hero">
            <span className="block overflow-hidden pb-[0.08em]"><span className="line-enter block [animation-delay:300ms]">Never start work</span></span>
            <span className="-mt-[0.08em] block overflow-hidden pb-[0.14em]"><span className="line-enter block [animation-delay:420ms]">on half a file.</span></span>
          </h1>
          <p className="soft-enter mt-3 max-w-[34rem] text-[1.2rem] leading-snug font-medium [animation-delay:640ms]">
            Clients send your accounting firm their bank statements and bills. True-up checks each one, tells them in plain words what is missing, and shows your team which files are ready.
          </p>
          <div className="soft-enter mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 [animation-delay:760ms]">
            <GlassButton size="lg" material="tinted" className="bg-kajal text-chuna" disabled={pending} onClick={() => check("short")}>
              Check a sample statement
            </GlassButton>
            <a href="#how" className="font-semibold underline decoration-2 underline-offset-4">See how it works</a>
          </div>
        </div>

        <GlassCard key={step} tint={0.3} blur={3} className="soft-enter w-full rounded-[1.6rem] p-5 text-kajal sm:w-[23rem] lg:mb-16 lg:shrink-0" role="group" aria-label="Sample bank statement">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-display text-lg font-bold">Bank statement</p>
            <p className="text-sm font-medium">November 2026</p>
          </div>
          {/* As tall as its fullest step, so nothing on the page moves between steps. */}
          <div className="min-h-[18rem]">
          <ul className="mt-3 text-[0.95rem]">
            {entries.map((e) => (
              <li key={e.date} className="flex gap-3 border-t border-kajal/20 py-1.5">
                <span className="w-14 shrink-0 font-medium">{e.date}</span>
                <span className="grow">{e.what}</span>
                <span>{e.amount}</span>
              </li>
            ))}
            {step !== "whole" && step !== "idle" && (
              <li className="flex items-center gap-3 border-t-2 border-dashed border-kumkum py-1.5 font-semibold text-kumkum-ink">23 to 30 Nov is missing</li>
            )}
          </ul>
          <div aria-live="polite" className="pt-3">
            {step === "idle" && <p className="text-[0.95rem]">This statement looks fine at a glance. Is it?</p>}
            {step !== "idle" && (
              <div className="flex items-start gap-3">
                <Scale state={step === "whole" ? "ok" : "issue"} className="mt-0.5 h-8" />
                <p className="text-[0.95rem] leading-snug font-medium">{step === "whole" && "Nothing is missing. "}{message}</p>
              </div>
            )}
          </div>
          </div>
          {step === "caught"
            ? <GlassButton material="tinted" className="w-full bg-kajal text-chuna" disabled={pending} onClick={() => check("whole")}>Add 23 to 30 Nov</GlassButton>
            : <GlassButton material="tinted" className="w-full bg-kajal text-chuna" disabled={pending} onClick={() => (step === "whole" ? setStep("idle") : check("short"))}>
                {pending ? "Checking" : step === "whole" ? "Start again" : "Check it"}
              </GlassButton>}
        </GlassCard>
      </div>
    </section>
  );
}
