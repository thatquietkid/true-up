import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import api from "../api/trueup";

const key = "local-test-only".repeat(3);
const url = "https://example.org/api/trueup";
const sample = (path: string) => readFileSync("samples/" + path + ".csv", "utf8");
function post(value: unknown, token = key) {
  return api.fetch(new Request(url, {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify(value),
  }));
}

test("health, method restrictions and disabled uploads before configuration", async () => {
  delete process.env.TRUEUP_API_KEY;
  const health = await api.fetch(new Request(url));
  assert.deepEqual(await health.json(), { service: "true-up", status: "ok", configured: false });
  assert.equal((await post({})).status, 503);
  assert.equal((await api.fetch(new Request(url, {method:"DELETE"}))).status, 405);
});

test("invalid credentials and invalid input fail before processing", async () => {
  process.env.TRUEUP_API_KEY = key;
  assert.equal((await post({}, "wrong")).status, 401);
  assert.equal((await post(null)).status, 400);
  assert.equal((await post({action:"check", file:{kind:"bank",csv:"x"}})).status, 400);
  assert.equal((await post({action:"reconcile", register:[]})).status, 400);
  assert.equal((await post("x".repeat(4_000_001))).status, 413);
});

test("authenticated check returns the requested gap and disables caching", async () => {
  process.env.TRUEUP_API_KEY = key;
  const period = {start:"2026-11-01",end:"2026-11-30"};
  const response = await post({action:"check", period, file:{
    kind:"bank", csv:sample("issues/partial"), statementPeriod:{...period,end:"2026-11-22"}
  }});
  assert.equal(response.status,200);
  assert.equal(response.headers.get("cache-control"),"no-store");
  assert.match((await response.json())[0].message,/23 to 30 Nov/);
});

test("authenticated comparison returns all three demo exceptions", async () => {
  process.env.TRUEUP_API_KEY = key;
  const response = await post({action:"reconcile", register:sample("clean/register"), gstr2b:sample("issues/gstr2b")});
  assert.equal(response.status,200);
  assert.equal((await response.json()).length,3);
});
