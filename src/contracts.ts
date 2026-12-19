// The shapes both sides share. Return types are exactly those in docs/CONTRACTS.md.

export type CheckResult = {
  check: string;
  status: "pass" | "fail" | "warn";
  message: string;
  details?: Record<string, unknown>;
};

export type Exception = {
  source: "gstr2b" | "bank" | "register";
  severity: "high" | "med" | "low";
  amount: number;
  status: "open" | "resolved";
  note: string;
};

export type DocKind = "bank_statement" | "purchase_register" | "sales_register" | "gstr2b" | "msme_list" | "other";

export type UploadedFile = { kind: DocKind; name: string; mimeType: string; bytes: Uint8Array };

/** Inclusive ISO dates, for example 2026-11-01 to 2026-11-30. */
export type Period = { start: string; end: string };

export type ChecksEngine = {
  checkFile(file: UploadedFile, period: Period): CheckResult[] | Promise<CheckResult[]>;
  reconcile(register: UploadedFile, gstr2b: UploadedFile): Exception[] | Promise<Exception[]>;
  /** The WhatsApp text staff send themselves. Empty when nothing is missing. */
  buildNudge(missing: string[], uploadLink: string): string;
};
