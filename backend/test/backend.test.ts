import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkFile, reconcile, buildNudge, type Upload } from "../index";

const sample = (name: string) =>
  readFileSync("samples/" + name + ".csv", "utf8");
const period = { start: "2026-11-01", end: "2026-11-30" };
const run = (kind: Upload["kind"], csv: string) =>
  checkFile({ kind, csv }, period);
const bank = sample("clean/bank"),
  books = sample("clean/register"),
  twoB = sample("clean/gstr2b");
const short = sample("issues/partial");
for (const kind of ["bank", "register", "gstr2b", "udyam"] as const) {
  test("clean " + kind, () => {
    const checks = run(kind, sample("clean/" + kind));
    assert.ok(
      checks.length &&
        checks.every((r) => r.status === "pass" && r.message.length),
      JSON.stringify(checks),
    );
  });
}
for (const [name, kind, check, message] of [
  ["format", "register", "gstin_format", /15-character/],
  ["checksum", "register", "gstin_checksum", /original invoice/],
  ["duplicate", "register", "duplicate_invoice", /twice/],
  ["balance", "bank", "bank_balance", /row 4/],
  ["udyam", "udyam", "udyam_format", /certificate/],
] as const) {
  test("bad sample " + name, () => {
    const failed = run(kind, sample("issues/" + name)).filter(
      (r) => r.status === "fail",
    );
    assert.deepEqual(
      failed.map((r) => r.check),
      [check],
    );
    assert.match(failed[0].message, message);
  });
}
test("declared partial period gives exact dates", () => {
  const [result] = checkFile(
    {
      kind: "bank",
      csv: short,
      statementPeriod: { ...period, end: "2026-11-22" },
    },
    period,
  );
  assert.equal(result.status, "fail");
  assert.match(result.message, /Please add 23 to 30 Nov/);
});
test("silent days with no statement bounds need confirmation", () => {
  const [result] = run("bank", short);
  assert.equal(result.status, "warn");
  assert.match(result.message, /23 to 30 Nov/);
});
test("full statement with no last-week transactions", () => {
  assert.equal(
    checkFile({ kind: "bank", csv: short, statementPeriod: period }, period)[0]
      .status,
    "pass",
  );
});
test("inconsistent statement metadata blocks coverage", () => {
  assert.equal(
    checkFile(
      {
        kind: "bank",
        csv: bank,
        statementPeriod: { ...period, end: "2026-11-22" },
      },
      period,
    )[0].status,
    "fail",
  );
});
test("descending signed transactions", () => {
  assert.equal(
    run(
      "bank",
      "Txn Date,Amount,Running Balance\n30/11/2026,-1.21,3.01\n01/11/2026,4.22,4.22",
    )[1].status,
    "pass",
  );
});
test("invalid date", () =>
  assert.equal(run("bank", bank.replace("30/11", "31/11"))[0].status, "fail"));
test("quoted rupees and exact paise", () =>
  assert.equal(
    run("register", books).find((r) => r.check === "register_total")?.details
      ?.totalPaise,
    150075,
  ));
test("known checksum vector and BOM", () =>
  assert.ok(
    run("register", "\uFEFFGSTIN,Invoice,Amount\r\n27AAPFU0939F1ZV,X,1").every(
      (r) => r.status === "pass",
    ),
  ));
for (const [name, csv] of Object.entries({
  blank: "",
  header: "GSTIN,Invoice,Amount",
  missing: "Invoice,Amount\nA,3",
  ragged: "a,b\n1",
  precision: books.replace("300.25", "300.251"),
  badNumber: books.replace("300.25", "NaN"),
  oversize: "x".repeat(2000001),
}))
  test("reject " + name, () =>
    assert.equal(run("register", csv)[0].status, "fail"),
  );
test("matched invoice keys tolerate spaces and case", () =>
  assert.deepEqual(reconcile(books, twoB.replace("a-01", "a - 01")), []));
test("three discrepancy classes", () => {
  const issues = reconcile(books, sample("issues/gstr2b"));
  assert.deepEqual(
    issues.map((x) => [x.source, x.severity, x.amount, x.status]),
    [
      ["gstr2b", "med", 100, "open"],
      ["gstr2b", "high", 300.25, "open"],
      ["register", "med", 300.25, "open"],
    ],
  );
  assert.match(issues[0].note, /value mismatch/);
  assert.match(issues[1].note, /missing in GSTR-2B/);
  assert.match(issues[2].note, /missing in books/);
});
test("duplicate keys block speculative matches", () =>
  assert.equal(reconcile(books, sample("issues/duplicate")).length, 1));
test("different supplier same invoice number", () =>
  assert.equal(
    reconcile(books, twoB.replace(/27[A-Z0-9]{13}/, "27AAPFU0939F1ZV")).length,
    2,
  ));
test("one paisa difference", () =>
  assert.equal(
    reconcile(books, twoB.replace("300.25", "300.24"))[0].amount,
    0.01,
  ));
test("invalid imports never look matched", () =>
  assert.equal(reconcile("", "").length, 2));
const link = "https://example.org/u/test";
test("nudge includes only unique outstanding requests", () =>
  assert.equal(
    buildNudge([" Bank ", "Bank", "", "2B"], link),
    "Hi! Please upload the remaining documents:\n• Bank\n• 2B\n" + link,
  ));
test("no reminder after completion", () =>
  assert.equal(buildNudge([], link), ""));
test("reject insecure upload link", () =>
  assert.throws(() => buildNudge(["Bank"], "http://example.org")));
