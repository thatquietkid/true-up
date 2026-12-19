import { beforeAll, describe, expect, it } from "vitest";
import type { Move } from "../src/server/review";
import { csv, diff, readyFile, setup, type Ctx } from "./helpers";

let c: Ctx;
beforeAll(async () => { c = await setup(); });
const move = (engagementId: string, action: Move["action"], actor = "Riya", note?: string) => c.review.move({ engagementId, action, actor, note });

describe("review", () => {
  it("runs from ready to approved and logs every step", async () => {
    let e = await readyFile(c, [diff("INV-7"), diff("INV-8")]);
    await move(e.id, "start");
    await expect(move(e.id, "submit")).rejects.toThrow("Settle the 2 open exception(s) first");
    const [a, b] = (await c.engagements.get(e.id)).exceptions;
    await c.review.settleException({ exceptionId: a!.id, decision: "resolved", note: "Vendor filed late", actor: "Riya" });
    await c.review.settleException({ exceptionId: b!.id, decision: "accepted", note: "Small amount", actor: "Riya" });
    await move(e.id, "submit");
    await expect(move(e.id, "approve", " riya ")).rejects.toThrow("cannot approve");
    await expect(move(e.id, "send_back", "Amit")).rejects.toMatchObject({ code: "invalid" });
    await move(e.id, "send_back", "Amit", "Check INV-8 again");
    await move(e.id, "submit");
    e = await move(e.id, "approve", "Amit");
    expect(e).toMatchObject({ status: "approved", prepared_by: "Riya", approved_by: "Amit" });
    expect(e.approved_at).toBeTruthy();
    expect(e.events.map((v) => v.kind).reverse().slice(-8)).toEqual(
      ["status", "start", "exception_resolved", "exception_accepted", "submit", "send_back", "submit", "approve"]);
  });

  it("refuses moves out of order", async () => {
    const e = await readyFile(c);
    for (const a of ["submit", "send_back", "approve"] as const) await expect(move(e.id, a, "Amit", "x")).rejects.toMatchObject({ code: "conflict" });
    await expect(move(crypto.randomUUID(), "start")).rejects.toMatchObject({ code: "not_found" });
  });

  it("closes uploads once prep starts, and freezes exceptions outside prep", async () => {
    const e = await readyFile(c, [diff("INV-1")]);
    const settle = () => c.review.settleException({ exceptionId: e.exceptions[0]!.id, decision: "resolved", note: "ok", actor: "Riya" });
    await expect(settle()).rejects.toMatchObject({ code: "conflict" });
    await move(e.id, "start");
    const before = c.stored.size;
    await expect(c.engagements.uploadFromClient(e.token, "bank_statement", csv("x"))).rejects.toThrow("uploads are closed");
    expect(c.stored.size).toBe(before);
    // The database refuses too, for an upload that was already under way when prep started.
    await expect(c.db.call("tu_record_upload", {
      p_engagement_id: e.id, p_key: "bank_statement", p_by: "client", p_status: "ok", p_note: null, p_file_name: "x", p_file_path: "x",
      p_file_size: 1, p_file_hash: "x", p_meta: {}, p_actor: "x",
    })).rejects.toThrow("uploads are closed");
    await settle();
    await move(e.id, "submit");
    await expect(settle()).rejects.toMatchObject({ code: "conflict" });
  });

  it("keeps earlier decisions when a document is asked for again", async () => {
    let e = await readyFile(c, [diff("KEEP"), diff("GONE")]);
    await move(e.id, "start");
    for (const x of e.exceptions) await c.review.settleException({ exceptionId: x.id, decision: "resolved", note: "Checked", actor: "Riya" });
    e = await c.engagements.requestDocument({ engagementId: e.id, key: "purchase_register", note: "Please resend with page 2", actor: "Riya" });
    expect(e).toMatchObject({ status: "waiting", recon_state: "none" });
    expect((await c.engagements.clientView(e.token)).items.find((i) => i.key === "purchase_register"))
      .toMatchObject({ status: "issue", note: "Please resend with page 2" });
    c.state.differences = [diff("KEEP"), diff("NEW")];
    await c.engagements.uploadFromClient(e.token, "purchase_register", csv("good v2"));
    e = await c.engagements.get(e.id);
    expect(e.status).toBe("ready");
    expect(e.exceptions.map((x) => [x.title, x.status])).toEqual([["NEW", "open"], ["KEEP", "resolved"]]);
  });
});
