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

## How the two sides are connected

`src/checks/index.ts` sits between the workflow and the engine in `backend/`. It turns uploaded files into CSV text and maps document names, so neither side has to change.

| Checklist document | Engine check |
|---|---|
| `bank_statement` | `bank` |
| `purchase_register` | `register` |
| `gstr2b` | `gstr2b` |
| `msme_list` | `udyam` |
| `sales_register`, `other` | None. Accepted as received, because the register check needs a GSTIN on every row and consumer sales have none. |

- `fail`: goes back to the client. `warn`: the file stays in Waiting until staff confirm the document with a note. `pass`: accepted.
- `Exception.note` is the title staff see. Keep it the same each time for the same invoice: that is how an earlier decision is kept when files are matched again.
- The client upload page must live at `/upload/[token]`, because reminders link there.
- The engine accepts CSV files up to 2 MB. Documents it does not check can be up to 4 MB.
