import { test } from "node:test";
import assert from "node:assert/strict";
import { checkFile } from "../index";

function statement(columns: string, row: string) {
  return checkFile(
    { kind: "bank", csv: "Date," + columns + ",Balance\n" + row },
    { start: "2026-11-01", end: "2026-11-30" },
  );
}

test("a balanced net change cannot hide a simultaneous debit and credit", () => {
  const results = statement("Debit,Credit", "01/11/2026,,100,100\n30/11/2026,30,20,90");
  assert.equal(results[0].status, "fail");
  assert.match(results[0].message, /row 3/i);
});

test("zero placeholders on the opposite side remain valid", () => {
  const results = statement("Debit,Credit", "01/11/2026,0,100,100\n30/11/2026,10,0,90");
  assert.ok(results.every(r => r.status === "pass"));
});

test("conflicting signed and split amounts cannot be silently ignored", () => {
  const results = statement("Debit,Credit,Amount", "01/11/2026,,100,100,100\n30/11/2026,10,,50,90");
  assert.equal(results[0].status, "fail");
  assert.match(results[0].message, /amount/i);
});

test("reject inconsistent date separators", () => {
  const results = statement("Amount", "01/11-2026,100,100\n30/11/2026,-10,90");
  assert.equal(results[0].status, "fail");
});

test("an invalid UTF-8 replacement character must not become part of an invoice key", () => {
  const results = checkFile(
    {kind:"register",csv:"GSTIN,Invoice,Amount\n27AAPFU0939F1ZV,A\uFFFD1,100"},
    {start:"2026-11-01",end:"2026-11-30"},
  );
  assert.equal(results[0].status, "fail");
});
