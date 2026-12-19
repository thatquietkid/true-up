import Link from "next/link";
import { drawPangolin, HERO_GAP } from "@/brand/pangolin";
import { Armour, Art, Logo, Scale, type ScaleState } from "@/components/brand";
import { Hero } from "@/components/landing/hero";
import { GlassButton } from "@/components/liquid-glass/glass-button";

const SIZE = { cols: 180, rows: 44 };
const open = drawPangolin({ ...SIZE, missing: [HERO_GAP] });
const whole = drawPangolin(SIZE);

const CHECKS = [
  "The bank statement covers the whole month",
  "The running balance never jumps, so no page is missing",
  "Every GST number is typed correctly",
  "No purchase bill is entered twice",
  "Purchases match GSTR-2B, the GST portal's own list",
];

const docs = (...states: ScaleState[]) => ["Sales register", "Purchase register", "Bank statement", "GSTR-2B"].map((label, i) => ({ label, state: states[i]! }));
const BOARD = [
  { name: "Lakshmi Textiles", docs: docs("ok", "ok", "ok", "ok"), say: "Ready to start" },
  { name: "Gupta Steel", docs: docs("ok", "issue", "ok", "ok"), say: "One bill is entered twice" },
  { name: "Sharma Traders", docs: docs("missing", "missing", "missing", "missing"), say: "Nothing sent yet" },
];

export default function Landing() {
  return (
    <main>
      <Hero open={open} whole={whole} />

      <section id="how" className="mx-auto max-w-[82rem] px-5 py-20 sm:px-10 sm:py-28">
        <h2 className="max-w-[18ch] text-title">From a WhatsApp message to a file you can work on</h2>

        <ol className="mt-14 space-y-16 sm:space-y-24">
          <li className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
            <div>
              <h3 className="text-heading">1. Your client gets one link</h3>
              <p className="mt-2 max-w-[46ch] text-kajal-soft">True-up writes the message and lists only what is still needed. You press send. The client opens it on their phone, with no password.</p>
            </div>
            <div className="max-w-[30rem] rounded-2xl rounded-tl-md bg-neem-pale px-5 py-4 text-[1.1rem] leading-relaxed">
              Hi! Please upload the remaining documents:<br />• Purchase register<br />• Bank statement<br />
              <span className="text-neem underline">your private upload link</span>
            </div>
          </li>

          <li className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
            <div>
              <h3 className="text-heading">2. True-up reads what they send</h3>
              <p className="mt-2 max-w-[46ch] text-kajal-soft">If something is wrong, the client hears about it right away, in words a shop owner can act on. Your team does not have to chase.</p>
            </div>
            <ul className="grid gap-x-10 gap-y-4 text-[1.1rem] sm:grid-cols-2">
              {CHECKS.map((c) => <li key={c} className="flex items-start gap-3.5"><Scale state="ok" className="h-7" /><span className="leading-snug">{c}</span></li>)}
            </ul>
          </li>

          <li className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
            <div>
              <h3 className="text-heading">3. Your team starts only on whole files</h3>
              <p className="mt-2 max-w-[46ch] text-kajal-soft">One board shows every client. Each document is a scale: dark when it is in, red when it is missing. No gaps means ready.</p>
            </div>
            <ul className="divide-y divide-patra border-y border-patra">
              {BOARD.map((b) => (
                <li key={b.name} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-4">
                  <span className="w-48 font-display text-xl font-semibold">{b.name}</span>
                  <Armour items={b.docs} />
                  <span className="ml-auto text-kajal-soft max-sm:ml-0 max-sm:w-full">{b.say}</span>
                </li>
              ))}
            </ul>
          </li>
        </ol>
      </section>

      <section className="relative isolate overflow-hidden bg-kajal text-chuna">
        <Art body={whole.body} className="absolute -top-6 right-[-34vw] -z-10 text-[2.1vw] text-haldi/15 sm:right-[-38vw] sm:text-[1.15vw]" />
        <div className="mx-auto grid max-w-[82rem] gap-12 px-5 py-20 sm:px-10 sm:py-28 lg:grid-cols-2">
          <div>
            <h2 className="max-w-[16ch] text-title text-haldi">Why a pangolin?</h2>
            <p className="mt-4 max-w-[40ch] text-[1.2rem]">Its armour protects it only when every scale is in place. A client file is the same. One missing page and the work has to start again.</p>
          </div>
          <div>
            <h2 className="max-w-[16ch] text-title text-haldi">What it will not do</h2>
            <p className="mt-4 max-w-[40ch] text-[1.2rem]">True-up never files a return and never signs anything. Your team prepares, your senior approves, and every step is written down with a name.</p>
          </div>
        </div>
      </section>

      <footer className="bg-haldi">
        <div className="mx-auto flex max-w-[82rem] px-5 py-16 sm:px-10 flex-wrap items-end justify-between gap-8">
          <div>
            <h2 className="max-w-[20ch] text-title">See which files are ready this morning</h2>
            <GlassButton asChild size="lg" material="tinted" className="mt-6 bg-kajal text-chuna"><Link href="/sign-in">Open your firm&apos;s board</Link></GlassButton>
          </div>
          <Logo />
        </div>
      </footer>
    </main>
  );
}
