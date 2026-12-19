"use client";

import { useState, useTransition } from "react";
import { clientPage, giveConsent, uploadFromClient, withdrawConsent, type Result } from "@/app/actions";
import { Hide, Logo } from "@/components/brand";
import { shortName } from "@/server/templates";
import { FilePick } from "@/components/file-pick";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { toast } from "@/components/liquid-glass/glass-toast";
import { shortDate, when } from "@/lib/format";
import type { ClientView } from "@/server/types";

const MAIN = "bg-kajal text-chuna";
const SAY = { missing: "Not sent yet", issue: "Please fix and send again", review: "Received. Your accountant is checking one thing.", ok: "Done" } as const;

export function UploadView({ token, first }: { token: string; first: ClientView }) {
  const [page, setPage] = useState(first);
  const [sending, setSending] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (work: () => Promise<Result<ClientView>>, done?: (page: ClientView) => void) =>
    start(async () => {
      const result = await work().catch(() => null);
      if (result?.ok) { setPage(result.data); done?.(result.data); }
      else {
        toast.error(result?.message ?? "It did not go through. Check your connection and try again.");
        // The notice or the file may have changed since this page opened.
        if (result && result.code !== "invalid") { const fresh = await clientPage(token).catch(() => null); if (fresh?.ok) setPage(fresh.data); }
      }
      setSending(null);
    });

  const needed = page.items.filter((i) => i.required || i.status !== "missing");
  const left = needed.filter((i) => i.status === "missing" || i.status === "issue").length;

  return (
    <main className="min-h-dvh pb-16">
      <div className="bg-haldi px-5 pt-5 pb-8 sm:px-10">
        <div className="mx-auto max-w-[40rem]">
          <Logo />
          <h1 className="mt-10 text-title">
            {!page.consent.given ? `Documents for ${page.client_name}` : left ? `${left} ${left === 1 ? "document" : "documents"} left to send` : "All your documents are in"}
          </h1>
          <p className="mt-2 text-lg">{page.service}, {page.period_label}. Needed before {shortDate(page.due_date)}.</p>
          {page.consent.given && <Hide documents={needed.map((i) => ({ label: i.label, short: shortName(i), status: i.status }))} className="mt-6 max-w-[26rem]" />}
        </div>
      </div>

      <div className="mx-auto max-w-[40rem] px-5 pt-8 sm:px-10">
        {!page.consent.given ? <Notice page={page} pending={pending} onAgree={(person) => run(() => giveConsent(token, { person, noticeVersion: page.notice.version }))} /> : <>
          {!page.uploads_open && <p className="mb-6 rounded-xl bg-haldi-pale p-4">Your accountant has started work, so this list is closed. Message them if you need to change something.</p>}
          <ul className="divide-y divide-kajal/25 border-y border-kajal/25">
            {page.items.map((item) => (
              <li key={item.key} className="py-5">
                <div className="flex items-start gap-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-heading">{item.label}</h2>
                    {!item.required && item.status === "missing" && <p className="text-kajal-soft">Only if you have it</p>}
                    <p aria-live="polite" className={`font-medium ${item.status === "issue" ? "text-kumkum-ink" : item.status === "ok" ? "text-neem-ink" : "text-kajal-soft"}`}>
                      {sending === item.key ? "Sending and checking" : SAY[item.status]}
                    </p>
                    {item.note && item.status !== "ok" && <p className="mt-1 text-lg leading-snug whitespace-pre-line">{item.note}</p>}
                    {item.status === "missing" && item.hint && <p className="mt-1 text-kajal-soft">{item.hint}</p>}
                    {item.file_name && <p className="mt-1 text-sm break-all text-kajal-soft">You sent {item.file_name}</p>}
                  </div>
                </div>
                {page.uploads_open && (
                  <div key={item.status} className="mt-4">
                    <FilePick size="lg" label={`Choose file for ${item.label}`} disabled={pending} className={`w-full ${item.status === "missing" || item.status === "issue" ? MAIN : "bg-haldi-pale text-kajal"}`}
                      onPick={(form) => { setSending(item.key); run(() => uploadFromClient(token, item.key, form)); }}>
                      {sending === item.key ? "Sending" : item.status === "missing" ? "Choose file" : "Send a different file"}
                    </FilePick>
                  </div>
                )}
              </li>
            ))}
          </ul>

          <section className="mt-12 text-kajal-soft">
            <p>{page.consent.person} agreed to the privacy notice on {when(page.consent.at!)}.</p>
            <details className="mt-2"><summary className="cursor-pointer font-semibold text-kajal">Read the notice</summary><div className="mt-3"><NoticeText page={page} /></div></details>
            <GlassButton className="mt-5 bg-haldi-pale text-kajal" material="tinted" disabled={pending}
              onClick={() => run(() => withdrawConsent(token), () => toast("Consent withdrawn. Your accountant has been told."))}>Withdraw consent</GlassButton>
          </section>
        </>}
      </div>
    </main>
  );
}

function NoticeText({ page: { notice } }: { page: ClientView }) {
  return (
    <div className="space-y-4">
      <div><p className="font-semibold text-kajal">What we collect</p><ul className="mt-1 list-disc space-y-1 pl-5">{notice.data.map((d) => <li key={d}>{d}</li>)}</ul></div>
      <div><p className="font-semibold text-kajal">Why</p><p>{notice.purpose}</p></div>
      <div><p className="font-semibold text-kajal">Changing your mind</p><p>{notice.withdraw}</p></div>
      <div><p className="font-semibold text-kajal">Your rights</p><p>{notice.rights}</p><p className="mt-1">{notice.complain}</p></div>
    </div>
  );
}

function Notice({ page, pending, onAgree }: { page: ClientView; pending: boolean; onAgree: (person: string) => void }) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); onAgree(String(new FormData(e.currentTarget).get("person"))); }}>
      <h2 className="text-heading">{page.notice.title}</h2>
      <div className="mt-4"><NoticeText page={page} /></div>
      <label className="mt-8 flex flex-col gap-1.5 font-semibold">Your full name
        <input name="person" required maxLength={120} autoComplete="name" className="field font-normal" />
      </label>
      <GlassButton type="submit" size="lg" material="tinted" className={`mt-4 w-full ${MAIN}`} disabled={pending}>I agree, show me the list</GlassButton>
    </form>
  );
}
