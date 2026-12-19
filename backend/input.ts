import { parse } from "csv-parse/sync";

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
export type Period = { start: string; end: string };
export type Upload = {
  kind: "bank" | "register" | "gstr2b" | "udyam";
  csv: string;
  // Only use dates actually printed in the statement.
  statementPeriod?: Period;
};

export class InputError extends Error {}
export function readable(error: unknown) {
  if (!(error instanceof InputError)) throw error;
  return error.message;
}

const aliases = {
  date: ["date", "transactiondate", "txndate", "valuedate", "postingdate"],
  debit: [
    "debit",
    "withdrawal",
    "withdrawalamt",
    "debitamount",
    "withdrawalamount",
    "dr",
  ],
  credit: [
    "credit",
    "deposit",
    "depositamt",
    "creditamount",
    "depositamount",
    "cr",
  ],
  balance: ["balance", "runningbalance", "closingbalance", "balanceinr"],
  amount: [
    "invoicevalue",
    "invoicetotal",
    "invoiceamount",
    "totalamount",
    "amount",
    "value",
    "total",
    "amountinr",
  ],
  invoice: [
    "invoiceno",
    "invoicenumber",
    "invoice",
    "billno",
    "documentnumber",
    "invno",
    "invoicenum",
  ],
  gstin: [
    "gstin",
    "suppliergstin",
    "gstinofsupplier",
    "gstinofthesupplier",
    "vendorgstin",
    "gstno",
    "partygstin",
  ],
  udyam: ["udyam", "udyamno", "udyamnumber", "udyamregistrationnumber", "urn"],
};
type Column = keyof typeof aliases;

export function table(csv: string) {
  if (
    typeof csv !== "string" ||
    Buffer.byteLength(csv) > 2_000_000 ||
    csv.includes("\0") ||
    csv.includes("\uFFFD")
  )
    throw new InputError("Choose a UTF-8 CSV file up to 2 MB.");
  let data: string[][];
  try {
    data = parse(csv, {
      bom: true,
      trim: true,
      skip_empty_lines: true,
      max_record_size: 65536,
      to: 10002,
    });
  } catch {
    throw new InputError(
      "Check the CSV quotes and make sure every row has the same number of columns.",
    );
  }
  const [header, ...rows] = data;
  if (!rows.length)
    throw new InputError("Add a header and at least one data row to the CSV.");
  if (rows.length > 10000 || header.length > 100)
    throw new InputError(
      "Split this CSV into files with at most 10,000 rows and 100 columns.",
    );
  const names = header.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  function column(key: Column, optional = false) {
    const matches = names.flatMap((name, i) =>
      aliases[key].includes(name) ? [i] : [],
    );
    if (matches.length > 1)
      throw new InputError("Keep just one " + key + " column in the CSV.");
    if (!matches.length && !optional)
      throw new InputError("Add the " + key + " column to your CSV.");
    return matches[0] ?? -1;
  }
  return { rows, column };
}

// Parse decimal strings directly into paise. Reject malformed grouping and rounding.
export function paise(raw: string, row: number, signed = false) {
  const value = raw.trim().replace(/^₹\s*/, "");
  const valid =
    /^-?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/;
  if (!valid.test(value) || (!signed && value.startsWith("-")))
    throw new InputError(
      "Check the amount in row " +
        row +
        ". Use numbers with up to two decimal places.",
    );
  const [whole, fraction = ""] = value.replace(/^-|,/g, "").split(".");
  const n = Number(whole + fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(n) || n > Number.MAX_SAFE_INTEGER / 4)
    throw new InputError(
      "Check the unusually large amount in row " + row + ".",
    );
  return value.startsWith("-") ? -n : n;
}

export function day(value: string) {
  const iso = /^(\d{4})-(\d\d)-(\d\d)$/.exec(value);
  const local = /^(\d{1,2})([/-])(\d{1,2})\2(\d{4})$/.exec(value);
  if (!iso && !local)
    throw new InputError("Use dates like 2026-11-30 or 30/11/2026.");
  const [y, m, d] = (iso ? iso.slice(1) : [local![4], local![3], local![1]]).map(
    Number,
  );
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  )
    throw new InputError(
      "Check the calendar date and upload the corrected file.",
    );
  return date.getTime() / 86400000;
}

export function range(period: Period) {
  const start = day(period?.start),
    end = day(period?.end);
  if (end < start)
    throw new InputError("Check that the end date comes after the start date.");
  return { start, end };
}
