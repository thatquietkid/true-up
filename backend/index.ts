import { bank } from "./bank";
import {
  InputError,
  paise,
  readable,
  table,
  type CheckResult,
  type Exception,
  type Period,
  type Upload,
} from "./input";
export type { CheckResult, Exception, Period, Upload } from "./input";

const format = /^[0-9]{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const digits = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
function checksum(id: string) {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = digits.indexOf(id[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return digits[(36 - (sum % 36)) % 36] === id[14];
}

function result(
  check: string,
  rows: number[],
  good: string,
  fix: string,
): CheckResult {
  return rows.length
    ? {
        check,
        status: "fail",
        message: "Row " + rows[0] + ": " + fix,
        details: { rows },
      }
    : { check, status: "pass", message: good };
}

function invoices(csv: string) {
  const { rows, column } = table(csv);
  const gstin = column("gstin"),
    invoice = column("invoice"),
    amount = column("amount");
  const malformed: number[] = [],
    incorrect: number[] = [],
    duplicates: number[] = [];
  const amounts = new Map<string, number>();
  let total = 0;
  rows.forEach((row, i) => {
    const line = i + 2,
      id = row[gstin].trim().toUpperCase();
    const number = row[invoice].toUpperCase().replace(/\s+/g, "");
    if (!number || number.length > 100 || !/[A-Z0-9]/.test(number))
      throw new InputError("Check the invoice number in row " + line + ".");
    if (!format.test(id)) malformed.push(line);
    else if (!checksum(id)) incorrect.push(line);
    const key = id + " / " + number;
    const value = paise(row[amount], line);
    if (amounts.has(key)) duplicates.push(line);
    else amounts.set(key, value);
    total += value;
    if (!Number.isSafeInteger(total))
      throw new InputError(
        "Split this register into smaller files to check the total.",
      );
  });
  const checks: CheckResult[] = [
    result(
      "gstin_format",
      malformed,
      "GSTINs follow the expected format.",
      "Copy the 15-character GSTIN from the supplier's invoice.",
    ),
    result(
      "duplicate_invoice",
      duplicates,
      "No repeated invoices found.",
      "This supplier invoice appears twice. Check the duplicate entry.",
    ),
    {
      check: "register_total",
      status: "pass",
      message:
        rows.length +
        " rows total ₹" +
        Math.floor(total / 100) +
        "." +
        String(total % 100).padStart(2, "0") +
        ".",
      details: { totalPaise: total, rows: rows.length },
    },
  ];
  if (malformed.length < rows.length)
    checks.push(
      result(
        "gstin_checksum",
        incorrect,
        "The correctly formatted GSTINs pass the check digit test.",
        "The GSTIN has a typing error. Check it against the original invoice.",
      ),
    );
  return { amounts, checks };
}

export function checkFile(file: Upload, period: Period): CheckResult[] {
  try {
    switch (file?.kind) {
      case "bank":
        return bank(file, period);
      case "register":
      case "gstr2b":
        return invoices(file.csv).checks;
      case "udyam": {
        const { rows, column } = table(file.csv);
        const index = column("udyam");
        const bad = rows.flatMap((row, i) =>
          /^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(row[index].trim().toUpperCase())
            ? []
            : [i + 2],
        );
        return [
          result(
            "udyam_format",
            bad,
            "Udyam numbers follow the expected format.",
            "Use the number on the certificate, like UDYAM-MH-01-1234567.",
          ),
        ];
      }
      default:
        throw new InputError(
          "Select a supported document type and upload the CSV again.",
        );
    }
  } catch (error) {
    return [{ check: "file", status: "fail", message: readable(error) }];
  }
}

// A bad join key could create false missing invoices across both sides.
// Return input exceptions first and compare only after both files pass.
export function reconcile(register: string, gstr2b: string): Exception[] {
  const issues: Exception[] = [];
  function read(csv: string, source: "register" | "gstr2b") {
    try {
      const { amounts, checks } = invoices(csv);
      for (const check of checks)
        if (check.status === "fail")
          issues.push({
            source,
            severity: "high",
            amount: 0,
            status: "open",
            note: check.message,
          });
      return amounts;
    } catch (error) {
      issues.push({
        source,
        severity: "high",
        amount: 0,
        status: "open",
        note: readable(error),
      });
      return new Map<string, number>();
    }
  }
  const books = read(register, "register"),
    statement = read(gstr2b, "gstr2b");
  if (issues.length) return issues;
  for (const [key, value] of books) {
    const other = statement.get(key);
    if (other === undefined)
      issues.push({
        source: "gstr2b",
        severity: "high",
        amount: value / 100,
        status: "open",
        note: key + " missing in GSTR-2B. Review possible tax credit risk.",
      });
    else if (other !== value)
      issues.push({
        source: "gstr2b",
        severity: "med",
        amount: Math.abs(value - other) / 100,
        status: "open",
        note:
          key +
          " value mismatch. Books ₹" +
          value / 100 +
          ", GSTR-2B ₹" +
          other / 100 +
          ".",
      });
  }
  for (const [key, value] of statement)
    if (!books.has(key))
      issues.push({
        source: "register",
        severity: "med",
        amount: value / 100,
        status: "open",
        note: key + " missing in books. Check the purchase register.",
      });
  return issues;
}

export function buildNudge(
  missingItems: readonly string[],
  uploadLink: string,
): string {
  const items = [
    ...new Set(
      missingItems
        .map((item) => item.trim().replace(/\s+/g, " "))
        .filter(Boolean),
    ),
  ];
  if (!items.length) return "";
  const url = new URL(uploadLink);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    /\s/.test(uploadLink)
  )
    throw new InputError("Use a private HTTPS upload link.");
  return [
    "Hi! Please upload the remaining documents:",
    ...items.map((item) => "• " + item),
    uploadLink,
  ].join("\n");
}
