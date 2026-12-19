import Link from "next/link";
import { Logo, Slot, Slots } from "@/components/brand";
import { Hero } from "@/components/landing/hero";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import type { ItemStatus } from "@/server/types";

const CHECKS = [
  "The bank statement covers the whole month",
  "The running balance never jumps, so no page is missing",
  "Every GST number is typed correctly",
  "No purchase bill is entered twice",
  "Purchases match GSTR-2B, the GST portal's own list",
];

const docs = (...states: ItemStatus[]) => ["Sales register", "Purchase register", "Bank statement", "GSTR-2B"].map((label, i) => ({ label, state: states[i]! }));
const BOARD = [
  { name: "Lakshmi Textiles", docs: docs("ok", "ok", "ok", "ok"), say: "Ready to start" },
  { name: "Gupta Steel", docs: docs("ok", "issue", "ok", "ok"), say: "One bill is entered twice" },
  { name: "Sharma Traders", docs: docs("missing", "missing", "missing", "missing"), say: "Nothing sent yet" },
];

export default function Landing() {
  return (
    <main>
      <Hero />

      <section id="how" className="mx-auto max-w-[82rem] px-5 py-20 sm:px-10 sm:py-28">
        <h2 className="max-w-[18ch] text-title">From a WhatsApp message to a file you can work on</h2>

        <ol className="mt-14 space-y-16 sm:space-y-24">
          <li className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
            <div>
              <h3 className="text-heading">1. Your client gets one link</h3>
              <p className="mt-2 max-w-[46ch] text-ink-soft">True-up writes the message and lists only what is still needed. You press send. The client opens it on their phone, with no password.</p>
            </div>
            <div className="max-w-[30rem] rounded-2xl rounded-tl-md bg-leaf-pale px-5 py-4 text-[1.1rem] leading-relaxed">
              Hi! Please upload the remaining documents:<br />• Purchase register<br />• Bank statement<br />
              <span className="text-leaf underline">your private upload link</span>
            </div>
          </li>

          <li className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
            <div>
              <h3 className="text-heading">2. True-up reads what they send</h3>
              <p className="mt-2 max-w-[46ch] text-ink-soft">If something is wrong, the client hears about it right away, in words a shop owner can act on. Your team does not have to chase.</p>
            </div>
            <ul className="grid gap-x-10 gap-y-4 text-[1.1rem] sm:grid-cols-2">
              {CHECKS.map((c) => <li key={c} className="flex items-start gap-3.5"><Slot state="ok" /><span className="leading-snug">{c}</span></li>)}
            </ul>
          </li>

          <li className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
            <div>
              <h3 className="text-heading">3. Your team starts only on whole files</h3>
              <p className="mt-2 max-w-[46ch] text-ink-soft">One board shows every client and every document. A file moves to Ready by itself when the last one is in and checked.</p>
            </div>
            <ul className="divide-y divide-line border-y border-line">
              {BOARD.map((b) => (
                <li key={b.name} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-4">
                  <span className="w-48 font-display text-xl font-semibold">{b.name}</span>
                  <Slots items={b.docs} />
                  <span className="ml-auto text-ink-soft max-sm:ml-0 max-sm:w-full">{b.say}</span>
                </li>
              ))}
            </ul>
          </li>
        </ol>
      </section>

      <section className="border-t border-line bg-white">
        <div className="mx-auto grid max-w-[82rem] gap-12 px-5 py-20 sm:px-10 sm:py-28 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 className="text-title">What a true-up is</h2>
            <p className="mt-4 max-w-[44ch] text-[1.15rem] text-ink-soft">It is the accountant&apos;s word for making two sets of records agree. We do that to the client&apos;s file before your team opens it, so nobody finds the gap halfway through the return.</p>
          </div>
          <div>
            <h2 className="text-title">What stays with your team</h2>
            <p className="mt-4 max-w-[44ch] text-[1.15rem] text-ink-soft">True-up never files a return and never signs anything. Your staff prepare the file, a senior approves it, and every step is written down with a name.</p>
          </div>
        </div>
      </section>

      <footer className="ground-pine">
        <div className="mx-auto flex max-w-[82rem] flex-wrap items-end justify-between gap-8 px-5 py-16 sm:px-10">
          <div>
            <h2 className="max-w-[20ch] text-title">See which files are ready this morning</h2>
            <GlassButton asChild size="lg" material="tinted" className="mt-6 bg-white text-pine"><Link href="/sign-in">Open your firm&apos;s board</Link></GlassButton>
          </div>
          <Logo />
        </div>
      </footer>
    </main>
  );
}
