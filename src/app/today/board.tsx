"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient, draftNudge, moveEngagement, openEngagement } from "@/app/actions";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassDialog, GlassDialogContent, GlassDialogDescription, GlassDialogTitle } from "@/components/liquid-glass/glass-dialog";
import { GlassTabs } from "@/components/liquid-glass/glass-tabs";
import { toast } from "@/components/liquid-glass/glass-toast";
import { Armour, type ScaleState } from "@/components/brand";
import { MAIN, useAct } from "@/components/staff";
import { due, rupees } from "@/lib/format";
import type { Board, BoardRow, EngagementStatus } from "@/server/types";

/** In the order a working day needs them: what can be started comes first. */
const GROUPS: { status: EngagementStatus; tab: string; title: string; empty: string }[] = [
  { status: "ready", tab: "Ready", title: "Ready to start", empty: "Nothing is ready yet. Files move here by themselves once every document passes." },
  { status: "waiting", tab: "Waiting", title: "Waiting on client", empty: "No client owes you anything." },
  { status: "in_prep", tab: "In prep", title: "In prep", empty: "Nobody is preparing a file right now." },
  { status: "in_review", tab: "In review", title: "In review", empty: "Nothing is waiting for a senior." },
  { status: "approved", tab: "Approved", title: "Approved", empty: "No files approved yet." },
];
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function scales(row: BoardRow): { label: string; state: ScaleState }[] {
  const open = row.outstanding.map((o) => ({ label: o.label, state: o.status as ScaleState }));
  const done = Array.from({ length: row.items_ok }, (_, i) => ({ label: `Document ${i + 1}`, state: "ok" as const }));
  return [...done, ...open];
}

/** The one thing to know about this file. */
function note(row: BoardRow): string {
  if (row.consent === "withdrawn") return "Client withdrew consent. Stop using their documents.";
  if (row.status === "waiting") {
    if (row.recon_state === "pending" && !row.outstanding.length) return "GSTR-2B match has not finished. Open the file to run it again.";
    if (row.items_ok === 0 && row.outstanding.every((o) => o.status === "missing")) return "Nothing sent yet";
    const firm = row.outstanding.filter((o) => o.status === "review" || o.who === "firm");
    if (firm.length === row.outstanding.length) return `Your turn: ${firm.map((o) => o.label).join(", ")}`;
    return `Needs ${row.outstanding.map((o) => o.label).join(", ")}`;
  }
  if (row.open_exceptions) return `${count(row.open_exceptions, "difference", "differences")} to settle, ${rupees(row.open_amount)}`;
  return row.status === "in_review" ? `With ${row.reviewer}` : row.status === "approved" ? "Finished" : "Nothing to settle";
}

