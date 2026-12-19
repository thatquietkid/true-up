import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startLocalSupabase } from "./local-stack";

// The server actions and health route exactly as Next.js loads them, talking through supabase-js.
let local: Awaited<ReturnType<typeof startLocalSupabase>>;
beforeAll(async () => { local = await startLocalSupabase("right-key"); });
afterAll(() => local.stop());
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("SUPABASE_URL", local.url);
  vi.stubEnv("SUPABASE_ANON_KEY", "anon");
  vi.stubEnv("TRUEUP_DB_KEY", "right-key");
  vi.stubEnv("TRUEUP_FAKE_CHECKS", "1");
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const load = () => import("../src/app/actions");
type Outcome<T> = { ok: true; data: T } | { ok: false; code: string; message: string };
const must = <T>(r: Outcome<T>): T => { if (!r.ok) throw new Error(r.message); return r.data; };
const form = (body = "a,b") => { const f = new FormData(); f.set("file", new File([body], "nov.csv", { type: "text/csv" })); return f; };

describe("health", () => {
  const health = async () => (await (await import("../src/app/api/health/route")).GET()).status;
  it("is ok with the right key", async () => expect(await health()).toBe(200));
  it("fails with the wrong key", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("TRUEUP_DB_KEY", "wrong-key");
    expect(await health()).toBe(503);
  });
});

describe("server actions", () => {
  async function open(a: Awaited<ReturnType<typeof load>>, name: string) {
    const client = must(await a.createClient({ name }));
    return must(await a.openEngagement({ clientId: client.id, template: "gst_monthly", period: "2026-11", assignee: "Riya", reviewer: "Amit", actor: "Amit" }));
  }

  it("take a file from opening to approval", async () => {
    const a = await load();
    const e = await open(a, "Sharma Traders");
    for (const key of ["sales_register", "purchase_register", "bank_statement"]) must(await a.uploadFromClient(e.token, key, form()));
    const ready = must(await a.uploadFromFirm(e.id, "gstr2b", "Riya", form()));
    expect(ready).toMatchObject({ status: "ready", exceptions: [{ severity: "high", amount: 18000 }] });
    must(await a.moveEngagement({ engagementId: e.id, action: "start", actor: "Riya" }));
    must(await a.settleException({ exceptionId: ready.exceptions[0]!.id, decision: "accepted", note: "Claim next month", actor: "Riya" }));
    must(await a.moveEngagement({ engagementId: e.id, action: "submit", actor: "Riya" }));
    expect(must(await a.moveEngagement({ engagementId: e.id, action: "approve", actor: "Amit" })).status).toBe("approved");
  });

  it("return a readable refusal", async () => {
    const a = await load();
    const e = await open(a, "Verma Foods");
    expect(await a.moveEngagement({ engagementId: e.id, action: "approve", actor: "Amit" })).toMatchObject({ ok: false, code: "conflict" });
    expect(await a.uploadFromClient(e.token, "bank_statement", new FormData())).toEqual({ ok: false, code: "invalid", message: "Choose a file first" });
  });

  it("refuse uploads when no checks engine is connected, without leaking why", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("TRUEUP_FAKE_CHECKS", "0");
    const a = await load();
    const e = await open(a, "Gupta Steel");
    expect(await a.uploadFromClient(e.token, "bank_statement", form())).toEqual({ ok: false, code: "unavailable", message: "Something went wrong. Please try again." });
  });
});
