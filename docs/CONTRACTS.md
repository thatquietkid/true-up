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