export function TodayBoard({ board, clients, me, header, art }: {
  board: Board; clients: { id: string; name: string }[]; me: string; header: React.ReactNode; art: React.ReactNode;
}) {
  const [tab, setTab] = useState<EngagementStatus | "all">("all");
  const [opening, setOpening] = useState(false);
  const [nudge, setNudge] = useState<{ row: BoardRow; text: string } | null>(null);
  const { act, pending } = useAct();
  const [ready, waiting] = [board.ready.length, board.waiting.length];
  const shown = GROUPS.filter((g) => (tab === "all" ? board[g.status].length > 0 : g.status === tab));

  return (
    <>
      <div className="relative isolate overflow-hidden bg-haldi pb-6">
        {art}
        {header}
        <div className="mx-auto max-w-[82rem] px-5 pt-12 sm:px-10">
          <h1 className="max-w-[20ch] text-title">
            {ready ? `${count(ready, "file is", "files are")} ready to start.` : "No file is ready to start yet."}{" "}
            {waiting ? `${count(waiting, "is", "are")} waiting on clients.` : ""}
          </h1>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
            <div className="-mx-5 max-w-[100vw] overflow-x-auto px-5 py-2 sm:mx-0 sm:px-0">
              <GlassTabs aria-label="Show files" size="md" className="[&_[role=radio]]:!text-kajal" value={tab} onValueChange={(v) => setTab(v as typeof tab)}
                options={[{ value: "all", label: "All" }, ...GROUPS.map((g) => ({ value: g.status, label: `${g.tab} ${board[g.status].length}` }))]} />
            </div>
            <GlassButton material="tinted" className={MAIN} onClick={() => setOpening(true)}>Open a file</GlassButton>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[82rem] space-y-12 px-5 py-10 sm:px-10">
        {shown.length === 0 && <p className="max-w-[46ch] text-lg">No files yet. Open one for a client and True-up will give you a link to send them.</p>}
        {shown.map((g) => (
          <section key={g.status}>
            <h2 className="text-heading">{g.title}</h2>
            {board[g.status].length === 0 ? <p className="mt-2 text-kajal-soft">{g.empty}</p> : (
              <ul className="mt-3 divide-y divide-patra border-y border-patra">
                {board[g.status].map((row) => (
                  <li key={row.id} className="grid items-center gap-x-6 gap-y-2 py-4 md:grid-cols-[minmax(0,15rem)_auto_minmax(0,1fr)_auto]">
                    <div>
                      <Link href={`/files/${row.id}`} className="font-display text-xl font-semibold underline-offset-4 hover:underline">{row.client_name}</Link>
                      <p className="text-kajal-soft">{row.service}, {row.period_label}</p>
                    </div>
                    <Armour items={scales(row)} className="h-9" />
                    <div>
                      <p className={row.consent === "withdrawn" ? "font-semibold text-kumkum" : "font-medium"}>{note(row)}</p>
                      {row.status !== "approved" && <p className={row.days_left < 0 ? "font-semibold text-kumkum" : "text-kajal-soft"}>{due(row.days_left)}</p>}
                    </div>
                    <div className="flex gap-2 md:justify-self-end">
                      {row.status === "ready" && (
                        <GlassButton material="tinted" className={MAIN} disabled={pending}
                          onClick={() => act(() => moveEngagement({ engagementId: row.id, action: "start" }), `Started ${row.client_name}`)}>Start prep</GlassButton>
                      )}
                      {row.status === "waiting" && row.outstanding.some((o) => o.who === "client" && o.status !== "review") && (
                        <GlassButton material="tinted" className="bg-haldi text-kajal" disabled={pending}
                          onClick={() => act(() => draftNudge(row.id), undefined, (text) => setNudge({ row, text }))}>Write reminder</GlassButton>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <GlassDialog open={nudge !== null} onOpenChange={(next) => !next && setNudge(null)}>
        <GlassDialogContent>
          <GlassDialogTitle>Reminder for {nudge?.row.client_name}</GlassDialogTitle>
          <GlassDialogDescription>It lists only what is missing. You send it yourself.</GlassDialogDescription>
          <p className="max-h-[40vh] overflow-y-auto rounded-2xl bg-neem-pale p-4 break-words whitespace-pre-line text-kajal">{nudge?.text}</p>
          <div className="flex flex-wrap justify-end gap-2 pb-2">
            <GlassButton onClick={() => setNudge(null)}>Close</GlassButton>
            {nudge?.row.whatsapp && (
              <GlassButton asChild><a target="_blank" rel="noreferrer" href={`https://wa.me/${nudge.row.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(nudge.text)}`}>Open WhatsApp</a></GlassButton>
            )}
            <GlassButton material="tinted" className={MAIN}
              onClick={() => navigator.clipboard.writeText(nudge!.text).then(() => { toast.success("Reminder copied"); setNudge(null); }, () => toast.error("Could not copy. Select the text and copy it."))}>Copy reminder</GlassButton>
          </div>
        </GlassDialogContent>
      </GlassDialog>

      <OpenFile open={opening} onClose={() => setOpening(false)} clients={clients} me={me} />
    </>
  );
}

function OpenFile({ open, onClose, clients, me }: { open: boolean; onClose: () => void; clients: { id: string; name: string }[]; me: string }) {
  const router = useRouter();
  const { act, pending } = useAct();
  const [client, setClient] = useState("");
  const [template, setTemplate] = useState<"gst_monthly" | "itr" | "tax_audit">("gst_monthly");
  const monthly = template === "gst_monthly";
  const isNew = client === "new" || clients.length === 0;

  function submit(form: FormData) {
    const text = (k: string) => String(form.get(k) ?? "").trim();
    act(async () => {
      let clientId = client;
      if (isNew) {
        const made = await createClient({ name: text("name"), whatsapp: text("whatsapp") || null });
        if (!made.ok) return made;
        clientId = made.data.id;
        // If opening the file fails, the next try uses this client instead of adding it twice.
        setClient(clientId);
        router.refresh();
      }
      return openEngagement({
        clientId, template, period: text("period"), dueDate: text("dueDate") || undefined, assignee: text("assignee"), reviewer: text("reviewer"),
      });
    }, "File opened", (file) => { onClose(); router.push(`/files/${file.id}`); });
  }

  return (
    <GlassDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <GlassDialogContent>
        <GlassDialogTitle>Open a File</GlassDialogTitle>
        <form className="flex min-h-0 flex-col gap-4" onSubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget)); }}>
          <div className="-mx-1 grid max-h-[60vh] min-h-0 gap-3 overflow-y-auto px-1 font-medium">
            {clients.length > 0 && (
              <label>Client
                <select aria-label="Client" required value={client} onChange={(e) => setClient(e.target.value)} className="field font-normal">
                  <option value="" disabled>Choose a client</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  <option value="new">Add a new client</option>
                </select>
              </label>
            )}
            {isNew && <>
              <label>Client name<input name="name" required maxLength={120} className="field font-normal" /></label>
              <label>WhatsApp number, if you have it<input name="whatsapp" type="tel" className="field font-normal" /></label>
            </>}
            <label>Work
              <select aria-label="Work" value={template} onChange={(e) => setTemplate(e.target.value as typeof template)} className="field font-normal">
                <option value="gst_monthly">GST monthly return</option><option value="itr">Income tax return</option><option value="tax_audit">Tax audit</option>
              </select>
            </label>
            <label key={template}>{monthly ? "Month" : "Financial year starting April"}
              <input name="period" required type={monthly ? "month" : "number"} min={monthly ? undefined : 2000} max={monthly ? undefined : 2099} className="field font-normal" />
            </label>
            <label>{monthly ? "Due date, if it is not the 20th of the next month" : "Due date"}<input name="dueDate" type="date" required={!monthly} className="field font-normal" /></label>
            <label>Prepared by<input name="assignee" required maxLength={80} defaultValue={me} className="field font-normal" /></label>
            <label>Reviewed by<input name="reviewer" required maxLength={80} className="field font-normal" /></label>
          </div>
          <div className="flex justify-end gap-2 pb-2">
            <GlassButton type="button" onClick={onClose}>Cancel</GlassButton>
            <GlassButton type="submit" material="tinted" className={MAIN} disabled={pending}>{pending ? "Opening" : "Open file"}</GlassButton>
          </div>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
