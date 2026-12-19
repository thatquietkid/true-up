import { Logo } from "@/components/brand";
import { Cta } from "./cta";

const WRAP = "mx-auto max-w-[82rem] px-5 sm:px-10";

const CHECKS = [
  { doc: "Bank statement", looks: "It covers the whole month, and the running balance never jumps.", why: "A jump usually means a page is missing." },
  { doc: "Purchase register", looks: "Every GST number is typed correctly, and no bill is entered twice.", why: "Both lead to a wrong tax credit." },
  { doc: "GSTR-2B", looks: "Each purchase bill is also on the GST portal, for the same amount.", why: "If it is not, the tax credit is at risk." },
  { doc: "MSME supplier list", looks: "Every Udyam number is in the right format.", why: "A tax audit asks which suppliers are MSMEs." },
];

export function Checks() {
  return (
    <section id="checks" className="border-y border-line bg-white">
      <div className={`${WRAP} later py-20 sm:py-28`}>
        <h2 className="rise max-w-[22ch] text-title">What True-up looks for in each document</h2>
        <dl className="mt-12">
          {CHECKS.map((c) => (
            <div key={c.doc} className="rise grid gap-x-10 gap-y-1 border-t border-line py-6 md:grid-cols-[14rem_minmax(0,1.4fr)_minmax(0,1fr)]">
              <dt className="font-display text-xl font-semibold">{c.doc}</dt>
              <dd className="text-[1.1rem]">{c.looks}</dd>
              <dd className="text-ink-soft">{c.why}</dd>
            </div>
          ))}
        </dl>
        <p className="rise mt-6 max-w-[62ch] text-ink-soft">Other papers, such as sales registers and Form 16, are collected and kept with the file. Your staff check those themselves.</p>
      </div>
    </section>
  );
}

const RULES = [
  { title: "Consent before any upload", text: "Clients read a short privacy notice and agree by name before they can send anything. It is written around India's data protection law, the DPDP Act and Rules." },
  { title: "Easy to withdraw", text: "One press on the same link. Uploads stop and your board tells staff to stop using the documents." },
  { title: "Two people on every file", text: "The person who prepared a file cannot approve it. Only a senior can." },
  { title: "A log nobody can edit", text: "Every upload, decision and approval is kept with a name and a time. The app can add to the log but never change it." },
  { title: "Records kept in Mumbai", text: "Client files and the database are stored in India." },
  { title: "Private by default", text: "Each client sees only their own list. Staff notes and tax differences never appear on it." },
];

export function Compliance() {
  return (
    <section id="compliance">
      <div className={`${WRAP} later grid gap-x-16 gap-y-12 py-20 sm:py-28 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]`}>
        <div className="lg:sticky lg:top-16 lg:self-start">
          <h2 className="rise max-w-[16ch] text-title">Compliance is part of the workflow</h2>
          <p className="rise mt-4 max-w-[40ch] text-[1.1rem] text-ink-soft">True-up never files a return and never signs anything. Your firm stays in charge, with a record of who did what.</p>
          <p className="rise mt-4 max-w-[40ch] text-ink-soft">It helps you meet your duties. It is not legal advice or a certificate.</p>
        </div>
        <ul className="grid gap-x-10 gap-y-10 sm:grid-cols-2">
          {RULES.map((r) => (
            <li key={r.title} className="rise border-t-2 border-pine pt-4">
              <h3 className="text-xl">{r.title}</h3>
              <p className="mt-1.5 text-ink-soft">{r.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Footer() {
  const link = "underline-offset-4 hover:underline";
  return (
    <footer className="ground-pine">
      <div className={WRAP}>
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-8 py-16 sm:py-24">
          <h2 className="rise max-w-[18ch] text-title">Know which files are complete before the day starts</h2>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <Cta href="/sign-in" className="bg-white text-pine">Open your firm&apos;s board</Cta>
            <a href="#top" className="font-semibold underline decoration-mint decoration-2 underline-offset-4">Check a sample statement</a>
          </div>
        </div>
        <div className="grid gap-10 border-t border-white/20 py-10 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-16">
          <div>
            <Logo />
            <p className="mt-4 max-w-[38ch] text-white/75">Checks the documents clients send to accounting firms, before work starts.</p>
          </div>
          <nav aria-label="Page sections">
            <p className="font-semibold">On this page</p>
            <ul className="mt-3 space-y-2 text-white/80">
              <li><a className={link} href="#how">How it works</a></li>
              <li><a className={link} href="#checks">What it checks</a></li>
              <li><a className={link} href="#compliance">Compliance</a></li>
            </ul>
          </nav>
          <div className="max-w-[17rem]">
            <p className="font-semibold">Are you a client?</p>
            <p className="mt-3 text-white/80">Use the link your accountant sent you on WhatsApp. You do not need an account.</p>
          </div>
        </div>
        <p className="border-t border-white/20 py-6 text-sm text-white/70">Built for the Road to YC hackathon, December 2026. The clients and bills on this page are made up.</p>
      </div>
    </footer>
  );
}
