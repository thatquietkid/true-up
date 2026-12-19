import { beforeAll, describe, expect, it } from "vitest";
import { csv, diff, openFile, setup, type Ctx } from "./helpers";

let c: Ctx;
beforeAll(async () => { c = await setup(); });

/** Everything in and fine, except one document that came back with a warning. */
async function withWarning(key: string) {
  const e = await openFile(c);
  for (const k of ["sales_register", "purchase_register", "bank_statement"]) await c.engagements.uploadFromClient(e.token, k, csv(k === key ? "odd" : "good"));
  return c.engagements.uploadFromFirm(e.id, "gstr2b", csv("good 2b"), "Riya");
}
const confirm = (engagementId: string, key: string, note = "Checked against the passbook") =>
  c.engagements.confirmDocument({ engagementId, key, note, actor: "Riya" });

describe("a document with a warning", () => {
  it("keeps the file in waiting and shows on the board as needing a look", async () => {
    const e = await withWarning("bank_statement");
    expect(e.status).toBe("waiting");
    const row = (await c.engagements.today()).waiting.find((r) => r.id === e.id)!;
    expect(row.outstanding).toMatchObject([{ key: "bank_statement", status: "review", note: "Totals look high." }]);
  });

  it("makes the file ready once staff confirm it, and logs who and why", async () => {
    const e = await confirm((await withWarning("bank_statement")).id, "bank_statement");
    expect(e.status).toBe("ready");
    expect(e.items.find((i) => i.key === "bank_statement")).toMatchObject({ status: "ok" });
    expect(e.events.find((v) => v.kind === "confirmed")).toMatchObject({ actor: "Riya", message: "Confirmed Bank statement: Checked against the passbook" });
  });

  it("runs the GSTR-2B match when the confirmed document was holding it up", async () => {
    c.state.differences = [diff("INV-5")];
    const waiting = await withWarning("purchase_register");
    expect(waiting).toMatchObject({ recon_state: "none", exceptions: [] });
    expect(await confirm(waiting.id, "purchase_register")).toMatchObject({ status: "ready", recon_state: "done", exceptions: [{ title: "INV-5" }] });
    c.state.differences = [];
  });

  it("cannot be used to wave through a failed or missing document", async () => {
    const e = await openFile(c);
    await c.engagements.uploadFromClient(e.token, "bank_statement", csv("bad"));
    await expect(confirm(e.id, "bank_statement")).rejects.toMatchObject({ code: "conflict" });
    await expect(confirm(e.id, "sales_register")).rejects.toMatchObject({ code: "conflict" });
    await expect(confirm(e.id, "nope")).rejects.toMatchObject({ code: "not_found" });
    await expect(confirm(e.id, "bank_statement", " ")).rejects.toMatchObject({ code: "invalid" });
  });
});

describe("nudge", () => {
  it("lists only what the client still has to send, with their link", async () => {
    const e = await openFile(c);
    await c.engagements.uploadFromClient(e.token, "sales_register", csv("good"));
    await c.engagements.uploadFromClient(e.token, "purchase_register", csv("bad"));
    expect(await c.engagements.draftNudge(e.id)).toBe(
      `Hi! Please upload the remaining documents:\n• Purchase register\n• Bank statement\nhttps://true-up.test/upload/${e.token}`);
  });

  it("is empty when only the firm has something left to do", async () => {
    expect(await c.engagements.draftNudge((await withWarning("bank_statement")).id)).toBe("");
  });
});
