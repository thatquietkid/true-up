import { checks } from "../checks";
import { AppError } from "./errors";

/** The bank statement on the landing page. Made up, and checked by the same engine as real uploads. */
const ROWS = [
  ["01/11/2026", "Opening sale", "", "48000", "148000"],
  ["09/11/2026", "Rent", "22000", "", "126000"],
  ["22/11/2026", "Supplier payment", "31500", "", "94500"],
  ["27/11/2026", "Card sales", "", "40250", "134750"],
  ["30/11/2026", "Electricity", "6200", "", "128550"],
];
const SHORT = 3;

export type SampleResult = { complete: boolean; message: string };

export async function checkSampleStatement(which: "short" | "whole"): Promise<SampleResult> {
  if (which !== "short" && which !== "whole") throw new AppError("invalid", "Choose one of the sample statements");
  const rows = which === "short" ? ROWS.slice(0, SHORT) : ROWS;
  const csv = ["Date,Narration,Debit,Credit,Balance", ...rows.map((r) => r.join(","))].join("\n");
  const results = await checks.checkFile(
    { kind: "bank_statement", name: "november.csv", mimeType: "text/csv", bytes: new TextEncoder().encode(csv) },
    { start: "2026-11-01", end: "2026-11-30" },
  );
  const problem = results.find((r) => r.status !== "pass");
  return { complete: !problem, message: problem?.message ?? results.map((r) => r.message).join(" ") };
}
