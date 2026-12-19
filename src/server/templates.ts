import type { DocKind, Period } from "../contracts";

/** `short` is the word written on the document's scale. It stays in the app and is not saved. */
export type TemplateItem = { key: string; label: string; short: string; hint: string | null; kind: DocKind; required: boolean; who: "client" | "firm" };
export type TemplateKey = "gst_monthly" | "itr" | "tax_audit";

type Template = {
  service: string;
  items: TemplateItem[];
  /** `value` is YYYY-MM for a month, or YYYY for the financial year that starts in that April. */
  period(value: string): Period & { label: string };
  dueDate?(period: Period): string;
};

const item = (key: string, label: string, short: string, kind: DocKind, hint: string | null = null, extra: Partial<TemplateItem> = {}): TemplateItem =>
  ({ key, label, short, hint, kind, required: true, who: "client", ...extra });

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

const bank = item("bank_statement", "Bank statement", "Bank", "bank_statement", "Upload the full period as a bank CSV or a searchable PDF with statement dates and running balances (up to 2 MB).");
const purchases = item("purchase_register", "Purchase register", "Purchases", "purchase_register", "All purchase bills for the period, as CSV");
const sales = item("sales_register", "Sales register", "Sales", "sales_register", "All sales invoices for the period, as CSV");

function month(value: string) {
  const [y, m] = value.split("-").map(Number) as [number, number];
  const label = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }).format(Date.UTC(y, m - 1, 1));
  return { start: iso(y, m - 1, 1), end: iso(y, m, 0), label };
}

function financialYear(value: string) {
  const y = Number(value);
  return { start: iso(y, 3, 1), end: iso(y + 1, 2, 31), label: `FY ${y}-${String((y + 1) % 100).padStart(2, "0")}` };
}

export const TEMPLATES: Record<TemplateKey, Template> = {
  gst_monthly: {
    service: "GST monthly return",
    period: month,
    // GSTR-3B for monthly filers: the 20th of the next month. Extensions are entered by hand.
    dueDate: ({ start }) => iso(Number(start.slice(0, 4)), Number(start.slice(5, 7)), 20),
    items: [
      sales,
      purchases,
      bank,
      item("gstr2b", "GSTR-2B", "GSTR-2B", "gstr2b", "Downloaded from the GST portal by the firm", { who: "firm" }),
    ],
  },
  itr: {
    service: "Income tax return",
    period: financialYear,
    items: [
      bank,
      item("form_16", "Form 16 or income details", "Income", "other"),
      item("deductions", "Proof of deductions", "Deductions", "other", "Insurance, PF, loan interest, donations", { required: false }),
      item("ais", "AIS and Form 26AS", "AIS", "other", "Downloaded from the income tax portal by the firm", { who: "firm" }),
    ],
  },
  tax_audit: {
    service: "Tax audit",
    period: financialYear,
    items: [
      bank,
      sales,
      purchases,
      item("msme_list", "MSME supplier list", "MSME", "msme_list", "Supplier names with Udyam numbers, as CSV"),
      item("loans", "Loan statements", "Loans", "other", null, { required: false }),
    ],
  },
};

const SHORT = new Map(Object.values(TEMPLATES).flatMap((t) => t.items.map((i) => [i.key, i.short])));
export const shortName = (item: { key: string; label: string }) => SHORT.get(item.key) ?? item.label;
