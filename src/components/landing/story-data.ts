import type { ItemStatus } from "../../server/types";

export type Entry = { who: string; says: string; scales: [ItemStatus, ItemStatus, ItemStatus, ItemStatus] };

/** Sales register, purchase register, bank statement, GSTR-2B. */
export const STORY_SCALES = ["Sales", "Purchases", "Bank", "GSTR-2B"] as const;

/** A made-up client, but True-up's real words: tests/story.test.ts sends these files and compares the log. */
export const STORY: Entry[] = [
  { who: "Amit", says: "Opened GST monthly return for Nov 2026", scales: ["missing", "missing", "missing", "missing"] },
  { who: "Sharma Traders", says: "Purchase register: bills.csv needs fixing. Row 3: This supplier invoice appears twice. Check the duplicate entry.", scales: ["missing", "issue", "missing", "missing"] },
  { who: "Sharma Traders", says: "Purchase register: bills-fixed.csv passed its checks", scales: ["missing", "ok", "missing", "missing"] },
  { who: "Sharma Traders", says: "Sales register: sales.csv passed its checks", scales: ["ok", "ok", "missing", "missing"] },
  { who: "Sharma Traders", says: "Bank statement: statement.csv needs a look. We can't confirm 23 to 30 Nov 2026 from transactions alone. Please provide the statement showing these dates.", scales: ["ok", "ok", "review", "missing"] },
  { who: "Riya", says: "Confirmed Bank statement: Shop was shut for a family wedding", scales: ["ok", "ok", "ok", "missing"] },
  { who: "Riya", says: "GSTR-2B: gstr2b.csv passed its checks", scales: ["ok", "ok", "ok", "ok"] },
  { who: "True-up", says: "All documents are in and checked. Ready to start", scales: ["ok", "ok", "ok", "ok"] },
];

/** Which entry is being read, from where each one starts on screen and the height of the reading line. */
export const entryAt = (tops: number[], line: number) => Math.max(0, tops.findLastIndex((top) => top <= line));
