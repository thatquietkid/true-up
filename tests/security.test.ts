import { beforeAll, describe, expect, it } from "vitest";
import { dbAs, KEY, readyFile, setup, type Ctx } from "./helpers";

let c: Ctx;
let fileId: string;
beforeAll(async () => {
  c = await setup();
  fileId = (await readyFile(c)).id;
});

const sqlAs = (role: string, sql: string) =>
  c.pg.transaction(async (tx) => {
    await tx.query("select set_config('request.headers', $1, true)", [JSON.stringify({ "x-true-up-key": KEY })]);
    await tx.exec(`set local role ${role}`);
    await tx.query(sql);
  });

describe("database access", () => {
  it.each([["no key", null], ["a wrong key", "wrong"]])("gives nothing with %s", async (_, key) => {
    const db = dbAs(c.pg, key);
    expect(await db.call("tu_list_clients")).toEqual([]);
    expect(await db.call("tu_today_board", { p_today: "2026-12-19" })).toEqual([]);
    expect(await db.call("tu_get_engagement", { p_id: fileId })).toBeNull();
    await expect(db.call("tu_move", { p_engagement_id: fileId, p_action: "start", p_actor: "x" })).rejects.toMatchObject({ code: "not_found" });
    await expect(db.call("tu_create_client", { p_name: "x", p_gstin: null, p_contact_name: null, p_whatsapp: null }))
      .rejects.toMatchObject({ code: "unavailable" });
  });

  it("keeps the activity log append-only, even with the key", async () => {
    await expect(sqlAs("anon", "update tu_events set message = 'x'")).rejects.toThrow("permission denied");
    await expect(sqlAs("anon", "delete from tu_events")).rejects.toThrow("permission denied");
  });

  it("keeps consent records append-only, because they are the firm's proof", async () => {
    await expect(sqlAs("anon", "update tu_consents set person = 'x'")).rejects.toThrow("permission denied");
    await expect(sqlAs("anon", "delete from tu_consents")).rejects.toThrow("permission denied");
    await expect(sqlAs("authenticated", "select * from tu_consents")).rejects.toThrow("permission denied");
  });

  it("hides the key table and blocks signed-in Supabase users", async () => {
    await expect(sqlAs("anon", "select * from tu_secret")).rejects.toThrow("permission denied");
    await expect(sqlAs("authenticated", "select * from tu_clients")).rejects.toThrow("permission denied");
    await expect(sqlAs("authenticated", "select tu_list_clients()")).rejects.toThrow("permission denied");
  });

  it("has row level security on every table", async () => {
    const { rows } = await c.pg.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
    expect(rows).toEqual([]);
  });
});
