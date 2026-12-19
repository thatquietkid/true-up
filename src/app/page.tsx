import Link from "next/link";
import { drawPangolin, HERO_GAP } from "@/brand/pangolin";
import { Art } from "@/components/brand";
import { Hero } from "@/components/landing/hero";
import { Story } from "@/components/landing/story";
import { GlassButton } from "@/components/liquid-glass/glass-button";

const SIZE = { cols: 180, rows: 44 };
const open = drawPangolin({ ...SIZE, missing: [HERO_GAP] });
const whole = drawPangolin(SIZE);

export default function Landing() {
  return (
    <main className="overflow-x-clip bg-haldi">
      <Hero open={open} whole={whole} />

      <section id="how" className="mx-auto max-w-[90rem] px-5 pt-24 sm:px-10 sm:pt-36">
        <h2 className="max-w-[24ch] text-title">One client, one month, and everything that happened to the file</h2>
        <p className="mt-4 max-w-[56ch] text-[1.15rem]">
          Sharma Traders is made up. The messages are the ones True-up writes. The client got a link on WhatsApp and sent files from a phone, with no password.
        </p>
        <Story />
      </section>

      <section className="relative isolate px-5 pt-16 pb-24 sm:px-10 lg:pt-28 lg:pb-32">
        <Art body={whole.body} className="absolute top-0 left-[44vw] -z-10 text-[1.3vw] max-lg:hidden" />
        <div className="mx-auto max-w-[90rem]">
          <p className="max-w-[34ch] text-[1.35rem] leading-snug font-medium">
            Only now does Riya open it. True-up does not file the return or sign it. Riya prepares it, Amit approves it, and the log keeps both names.
          </p>
          <p className="mt-6 max-w-[34ch] text-[1.35rem] leading-snug font-medium">
            The animal is a pangolin. Pull one scale off and the armour has a way in. A GST file without its last eight days has the same problem.
          </p>
          <GlassButton asChild size="lg" material="tinted" className="mt-10 bg-kajal text-chuna"><Link href="/sign-in">Open your firm&apos;s files</Link></GlassButton>
        </div>
      </section>
    </main>
  );
}
