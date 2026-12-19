# Contracts between the two sides

These two functions are the only place the two sides meet. Until the real ones exist, each side works against fake data. If the prototype already has types that differ from these, keep the prototype's names and update this file.

```ts
type CheckResult = {
  check: string;                       // e.g. "bank_coverage", "gstin_format", "duplicate_invoice", "udyam_format"
  status: "pass" | "fail" | "warn";
  message: string;                     // plain words a shop owner can act on
  details?: Record<string, unknown>;   // for staff, not shown to the client
};

type Exception = {
  source: "gstr2b" | "bank" | "register";
  severity: "high" | "med" | "low";
  amount: number;                      // rupees
  status: "open" | "resolved";
  note: string;
};

// Shourya writes, Nitin calls
checkFile(file, period): CheckResult[]
reconcile(register, gstr2b): Exception[]
```

## Message rules for `CheckResult.message`

- Say exactly what is wrong and what to do next. Good: "Your statement covers 1 to 22 Nov, please add 23 to 30 Nov." Bad: "Invalid period."
- No tax jargon the client would not use.
- One problem per message.

## Reconciliation exceptions

- Invoice in the purchase register but not in GSTR-2B: tax credit at risk.
- Invoice in GSTR-2B but not in the books.
- Same invoice in both with different values.

## Proposed inputs (Nitin, needs Shourya's OK)

The return shapes above are unchanged. The inputs were not spelled out, so the workflow side calls the functions like this. Types are in `src/contracts.ts`.

```ts
type UploadedFile = {
  kind: "bank_statement" | "purchase_register" | "sales_register" | "gstr2b" | "msme_list" | "other";
  name: string;
  mimeType: string;
  bytes: Uint8Array;
};
type Period = { start: string; end: string };   // inclusive, "2026-11-01" to "2026-11-30"
```

- Connect the real engine in `src/checks/index.ts`. Until then it throws unless `TRUEUP_FAKE_CHECKS=1`.
- Any `fail` blocks the document. `warn` is shown to the client but does not block. An empty list counts as passed, so return a `fail` for a file you cannot read.
- `Exception.note` becomes the title staff see. Keep it the same each time for the same invoice: that is how an earlier decision is kept when files are matched again.
- Both functions may return a promise.
