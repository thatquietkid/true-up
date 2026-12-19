"use client";

import { useState } from "react";
import { confirmDocument, moveEngagement, requestDocument, retryReconcile, settleException, uploadFromFirm } from "@/app/actions";
import { Hide, Scale } from "@/components/brand";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassSlideToConfirm } from "@/components/liquid-glass/glass-slide-to-confirm";
import { toast } from "@/components/liquid-glass/glass-toast";
import { FilePick } from "@/components/file-pick";
import { AskDialog, MAIN, useAct } from "@/components/staff";
import { shortName } from "@/server/templates";
import { rupees, shortDate, when } from "@/lib/format";
import type { Staff } from "@/server/staff";
import type { Engagement, EngagementStatus, Item, ReviewException } from "@/server/types";
import { useRouter } from "next/navigation";

const STATUS: Record<EngagementStatus, string> = {
  waiting: "Waiting on client", ready: "Ready to start", in_prep: "In prep", in_review: "In review", approved: "Approved",
};
const ITEM: Record<Item["status"], string> = { missing: "Not sent yet", issue: "Client needs to fix this", review: "Needs your look", ok: "In and checked" };

type Ask =
  | { kind: "confirm" | "request"; item: Item }
  | { kind: "resolved" | "accepted" | "open"; exception: ReviewException }
  | { kind: "send_back" };

