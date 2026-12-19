import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sample } from "./helpers";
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
  vi.stubEnv("APP_URL", "https://true-up.test");
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const load = () => import("../src/app/actions");
type Outcome<T> = { ok: true; data: T } | { ok: false; code: string; message: string };
const must = <T>(r: Outcome<T>): T => { if (!r.ok) throw new Error(r.message); return r.data; };
const form = (path: string) => { const s = sample(path), f = new FormData(); f.set("file", new File([s.bytes], s.name, { type: s.mimeType })); return f; };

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
    must(await a.uploadFromClient(e.token, "sales_register", form("clean/register.csv")));
    must(await a.uploadFromClient(e.token, "purchase_register", form("clean/register.csv")));
    const view = must(await a.uploadFromClient(e.token, "bank_statement", form("issues/partial.csv")));
    expect(view.items.find((i) => i.key === "bank_statement")).toMatchObject({ status: "review", note: expect.stringContaining("23 to 30 Nov 2026") });
    expect(must(await a.draftNudge(e.id))).toBe("");
    must(await a.confirmDocument({ engagementId: e.id, key: "bank_statement", note: "No entries after the 22nd", actor: "Riya" }));
    const ready = must(await a.uploadFromFirm(e.id, "gstr2b", "Riya", form("issues/gstr2b.csv")));
    expect(ready.status).toBe("ready");
    expect(ready.exceptions.map((x) => [x.severity, x.amount])).toEqual([["high", 300.25], ["medium", 300.25], ["medium", 100]]);
    must(await a.moveEngagement({ engagementId: e.id, action: "start", actor: "Riya" }));
    for (const x of ready.exceptions) must(await a.settleException({ exceptionId: x.id, decision: "accepted", note: "Claim next month", actor: "Riya" }));
    must(await a.moveEngagement({ engagementId: e.id, action: "submit", actor: "Riya" }));
    expect(must(await a.moveEngagement({ engagementId: e.id, action: "approve", actor: "Amit" })).status).toBe("approved");
  });

  it("return a readable refusal", async () => {
    const a = await load();
    const e = await open(a, "Verma Foods");
    expect(await a.moveEngagement({ engagementId: e.id, action: "approve", actor: "Amit" })).toMatchObject({ ok: false, code: "conflict" });
    expect(await a.uploadFromClient(e.token, "bank_statement", new FormData())).toEqual({ ok: false, code: "invalid", message: "Choose a file first" });
  });
});
