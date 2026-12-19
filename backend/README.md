# True-up checks backend

Server-side TypeScript module implementing [the team's contracts](../docs/CONTRACTS.md).
Run on Node 22. From the repository root run `npm ci --prefix backend`, `npm test --prefix backend` and `npm run typecheck --prefix backend`. Include that install step in CI if the app has its own root package.

## Next.js server integration

Import from backend/index inside a server action. Validate the engagement token, document kind, file size and access on the server before reading the upload. Pass decoded UTF-8 CSV strings. No database access, persistence, network calls or message sending occurs in these functions.

```ts
import { checkFile, reconcile, buildNudge } from "./backend";

const period = { start: "2026-11-01", end: "2026-11-30" };
const checks = checkFile({
  kind: "bank", csv: await file.text(),
  statementPeriod: { start: "2026-11-01", end: "2026-11-22" }
}, period);
const clientFeedback = checks.map(({ status, message }) => ({ status, message }));
const needsAttention = checks.some(c => c.status !== "pass");
const exceptions = reconcile(purchaseCsv, twoBCsv);
const draft = buildNudge(["Bank statement for 23 to 30 Nov"], privateHttpsLink);
```

Only supply statementPeriod from independent statement data. Never copy the requested period into it. Keep details and exceptions staff-only. The workflow owner decides readiness and review. Treat warnings as needing confirmation. Use the current engagement's remaining item labels for buildNudge. It returns an empty string when complete. The caller supplies a trusted HTTPS URL and staff send the message manually.

## Input and demo guide

One file per check. Headers ignore punctuation, case and spaces. See input.ts for aliases. Limit 2 MB, 10,000 records, 100 columns, 64 KiB record setting. CSV row numbers count logical records starting with header row 1. Use plain decimal rupees with at most two decimal places. Quote amounts containing commas.

| Kind | Input and behavior |
| --- | --- |
| bank | Date, Balance and either signed Amount or Debit and Credit. Use positive debit/credit magnitudes, blank opposite side. ISO or Indian day-first dates. Keep transaction order within each day. Balance is after each transaction. The first balance is the baseline. |
| register and gstr2b | GSTIN, Invoice No, Invoice Value. One row per supplier invoice in the same engagement. Use comparable nonnegative gross amounts. Convert portal exports to this CSV first. |
| udyam | Udyam No. Format only. |

Start with samples/clean for November 2026. Pair the clean register with samples/issues/gstr2b.csv to see A-01 differ by ₹100, A-02 missing from 2B and A-03 missing from books. Exception amounts are invoice values or absolute differences in rupees, never a calculated credit entitlement. Input errors produce open exceptions with amount zero and block comparisons until corrected. Matching ignores case and whitespace but keeps punctuation and leading zeros.

Use samples/issues/partial.csv with the statementPeriod shown above to request 23 to 30 Nov. Without declared dates it warns because quiet days are possible. The balance sample breaks at row 4. Use format, checksum and duplicate samples as register inputs. The Udyam sample has too few digits.

These checks cannot prove that all pages are present, verify identity or establish registration or filing eligibility. GSTIN screening targets standard 15-character IDs with the ordinary Z marker. No live lookups, photo, workbook, multi-line invoice or amendment processing.

## Searchable bank PDFs

The workflow accepts PDF bytes for bank_statement. For the authenticated API use
`{"action":"check","period":{"start":"2026-11-01","end":"2026-11-30"},"file":{"kind":"bank","pdfBase64":"..."}}`.
Use standard base64 without a data URL prefix. Do not supply CSV or statementPeriod
alongside the PDF. Extraction uses local PDF.js via unpdf. Limits are 2 MB and 20 pages.

Supported statements have a printed line like "Statement period: 01/11/2026 to 30/11/2026".
Each page needs a Date / Debit / Credit / Balance table in chronological or reverse
order. An optional aligned Narration, Description or Particulars column can follow Date.
Use zeros or dashes in unused amount cells. Scans, password-protected PDFs, wrapped
transactions and unrecognised layouts may require a CSV export. Only explicit
"Account ending 1234" labels and "Page 1 of 2" markers are cross-checked when present.

For a November 2026 demo, upload samples/issues/partial.pdf, then replace it with
samples/clean/bank.pdf. Both end transactions on 22 November. Only the second declares
full coverage. Replace with samples/issues/balance.pdf to show a page 2 discrepancy.

## CI and standalone Vercel API

GitHub Actions runs npm ci and npm run verify on pushes and pull requests.
When the root application is present, its typecheck and tests must also pass.
Only successful branch pushes enter the deployment job. It exchanges GitHub
OIDC for short-lived Vercel access scoped to true-up-checks and deploys backend/.
Main updates production. Other branches create protected previews. New pushes
supersede older runs on the same branch. Keep the native Git integration off
to avoid duplicate deployments. Vercel repeats backend verification at build time.

The Actions job summary lists the deployment URL. Check the deployment metadata
verifiedCommit against the pushed SHA. Preview health returns configured=false
unless a separate preview key is set. Never reuse the production secret in a preview.

GET / or /api/trueup reports health. POST /api/trueup accepts application/json
up to 4,000,000 bytes with Authorization: Bearer <TRUEUP_API_KEY>. Set a random
secret of at least 32 characters in the server environment. Keep it out of
client bundles and logs. Use synthetic demo files only.

- Check: send { "action": "check", "file": { "kind": "bank", "csv": "..." },
  "period": { "start": "2026-11-01", "end": "2026-11-30" } }.
- Compare: send { "action": "reconcile", "register": "...", "gstr2b": "..." }.

The caller must inspect the returned array even on HTTP 200. The endpoint is
for server-to-server use. The application must authorize its own client uploads
and remove staff-only details before returning client feedback.
