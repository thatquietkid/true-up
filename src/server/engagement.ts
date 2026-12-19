import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { ChecksEngine, CheckResult, Exception, UploadedFile } from "../contracts";
import { AppError } from "./errors";
import type { Db, FileStore } from "./ports";
import { privacyNotice, type Firm } from "./privacy";
import { TEMPLATES, type TemplateItem } from "./templates";
import type { Board, BoardRow, Client, ClientView, Consent, Engagement, Item } from "./types";
import { actor, id, parse, text } from "./validate";

/** Vercel rejects request bodies over 4.5 MB. The storage bucket enforces the same 4 MB. */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

export type Deps = { db: Db; files: FileStore; checks: ChecksEngine; appUrl: () => string; firm: () => Firm; now?: () => Date };
export type IncomingFile = { name: string; mimeType: string; bytes: Uint8Array };

const BAD_LINK = "This link is not valid. Please ask your accountant for a new one.";

const newClient = z.object({
  name: text(120),
  gstin: z.string().trim().toUpperCase().regex(/^[0-9A-Z]{15}$/, "GSTIN must be 15 letters and digits").nullish(),
  contactName: text(120).nullish(),
  whatsapp: z.string().transform((v) => v.replace(/[\s()-]/g, "")).pipe(z.string().regex(/^\+?\d{10,15}$/, "Enter a valid WhatsApp number")).nullish(),
});

const newEngagement = z
  .object({
    clientId: id,
    template: z.enum(["gst_monthly", "itr", "tax_audit"]),
    period: z.string(),
    dueDate: z.iso.date().optional(),
    assignee: text(80),
    reviewer: text(80),
    actor,
  })
  .superRefine((v, ctx) => {
    const monthly = v.template === "gst_monthly";
    if ((monthly ? /^20\d\d-(0[1-9]|1[0-2])$/ : /^20\d\d$/).test(v.period)) return;
    const message = monthly ? "Must look like 2026-11" : "Must be the year the financial year starts, like 2025";
    ctx.addIssue({ code: "custom", path: ["period"], message });
  });

/** Used both to ask for a document again and to confirm one. */
const documentNote = z.object({ engagementId: id, key: text(60), note: text(500), actor });

const agreement = z.object({ person: text(120), noticeVersion: z.string() });

export type Agreement = z.input<typeof agreement>;
export type NewClient = z.input<typeof newClient>;
export type NewEngagement = z.input<typeof newEngagement>;
export type DocumentNote = z.input<typeof documentNote>;

const SEVERITY = { high: "high", med: "medium", low: "low" } as const;
const toRow = (x: Exception) => ({ source: x.source, severity: SEVERITY[x.severity], title: x.note, amount: x.amount });

/** Any fail goes back to the client. A warning alone waits for staff to confirm it. */
export function summarise(results: CheckResult[]): { status: "ok" | "review" | "issue"; note: string | null } {
  const shown = results.filter((r) => r.status !== "pass");
  const status = shown.some((r) => r.status === "fail") ? "issue" : shown.length ? "review" : "ok";
  return { status, note: shown.map((r) => r.message).join("\n") || null };
}

/** The board query names only what is outstanding. Any other required document on the template is in. */
function documentsOf(row: Omit<BoardRow, "documents">): BoardRow["documents"] {
  const items: TemplateItem[] = Object.values(TEMPLATES).find((t) => t.service === row.service)?.items ?? [];
  return items.flatMap(({ key, label, short, required }) => {
    const open = row.outstanding.find((o) => o.key === key);
    return open || required ? [{ label, short, status: open?.status ?? "ok" }] : [];
  });
}

