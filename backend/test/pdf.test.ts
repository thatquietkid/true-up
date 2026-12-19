import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import api from "../api/trueup";

const period = { start: "2026-11-01", end: "2026-11-30" };
const key = "synthetic-test-key".repeat(3);
async function upload(path: string, target = period) {
  process.env.TRUEUP_API_KEY = key;
  const pdfBase64 = readFileSync("samples/" + path + ".pdf").toString("base64");
  return api.fetch(new Request("https://example.org/api/trueup", {
    method: "POST",
    headers: { authorization: "Bearer " + key, "content-type": "application/json" },
    body: JSON.stringify({ action: "check", file: { kind: "bank", pdfBase64 }, period: target }),
  }));
}

test("PDF printed dates cover quiet days and balances reconcile", async () => {
  const response = await upload("clean/bank");
  assert.equal(response.status, 200);
  const results = await response.json();
  assert.deepEqual(results.map((r: {status:string}) => r.status), ["pass","pass"]);
  assert.equal(results[0].details.basis, "statement");
});

test("partial PDF requests the precise missing dates", async () => {
  const response = await upload("issues/partial");
  assert.equal(response.status, 200);
  const [coverage] = await response.json();
  assert.equal(coverage.status, "fail");
  assert.match(coverage.message, /23 to 30 Nov/);
});

test("broken PDF ledger reports the correct page", async () => {
  const response = await upload("issues/balance");
  assert.equal(response.status, 200);
  const [,balance] = await response.json();
  assert.equal(balance.status, "fail");
  assert.match(balance.message, /page 2/i);
});

test("inconsistent periods and unsupported text never produce a pass", async () => {
  for (const path of ["issues/conflict", "issues/unreadable"]) {
    const response = await upload(path);
    assert.equal(response.status, 200);
    const [result] = await response.json();
    assert.equal(result.status,"fail");
    assert.match(result.message,/CSV/);
  }
});

test("narration stays private and does not affect balance checks", async () => {
  const response = await upload("clean/narration");
  const results = await response.json();
  assert.deepEqual(results.map((r: {status:string}) => r.status), ["pass","pass"]);
  assert.doesNotMatch(JSON.stringify(results), /Store supplies|4821|Transfer in/);
});

for (const [file, message] of [
  ["missing-page", /page numbers/i],
  ["accounts", /accounts/i],
  ["malformed-row", /amount/i],
] as const) {
  test("blocks " + file, async () => {
    const results = await (await upload("issues/" + file)).json();
    assert.equal(results[0].status, "fail");
    assert.match(results[0].message, message);
  });
}

test("rejects ambiguous CSV plus PDF, client-supplied dates and invalid encoding", async () => {
  process.env.TRUEUP_API_KEY = key;
  const pdfBase64 = readFileSync("samples/clean/bank.pdf").toString("base64");
  for (const fields of [{ csv: "test" }, {statementPeriod:period}, {pdfBase64:"???"}]) {
    const result = await api.fetch(new Request("https://example.org/api/trueup", {
      method:"POST",
      headers:{authorization:"Bearer "+key,"content-type":"application/json"},
      body:JSON.stringify({action:"check",period,file:{kind:"bank",pdfBase64,...fields}}),
    }));
    assert.equal(result.status,400);
  }
});