export function FileView({ file, role, me, header }: { file: Engagement; role: Staff["role"]; me: string; header: React.ReactNode }) {
  const { act, pending } = useAct();
  const router = useRouter();
  const [ask, setAsk] = useState<Ask | null>(null);
  const openOnes = file.exceptions.filter((x) => x.status === "open");
  const settled = file.exceptions.filter((x) => x.status !== "open");
  const uploads = file.status === "waiting" || file.status === "ready";
  const canRequest = uploads || file.status === "in_prep";
  const sameName = file.prepared_by?.trim().toLowerCase() === me.trim().toLowerCase();

  const dialog = ask && describe(ask);
  function submit(note: string) {
    if (!ask) return;
    const close = () => setAsk(null);
    const engagementId = file.id;
    if (ask.kind === "send_back") act(() => moveEngagement({ engagementId, action: "send_back", note }), "Sent back to prep", close);
    else if ("item" in ask) {
      const input = { engagementId, key: ask.item.key, note };
      if (ask.kind === "confirm") act(() => confirmDocument(input), `${ask.item.label} confirmed`, close);
      else act(() => requestDocument(input), `Asked for ${ask.item.label} again`, close);
    } else act(() => settleException({ exceptionId: ask.exception.id, decision: ask.kind, note }), ask.kind === "open" ? "Reopened" : "Settled", close);
  }

  return (
    <main className="min-h-dvh">
      <div className="bg-haldi pb-8">
        {header}
        <div className="mx-auto flex max-w-[82rem] flex-wrap items-end justify-between gap-x-10 gap-y-6 px-5 pt-10 sm:px-10">
          <div>
            <h1 className="text-title">{file.client.name}</h1>
            <p className="mt-1 text-lg">{file.service}, {file.period_label}. Due {shortDate(file.due_date)}.</p>
            <p className="mt-1 font-display text-xl font-bold">{STATUS[file.status]}</p>
            <Hide documents={file.items.filter((i) => i.required || i.status !== "missing").map((i) => ({ label: i.label, short: shortName(i), status: i.status }))} className="mt-5 w-[min(30rem,88vw)]" />
          </div>

          <div key={file.status} className="w-full max-w-[21rem] space-y-3">
            {file.status === "ready" && (
              <GlassButton size="lg" material="tinted" className={`w-full ${MAIN}`} disabled={pending}
                onClick={() => act(() => moveEngagement({ engagementId: file.id, action: "start" }), "Prep started")}>Start prep</GlassButton>
            )}
            {file.status === "in_prep" && <>
              <GlassButton size="lg" material="tinted" className={`w-full ${MAIN}`} disabled={pending || openOnes.length > 0}
                onClick={() => act(() => moveEngagement({ engagementId: file.id, action: "submit" }), "Sent for review")}>Send for review</GlassButton>
              {openOnes.length > 0 && <p>Settle {openOnes.length === 1 ? "the last open difference" : `the ${openOnes.length} open differences`} first.</p>}
            </>}
            {file.status === "in_review" && (role !== "senior" ? <p className="font-medium">Waiting for {file.reviewer ?? "a senior"} to review.</p>
              : sameName ? <p className="font-medium">You prepared this file, so another senior has to approve it.</p>
              : <>
                <GlassSlideToConfirm shimmer={false} fillClassName="bg-neem text-white" pendingLabel="Approving" successLabel="Approved" errorLabel="Not approved. Slide to try again"
                  onConfirm={async () => {
                    const result = await moveEngagement({ engagementId: file.id, action: "approve" });
                    if (!result.ok) { toast.error(result.message); throw new Error(result.message); }
                    setTimeout(() => router.refresh(), 900);
                  }}>Slide to approve</GlassSlideToConfirm>
                <GlassButton className="w-full" tint={0.3} disabled={pending} onClick={() => setAsk({ kind: "send_back" })}>Send back to prep</GlassButton>
              </>)}
            {file.status === "approved" && <p className="font-medium">Approved by {file.approved_by} on {when(file.approved_at!)}.</p>}
          </div>
        </div>
      </div>

      {file.consent?.action === "withdrawn" && (
        <p role="alert" className="bg-kumkum px-5 py-4 text-lg font-semibold text-white sm:px-10">
          {file.consent.person} withdrew consent on {when(file.consent.at)}. Stop using their documents, and delete any the law does not require you to keep.
        </p>
      )}

      <div className="mx-auto grid max-w-[82rem] gap-x-16 gap-y-14 px-5 py-12 sm:px-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="space-y-14">
          <section>
            <h2 className="text-heading">Documents</h2>
            <ul className="mt-3 divide-y divide-kajal/25 border-y border-kajal/25">
              {file.items.map((item) => (
                <li key={item.id} className="flex flex-wrap items-start gap-x-4 gap-y-3 py-4">
                  <Scale state={item.status} className="mt-0.5 h-9" />
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="text-lg font-semibold">{item.label}{!item.required && <span className="font-normal text-kajal-soft">, optional</span>}</p>
                    <p className={item.status === "issue" ? "font-semibold text-kumkum-ink" : "text-kajal-soft"}>
                      {item.status === "missing" && item.who === "firm" ? "Your firm adds this one" : ITEM[item.status]}
                      {item.file_name && <span className="text-kajal-soft break-all">, {item.file_name}</span>}
                    </p>
                    {item.note && item.status !== "ok" && <p className="mt-1 whitespace-pre-line">{item.note}</p>}
                  </div>
                  <div key={item.status} className="flex flex-wrap gap-2">
                    {item.status === "review" && uploads && <GlassButton size="sm" material="tinted" className={MAIN} onClick={() => setAsk({ kind: "confirm", item })}>Confirm</GlassButton>}
                    {item.status !== "missing" && item.status !== "issue" && canRequest && (
                      <GlassButton size="sm" material="tinted" className="bg-haldi-pale text-kajal" onClick={() => setAsk({ kind: "request", item })}>Ask again</GlassButton>
                    )}
                    {uploads && (
                      <FilePick label={`${item.status === "missing" ? "Add" : "Replace"} ${item.label}`} disabled={pending}
                        onPick={(form) => act(() => uploadFromFirm(file.id, item.key, form), `${item.label} added`)}>{item.status === "missing" ? "Add file" : "Replace"}</FilePick>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {file.recon_state === "pending" && (
              <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl bg-haldi-pale p-4">
                <p className="flex-1">The purchase register has not been matched with GSTR-2B yet.</p>
                <GlassButton size="sm" material="tinted" className={MAIN} disabled={pending} onClick={() => act(() => retryReconcile(file.id))}>Match now</GlassButton>
              </div>
            )}
          </section>

          {file.exceptions.length > 0 && (
            <section>
              <h2 className="text-heading">Differences with GSTR-2B</h2>
              {file.status === "ready" && <p className="mt-1 text-kajal-soft">Start prep to settle these.</p>}
              <ul className="mt-3 divide-y divide-kajal/25 border-y border-kajal/25">
                {[...openOnes, ...settled].map((x) => (
                  <li key={x.id} className="flex flex-wrap items-start gap-x-6 gap-y-3 py-4">
                    <div className="min-w-0 flex-1 basis-72">
                      <p className={`break-words ${x.status === "open" ? "font-semibold" : "text-kajal-soft"}`}>{x.title}</p>
                      {x.status !== "open" && <p className="mt-1 font-semibold text-neem-ink">{x.status === "resolved" ? "Fixed" : "Accepted"} by {x.resolved_by}: {x.resolution_note}</p>}
                    </div>
                    <p className="w-28 font-display text-lg font-semibold sm:text-right">{x.amount === null ? "" : rupees(x.amount)}</p>
                    {/* The key gives each state its own buttons: the glass keeps its first colour. */}
                    {file.status === "in_prep" && (
                      <div key={x.status} className="flex gap-2">
                        {x.status === "open" ? <>
                          <GlassButton size="sm" material="tinted" className={MAIN} onClick={() => setAsk({ kind: "resolved", exception: x })}>Fixed</GlassButton>
                          <GlassButton size="sm" material="tinted" className="bg-haldi-pale text-kajal" onClick={() => setAsk({ kind: "accepted", exception: x })}>Accept</GlassButton>
                        </> : <GlassButton size="sm" material="tinted" className="bg-haldi-pale text-kajal" onClick={() => setAsk({ kind: "open", exception: x })}>Reopen</GlassButton>}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="self-start rounded-3xl bg-kajal p-6 text-chuna">
          <h2 className="text-heading text-haldi">What happened</h2>
          <ol className="mt-4 space-y-4">
            {file.events.map((v) => (
              <li key={v.id}>
                <p className="leading-snug break-words">{v.message}</p>
                <p className="text-sm text-haldi-pale">{v.actor}, {when(v.created_at)}</p>
              </li>
            ))}
          </ol>
        </aside>
      </div>

      {dialog && <AskDialog key={dialog.title} open onClose={() => setAsk(null)} pending={pending} onSubmit={submit} {...dialog} />}
    </main>
  );
}

function describe(ask: Ask) {
  switch (ask.kind) {
    case "confirm": return { title: `Confirm the ${ask.item.label.toLowerCase()}?`, hint: ask.item.note ?? undefined, label: "Why is it fine?", confirm: "Confirm" };
    case "request": return { title: `Ask for the ${ask.item.label.toLowerCase()} again?`, hint: "The file goes back to waiting. The client sees your words.", label: "What should they send?", confirm: "Ask again" };
    case "resolved": return { title: "How was this fixed?", hint: ask.exception.title, label: "What was done", confirm: "Mark fixed" };
    case "accepted": return { title: "Accept this difference?", hint: ask.exception.title, label: "Why it can stay", confirm: "Accept" };
    case "open": return { title: "Reopen this difference?", hint: ask.exception.title, label: "Why", confirm: "Reopen" };
    case "send_back": return { title: "Send back to prep?", hint: undefined, label: "What needs to change", confirm: "Send back" };
  }
}