export function engagementService({ db, files, checks, appUrl, firm, now = () => new Date() }: Deps) {
  async function get(engagementId: string): Promise<Engagement> {
    const found = await db.call<Engagement | null>("tu_get_engagement", { p_id: parse(id, engagementId) });
    if (!found) throw new AppError("not_found", "File not found");
    return found;
  }

  async function clientView(token: string): Promise<ClientView> {
    const view = await db.call<(Omit<ClientView, "notice" | "consent"> & { consent: Consent | null }) | null>("tu_client_view", { p_token: token });
    if (!view) throw new AppError("not_found", BAD_LINK);
    const given = hasAgreed(view.consent);
    return { ...view, notice: privacyNotice(firm()), consent: { given, person: given ? view.consent!.person : null, at: given ? view.consent!.at : null } };
  }

  /** Agreeing to an older notice does not count. */
  const hasAgreed = (consent: Consent | null) => consent?.action === "given" && consent.notice_version === privacyNotice(firm()).version;

  async function load(item: Item): Promise<UploadedFile> {
    return { kind: item.kind, name: item.file_name!, mimeType: item.meta!.mime_type, bytes: await files.read(item.file_path!) };
  }

  /** Does nothing unless both registers have passed and have not been compared yet. */
  async function reconcileIfDue(e: Engagement): Promise<Engagement> {
    if (e.recon_state !== "pending") return e;
    const register = e.items.find((i) => i.kind === "purchase_register")!;
    const gstr2b = e.items.find((i) => i.kind === "gstr2b")!;
    const [a, b] = await Promise.all([load(register), load(gstr2b)]);
    const found = await checks.reconcile(a, b);
    return db.call<Engagement>("tu_save_exceptions", {
      p_engagement_id: e.id,
      p_register_hash: register.file_hash,
      p_gstr2b_hash: gstr2b.file_hash,
      p_exceptions: found.filter((x) => x.status === "open").map(toRow),
    });
  }

  async function upload(e: Engagement, key: string, file: IncomingFile, by: "client" | "firm", who: string): Promise<Engagement> {
    // tu_record_upload repeats the first two checks under a lock. Here they avoid storing a file that will be refused.
    const item = e.items.find((i) => i.key === key && (by === "firm" || i.who === "client"));
    if (!item) throw new AppError("not_found", "This document is not on the checklist");
    if (e.status !== "waiting" && e.status !== "ready") throw new AppError("conflict", "Work has started on this file, so uploads are closed");
    if (file.bytes.length === 0) throw new AppError("invalid", "This file is empty. Please choose it again.");
    if (file.bytes.length > MAX_FILE_BYTES) throw new AppError("invalid", "This file is larger than 4 MB. Please send a smaller one.");

    const name = file.name.replace(/[\u0000-\u001f/\\]/g, "_").trim().slice(0, 150) || "file";
    const results = await checks.checkFile({ ...file, name, kind: item.kind }, { start: e.period_start, end: e.period_end });
    const { status, note } = summarise(results);
    const path = `${e.id}/${item.key}/${randomUUID()}`;
    await files.save(path, file.bytes, file.mimeType);

    const saved = await db.call<Engagement>("tu_record_upload", {
      p_engagement_id: e.id,
      p_key: key,
      p_by: by,
      p_status: status,
      p_note: note,
      p_file_name: name,
      p_file_path: path,
      p_file_size: file.bytes.length,
      p_file_hash: createHash("sha256").update(file.bytes).digest("hex"),
      p_meta: { mime_type: file.mimeType, results },
      p_actor: who,
    });
    return tryReconcile(saved);
  }

  /** The document is already saved. If matching fails, the file stays in Waiting with recon_state "pending" until retryReconcile succeeds. */
  async function tryReconcile(e: Engagement): Promise<Engagement> {
    try {
      return await reconcileIfDue(e);
    } catch (error) {
      console.error("Reconciliation failed", { engagementId: e.id, error });
      return e;
    }
  }

  return {
    get,
    clientView,

    listClients: () => db.call<Client[]>("tu_list_clients"),

    async createClient(input: NewClient): Promise<Client> {
      const c = parse(newClient, input);
      return db.call("tu_create_client", {
        p_name: c.name, p_gstin: c.gstin ?? null, p_contact_name: c.contactName ?? null, p_whatsapp: c.whatsapp ?? null,
      });
    },

    async open(input: NewEngagement): Promise<Engagement> {
      const v = parse(newEngagement, input);
      const template = TEMPLATES[v.template];
      const period = template.period(v.period);
      const due = v.dueDate ?? template.dueDate?.(period);
      if (!due) throw new AppError("invalid", "Enter a due date");
      return db.call("tu_open_engagement", {
        p_client_id: v.clientId, p_service: template.service, p_template: v.template,
        p_period_label: period.label, p_period_start: period.start, p_period_end: period.end, p_due_date: due,
        p_assignee: v.assignee, p_reviewer: v.reviewer, p_items: template.items.map(({ short: _, ...item }) => item), p_actor: v.actor,
      });
    },

    /** Every file grouped by status, soonest due first. "Today" is the date in India. */
    async today(): Promise<Board> {
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now());
      const rows = await db.call<Omit<BoardRow, "documents">[]>("tu_today_board", { p_today: today });
      const board: Board = { waiting: [], ready: [], in_prep: [], in_review: [], approved: [] };
      for (const row of rows) board[row.status].push({ ...row, documents: documentsOf(row) });
      return board;
    },

    /** From the private link. The token is the only credential, and only client documents are accepted. */
    async uploadFromClient(token: string, key: string, file: IncomingFile): Promise<ClientView> {
      const e = await db.call<Engagement | null>("tu_get_engagement", { p_token: token });
      if (!e) throw new AppError("not_found", BAD_LINK);
      if (!hasAgreed(e.consent)) throw new AppError("consent_needed", "Please read and accept the privacy notice first");
      await upload(e, key, file, "client", e.client.name);
      return clientView(token);
    },

    /** `noticeVersion` is the one the person was shown. The exact wording is saved with their answer. */
    async giveConsent(token: string, input: Agreement): Promise<ClientView> {
      const v = parse(agreement, input);
      const { notice } = await clientView(token);
      if (v.noticeVersion !== notice.version) throw new AppError("conflict", "The privacy notice has changed. Please read it again.");
      await db.call("tu_give_consent", { p_token: token, p_person: v.person, p_notice: notice });
      return clientView(token);
    },

    /** One step, as easy as agreeing. Does nothing if there is no consent to withdraw. */
    async withdrawConsent(token: string): Promise<ClientView> {
      await clientView(token);
      await db.call("tu_withdraw_consent", { p_token: token });
      return clientView(token);
    },

    async uploadFromFirm(engagementId: string, key: string, file: IncomingFile, who: string): Promise<Engagement> {
      const by = parse(actor, who);
      return upload(await get(engagementId), key, file, "firm", by);
    },

    async retryReconcile(engagementId: string): Promise<Engagement> {
      return reconcileIfDue(await get(engagementId));
    },

    /** Sends the file back to Waiting. The client sees the note next to the document. */
    async requestDocument(input: DocumentNote): Promise<Engagement> {
      const v = parse(documentNote, input);
      return db.call("tu_request_document", { p_engagement_id: v.engagementId, p_key: v.key, p_note: v.note, p_actor: v.actor });
    },

    /** Accepts a document that came with a warning. The note says why it is fine. */
    async confirmDocument(input: DocumentNote): Promise<Engagement> {
      const v = parse(documentNote, input);
      return tryReconcile(await db.call("tu_confirm_document", { p_engagement_id: v.engagementId, p_key: v.key, p_note: v.note, p_actor: v.actor }));
    },

    /** WhatsApp text listing what the client still has to send. Empty when nothing is left for them. Staff send it. */
    async draftNudge(engagementId: string): Promise<string> {
      const e = await get(engagementId);
      const missing = e.items.filter((i) => i.who === "client" && (i.status === "issue" || (i.required && i.status === "missing")));
      return checks.buildNudge(missing.map((i) => i.label), new URL(`/upload/${e.token}`, appUrl()).href);
    },
  };
}
