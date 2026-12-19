import type { CheckResult, DocKind } from "../contracts";
import type { PrivacyNotice } from "./privacy";

export type EngagementStatus = "waiting" | "ready" | "in_prep" | "in_review" | "approved";
/** issue: the client must fix it. review: it came with a warning and staff must confirm it. */
export type ItemStatus = "missing" | "issue" | "review" | "ok";

export type Client = {
  id: string; name: string; gstin: string | null; contact_name: string | null; whatsapp: string | null; created_at: string;
};

export type Item = {
  id: string; engagement_id: string; key: string; label: string; hint: string | null; kind: DocKind; required: boolean;
  who: "client" | "firm"; status: ItemStatus; note: string | null; file_name: string | null; file_path: string | null;
  file_size: number | null; file_hash: string | null; meta: { mime_type: string; results: CheckResult[] } | null;
  uploaded_at: string | null; sort: number;
};

export type ReviewException = {
  id: string; engagement_id: string; source: string; severity: "high" | "medium" | "low"; title: string; detail: string | null;
  amount: number | null; status: "open" | "resolved" | "accepted"; resolution_note: string | null;
  resolved_by: string | null; resolved_at: string | null; created_at: string;
};

export type ActivityEvent = { id: number; engagement_id: string; actor: string; kind: string; message: string; created_at: string };

/** The newest answer. A withdrawal means staff must stop using the client's documents. */
export type Consent = { action: "given" | "withdrawn"; person: string; notice_version: string; at: string };

export type Engagement = {
  id: string; client_id: string; service: string; template: string; period_label: string; period_start: string; period_end: string;
  due_date: string; status: EngagementStatus; token: string; assignee: string | null; reviewer: string | null;
  prepared_by: string | null; approved_by: string | null; approved_at: string | null; created_at: string;
  recon_state: "none" | "pending" | "done";
  consent: Consent | null;
  client: Client; items: Item[]; exceptions: ReviewException[]; events: ActivityEvent[];
};

export type ClientView = {
  client_name: string; service: string; period_label: string; due_date: string; uploads_open: boolean;
  /** Show `notice` and ask for agreement while `given` is false. */
  notice: PrivacyNotice;
  consent: { given: boolean; person: string | null; at: string | null };
  items: Pick<Item, "key" | "label" | "hint" | "required" | "status" | "note" | "file_name" | "uploaded_at">[];
};

export type BoardRow = {
  id: string; token: string; client_name: string; whatsapp: string | null; service: string; period_label: string;
  due_date: string; days_left: number; status: EngagementStatus; assignee: string | null; reviewer: string | null;
  recon_state: Engagement["recon_state"]; consent: Consent["action"] | "none"; items_total: number; items_ok: number;
  outstanding: Pick<Item, "key" | "label" | "who" | "status" | "note">[];
  open_exceptions: number; open_amount: number;
  /** Every document that counts, in checklist order. */
  documents: { label: string; short: string; status: ItemStatus }[];
};

export type Board = Record<EngagementStatus, BoardRow[]>;
