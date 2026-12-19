import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { LOCAL_STAFF, startLocalSupabase } from "./local-stack";

const jar = vi.hoisted(() => new Map<string, { value: string; options: Record<string, unknown> }>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, { value }]) => ({ name, value })),
    set: (name: string, value: string, options: Record<string, unknown> = {}) => void (options.maxAge === 0 ? jar.delete(name) : jar.set(name, { value, options })),
  }),
}));

let local: Awaited<ReturnType<typeof startLocalSupabase>>;
beforeAll(async () => { local = await startLocalSupabase("key"); });
afterAll(() => local.stop());
beforeEach(() => {
  jar.clear();
  local.auth.reset();
  vi.resetModules();
  vi.stubEnv("SUPABASE_URL", local.url);
  vi.stubEnv("SUPABASE_ANON_KEY", "anon");
  vi.stubEnv("TRUEUP_DB_KEY", "key");
  vi.stubEnv("APP_URL", "https://true-up.test");
  vi.stubEnv("FIRM_NAME", "Test & Co");
  vi.stubEnv("FIRM_CONTACT", "help@test.example");
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const load = () => import("../src/app/actions");
const [riya, amit] = LOCAL_STAFF;
type Outcome<T> = { ok: true; data: T } | { ok: false; code: string; message: string };
const must = <T>(r: Outcome<T>): T => { if (!r.ok) throw new Error(r.message); return r.data; };
const signInAs = async (who: { email: string; password: string }) => must(await (await load()).signIn({ email: who.email, password: who.password }));

let n = 0;
async function openFile() {
  const a = await load();
  const client = must(await a.createClient({ name: `Staff test ${++n}` }));
  return must(await a.openEngagement({ clientId: client.id, template: "itr", period: "2025", dueDate: "2026-12-31", assignee: "Riya", reviewer: "Amit" }));
}

describe("signing in", () => {
  it("returns the person's name and role, in a cookie page scripts cannot read", async () => {
    expect(await signInAs(riya)).toMatchObject({ name: "Riya (Article)", role: "article" });
    expect(jar.size).toBeGreaterThan(0);
    for (const { options } of jar.values()) expect(options).toMatchObject({ httpOnly: true, sameSite: "lax" });
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    const a = await load();
    const refused = { ok: false, code: "signed_out", message: "That email or password is not right" };
    expect(await a.signIn({ email: riya.email, password: "wrong" })).toEqual(refused);
    expect(await a.signIn({ email: "nobody@local.test", password: "wrong" })).toEqual(refused);
    expect(jar.size).toBe(0);
  });

  it("refuses an account nobody has made staff, and leaves it signed out", async () => {
    local.auth.users.push({ id: crypto.randomUUID(), email: "stranger@local.test", password: "pw", app_metadata: {}, user_metadata: { staff_name: "Boss", staff_role: "senior" } });
    expect(await (await load()).signIn({ email: "stranger@local.test", password: "pw" })).toMatchObject({ ok: false, code: "forbidden" });
    expect(jar.size).toBe(0);
  });

  it("says so when the login service is down, instead of blaming the password", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    local.auth.down = true;
    expect(await (await load()).signIn({ email: riya.email, password: riya.password })).toMatchObject({ ok: false, code: "unavailable" });
  });

  it("ends when they sign out", async () => {
    await signInAs(riya);
    const a = await load();
    must(await a.signOut());
    expect(jar.size).toBe(0);
    expect(await a.createClient({ name: "x" })).toMatchObject({ ok: false, code: "signed_out" });
  });
});

describe("staff actions", () => {
  const PUBLIC = ["signIn", "signOut", "uploadFromClient", "clientPage", "giveConsent", "withdrawConsent", "checkSample"];

  it("all refuse someone who is not signed in", async () => {
    const actions = Object.entries(await load()).filter(([name]) => !PUBLIC.includes(name)) as [string, (...args: unknown[]) => Promise<unknown>][];
    expect(actions.length).toBeGreaterThanOrEqual(9);
    for (const [name, action] of actions) expect(await action({}, {}, {}), name).toMatchObject({ ok: false, code: "signed_out" });
  });

  it("record who is really signed in, whatever name the request claims", async () => {
    await signInAs(riya);
    const e = await openFile();
    const forged = { engagementId: e.id, key: "form_16", note: "Page 2 is missing", actor: "Amit (Senior)" };
    expect(must(await (await load()).requestDocument(forged)).events[0]).toMatchObject({ kind: "requested", actor: "Riya (Article)" });
  });

  it("let only a senior approve or send back", async () => {
    await signInAs(riya);
    const a = await load();
    const e = await openFile();
    const form = () => { const f = new FormData(); f.set("file", new File(["Date,Amount,Balance\n2025-04-01,1,1\n2026-03-31,1,2"], "bank.csv")); return f; };
    for (const key of ["bank_statement", "form_16", "ais"]) must(await a.uploadFromFirm(e.id, key, form()));
    must(await a.moveEngagement({ engagementId: e.id, action: "start" }));
    must(await a.moveEngagement({ engagementId: e.id, action: "submit" }));
    for (const action of ["approve", "send_back"] as const) {
      expect(await a.moveEngagement({ engagementId: e.id, action, note: "x" })).toMatchObject({ ok: false, code: "forbidden" });
    }
    await signInAs(amit);
    expect(must(await a.moveEngagement({ engagementId: e.id, action: "approve" }))).toMatchObject({ status: "approved", prepared_by: "Riya (Article)", approved_by: "Amit (Senior)" });
  });

  it("stop working at once for someone who is no longer staff", async () => {
    await signInAs(riya);
    local.auth.users.find((u) => u.email === riya.email)!.app_metadata = {};
    expect(await (await load()).createClient({ name: "x" })).toMatchObject({ ok: false, code: "forbidden" });
  });
});

describe("staff pages", () => {
  it("get their data only when signed in", async () => {
    const { staffServer } = await import("../src/app/session");
    await expect(staffServer()).rejects.toMatchObject({ code: "signed_out" });
    await signInAs(riya);
    const { staff, engagements } = await staffServer();
    expect(staff.name).toBe("Riya (Article)");
    expect(Object.keys(await engagements.today())).toContain("ready");
  });
});

describe("staying signed in", () => {
  const visit = async () => {
    const { proxy } = await import("../src/proxy");
    const cookie = [...jar].map(([name, { value }]) => `${name}=${value}`).join("; ");
    return proxy(new NextRequest("https://true-up.test/today", { headers: cookie ? { cookie } : {} }));
  };

  it("renews a session that is about to run out", async () => {
    local.auth.tokenSeconds = 5;
    await signInAs(riya);
    local.auth.tokenSeconds = 3600;
    const response = await visit();
    expect(response.headers.get("set-cookie")).toMatch(/^sb-.*HttpOnly/i);
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("does not call the login service for visitors without a session", async () => {
    const before = local.auth.requests;
    expect((await visit()).headers.get("set-cookie")).toBeNull();
    expect(local.auth.requests).toBe(before);
  });
});
