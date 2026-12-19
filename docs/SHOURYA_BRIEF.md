# Shourya's brief: the checks side

The prototype already has a first version of the checks engine and 14 passing tests. Start by reading what exists, then extend it.

- [ ] Checks engine: every check returns a `CheckResult` with a message a shop owner can act on.
- [ ] Checks to cover: bank statement period and running-balance breaks (missing pages), GSTIN format and checksum, duplicate invoices, Udyam number format.
- [ ] Reconciliation: `reconcile()` matches the purchase register against GSTR-2B on GSTIN and a cleaned-up invoice number, and flags missing in 2B (tax credit at risk), missing in books, and value mismatch.
- [ ] Sample files: one clean set and one set that fails each check on purpose, for the demo.
- [ ] Nudge builder: takes the missing items and the upload link, returns WhatsApp text that lists only what is missing. Staff still press send.
- [ ] Client upload page: shows the check results in plain words.
- [ ] Stretch: PDF and photo reading; VAT, EIN and ABN number checks for the overseas story.

Done means the unit tests pass and the demo files give the expected messages.

Work on your own branch and open a pull request into `main`.
