import { checkFile, type CheckResult, type Period } from "./index";
import { day, range } from "./input";

function reject(message: string): CheckResult[] {
  return [{ check: "bank_pdf", status: "fail", message }];
}

const unsupported = () => reject(
  "We couldn't read every page. Please upload the bank's original text PDF or a CSV with dates and running balances.",
);

const printedPeriod = /^statement\s+(?:period|from)\s*:?\s*(\S+)\s+(?:to|-|–)\s+(\S+)$/i;
const tableHead = /^date\s+(?:(narration|description|particulars)\s+)?(?:debit|withdrawal)\s+(?:credit|deposit)\s+(?:running\s+)?balance$/i;
const pageLabel = /^page\s+(\d+)\s+(?:of|\/)\s+(\d+)$/i;

// Read only local bytes. Never infer a statement's bounds from transaction dates.
export async function checkBankPdf(bytes: Uint8Array, period: Period): Promise<CheckResult[]> {
  if (bytes.length > 2_000_000) return reject("Choose a PDF or CSV up to 2 MB.");
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") return unsupported();
  try {
    const { getDocumentProxy } = await import("unpdf");
    // PDF.js takes ownership of the input. The workflow still needs the original for storage.
    const doc = await getDocumentProxy(new Uint8Array(bytes), { stopAtErrors: true, verbosity: 0 });
    try {
      if (doc.numPages > 20) return reject("This PDF exceeds 20 pages. Please upload a CSV instead.");
      const csv = ["Date,Debit,Credit,Balance"];
      const sourcePages: number[] = [];
      let statementPeriod: Period | undefined;
      let account: string | undefined;
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        const { items } = await page.getTextContent();
        if (items.length > 20000) return unsupported();
        const fragments = items.flatMap(item => "str" in item && item.str.trim()
          ? [{ text: item.str.trim(), x: item.transform[4], y: item.transform[5] }] : []);
        fragments.sort((a,b) => b.y - a.y);
        const lines: (typeof fragments)[] = [];
        for (const part of fragments) {
          const last = lines.at(-1);
          if (!last || Math.abs(last[0].y - part.y) > 2) lines.push([part]);
          else last.push(part);
        }
        let inTable = false;
        let narration: { from: number; until: number } | undefined;
        const before = csv.length;
        for (const line of lines) {
          const text = line.sort((a,b) => a.x - b.x).map(item => item.text).join(" ").replace(/\s+/g," ");
          const label = pageLabel.exec(text);
          if (label) {
            if (+label[1] !== n || +label[2] !== doc.numPages)
              return reject("The page numbers don't match. Please send the complete PDF or CSV.");
            continue;
          }
          const dates = printedPeriod.exec(text);
          if (dates) {
            const current = { start: dates[1], end: dates[2] };
            range(current);
            if (statementPeriod && (day(current.start) !== day(statementPeriod.start) ||
                day(current.end) !== day(statementPeriod.end)))
              return reject("The pages show different statement periods. Send one statement or a CSV.");
            statementPeriod = current;
            continue;
          }
          if (/^statement (period|from)/i.test(text)) return unsupported();
          const suffix = /account ending\s+(\d{4})\b/i.exec(text)?.[1];
          if (suffix) {
            if (account && account !== suffix) return reject("Separate the bank accounts and send one PDF or CSV per account.");
            account = suffix;
            continue;
          }
          const header = tableHead.exec(text);
          if (header) {
            inTable = true;
            narration = undefined;
            if (header[1]) {
              const label = line.find(part => part.text.toLowerCase() === header[1].toLowerCase());
              const debit = line.find(part => /^(debit|withdrawal)$/i.test(part.text));
              if (!label || !debit || debit.x <= label.x) return unsupported();
              narration = { from: label.x - 2, until: debit.x - 2 };
            }
            continue;
          }
          if (!inTable) {
            if (/^\d{1,4}[/-]\d/.test(text)) return unsupported();
            continue;
          }
          // Unrecognised transaction lines must never be silently dropped.
          if (/^end of (?:page|statement)$/i.test(text)) continue;
          // Exclude the description by position, never by guessing which tokens are numbers.
          const fields = narration
            ? line.filter(part => part.x < narration!.from || part.x >= narration!.until)
                .flatMap(part => part.text.split(/\s+/))
            : text.split(" ");
          if (fields.length !== 4 || text.includes('"')) return unsupported();
          day(fields[0]);
          csv.push(fields.map(field => '"' + (field === "-" ? "" : field) + '"').join(","));
          sourcePages.push(n);
        }
        if (csv.length === before) return unsupported();
        page.cleanup();
      }
      if (!statementPeriod) return unsupported();
      const checks = checkFile({kind:"bank", csv:csv.join("\n"), statementPeriod}, period);
      for (const check of checks) {
        if (check.status !== "fail") continue;
        const row = Number(/\brow (\d+)/i.exec(check.message)?.[1]);
        const page = sourcePages[row-2];
        if (page) {
          check.details = { ...check.details, page };
          check.message = check.message.replace(/\brow \d+/i, "row " + row + " (page " + page + ")");
        }
      }
      return checks;
    } finally {
      await doc.loadingTask.destroy();
    }
  } catch {
    return unsupported();
  }
}
