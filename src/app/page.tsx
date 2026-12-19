import { Demo } from "@/components/landing/demo";
import { Hero } from "@/components/landing/hero";
import { Checks, Compliance, Footer } from "@/components/landing/sections";

export default function Landing() {
  return (
    <main id="top">
      <Hero />

      <section className="border-b border-line bg-white">
        <p className="rise mx-auto max-w-[82rem] px-5 py-16 font-display text-[clamp(1.5rem,1.1rem+1.7vw,2.5rem)] leading-tight font-medium tracking-tight text-balance sm:px-10 sm:py-24">
          A true-up is the accountant&apos;s word for making two sets of records agree. We do it to your client&apos;s documents <span className="whitespace-nowrap">as they arrive</span>, so your team never finds the gap halfway through a return.
        </p>
      </section>

      <section id="how" className="mx-auto max-w-[82rem] px-5 py-20 sm:px-10 sm:py-28">
        <h2 className="rise max-w-[24ch] text-title">Your client fixes the problem before your team opens the file</h2>
        <p className="rise mt-4 max-w-[52ch] text-[1.15rem] text-ink-soft">Watch one GST return go from a missing document to ready. The phone is your client&apos;s. The board is yours.</p>
        <Demo />
      </section>

      <Checks />
      <Compliance />
      <Footer />
    </main>
  );
}
