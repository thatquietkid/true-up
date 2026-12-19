import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sample } from "./helpers";
import { LOCAL_STAFF, startLocalSupabase } from "./local-stack";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string, options: { maxAge?: number } = {}) => void (options.maxAge === 0 ? jar.delete(name) : jar.set(name, value)),
  }),
}));

// The server actions and health route exactly as Next.js loads them, talking through supabase-js.
let local: Awaited<ReturnType<typeof startLocalSupabase>>;
beforeAll(async () => { local = await startLocalSupabase("right-key"); });
afterAll(() => local.stop());
beforeEach(() => {
  jar.clear();
  vi.resetModules();
  vi.stubEnv("SUPABASE_URL", local.url);
  vi.stubEnv("SUPABASE_ANON_KEY", "anon");
  vi.stubEnv("TRUEUP_DB_KEY", "right-key");
  vi.stubEnv("APP_URL", "https://true-up.test");
  vi.stubEnv("FIRM_NAME", "Test & Co");
  vi.stubEnv("FIRM_CONTACT", "help@test.example");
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
  it.each(["APP_URL", "FIRM_NAME", "FIRM_CONTACT"])("fails when %s is not set", async (name) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv(name, "");
    expect(await health()).toBe(503);
  });
});

describe("the landing page's sample", () => {
  it("is checked by the real engine: the short statement is caught and the whole one passes", async () => {
    const { checkSample } = await load();
    expect(must(await checkSample("short"))).toMatchObject({ complete: false, message: expect.stringContaining("23 to 30 Nov 2026") });
    expect(must(await checkSample("whole"))).toMatchObject({ complete: true });
  });

  it("accepts nothing but the two built-in statements", async () => {
    const { checkSample } = await load();
    expect(await checkSample("../../etc/passwd" as "short")).toMatchObject({ ok: false, code: "invalid" });
  });
});

describe("server actions", () => {
  const [riya, amit] = LOCAL_STAFF;
  const signInAs = async (a: Awaited<ReturnType<typeof load>>, who: typeof riya) => must(await a.signIn({ email: who.email, password: who.password }));
  async function open(a: Awaited<ReturnType<typeof load>>, name: string) {
    await signInAs(a, amit);
    const client = must(await a.createClient({ name }));
    return must(await a.openEngagement({ clientId: client.id, template: "gst_monthly", period: "2026-11", assignee: "Riya", reviewer: "Amit" }));
  }

  it("take a file from opening to approval", async () => {
    const a = await load();
    const e = await open(a, "Sharma Traders");
    must(await a.signOut()); // The client has only the link.
    const page = must(await a.clientPage(e.token));
    must(await a.giveConsent(e.token, { person: "Meena Sharma", noticeVersion: page.notice.version }));
    must(await a.uploadFromClient(e.token, "sales_register", form("clean/register.csv")));
    must(await a.uploadFromClient(e.token, "purchase_register", form("clean/register.csv")));
    const view = must(await a.uploadFromClient(e.token, "bank_statement", form("issues/partial.csv")));
    expect(view.items.find((i) => i.key === "bank_statement")).toMatchObject({ status: "review", note: expect.stringContaining("23 to 30 Nov 2026") });
    await signInAs(a, riya);
    expect(must(await a.draftNudge(e.id))).toBe("");
    must(await a.confirmDocument({ engagementId: e.id, key: "bank_statement", note: "No entries after the 22nd" }));
    const ready = must(await a.uploadFromFirm(e.id, "gstr2b", form("issues/gstr2b.csv")));
    expect(ready.status).toBe("ready");
    expect(ready.exceptions.map((x) => [x.severity, x.amount])).toEqual([["high", 300.25], ["medium", 300.25], ["medium", 100]]);
    must(await a.moveEngagement({ engagementId: e.id, action: "start" }));
    for (const x of ready.exceptions) must(await a.settleException({ exceptionId: x.id, decision: "accepted", note: "Claim next month" }));
    must(await a.moveEngagement({ engagementId: e.id, action: "submit" }));
    await signInAs(a, amit);
    expect(must(await a.moveEngagement({ engagementId: e.id, action: "approve" })).status).toBe("approved");
  });

  it("return a readable refusal", async () => {
    const a = await load();
    const e = await open(a, "Verma Foods");
    expect(await a.moveEngagement({ engagementId: e.id, action: "approve" })).toMatchObject({ ok: false, code: "conflict" });
    expect(await a.uploadFromClient(e.token, "bank_statement", new FormData())).toEqual({ ok: false, code: "invalid", message: "Choose a file first" });
  });
});
