import { beforeAll, describe, expect, it } from "vitest";
import { MAX_FILE_BYTES, summarise } from "../src/server/engagement";
import { csv, diff, openFile, readyFile, setup, type Ctx } from "./helpers";

let c: Ctx;
beforeAll(async () => { c = await setup(); });

describe("opening a file", () => {
  it("creates the checklist, period, due date, link and log entry", async () => {
    const e = await openFile(c);
    expect(e).toMatchObject({ status: "waiting", period_label: "Nov 2026", period_start: "2026-11-01", period_end: "2026-11-30", due_date: "2026-12-20" });
    expect(e.token).toMatch(/^[0-9a-f]{24}$/);
    expect(e.items.map((i) => [i.key, i.who, i.status])).toEqual([
      ["sales_register", "client", "missing"],
      ["purchase_register", "client", "missing"],
      ["bank_statement", "client", "missing"],
      ["gstr2b", "firm", "missing"],
    ]);
    expect(e.events.map((v) => v.kind)).toEqual(["opened"]);
  });

  it("handles December and financial years", async () => {
    expect(await openFile(c, { period: "2026-12" })).toMatchObject({ period_end: "2026-12-31", due_date: "2027-01-20" });
    expect(await openFile(c, { template: "tax_audit", period: "2025", dueDate: "2026-10-31" }))
      .toMatchObject({ period_label: "FY 2025-26", period_start: "2025-04-01", period_end: "2026-03-31" });
  });

  it("rejects bad input and duplicates", async () => {
    await expect(openFile(c, { period: "2026-13" })).rejects.toMatchObject({ code: "invalid" });
    await expect(openFile(c, { template: "itr", period: "2025" })).rejects.toThrow("Enter a due date");
    const e = await openFile(c);
    await expect(openFile(c, { clientId: e.client_id })).rejects.toMatchObject({ code: "conflict" });
    await expect(openFile(c, { clientId: crypto.randomUUID() })).rejects.toMatchObject({ code: "not_found" });
    await expect(c.engagements.createClient({ name: "X", gstin: "123" })).rejects.toThrow("GSTIN");
  });
});

describe("client upload", () => {
  it("shows the client what to fix, then accepts the replacement", async () => {
    const e = await openFile(c);
    let view = await c.engagements.uploadFromClient(e.token, "bank_statement", csv("bad"));
    const bank = () => view.items.find((i) => i.key === "bank_statement")!;
    expect(bank()).toMatchObject({ status: "issue", note: "Please add 23 to 30 Nov." });
    expect(c.state.seen.at(-1)).toEqual({ kind: "bank_statement", period: { start: "2026-11-01", end: "2026-11-30" } });
    view = await c.engagements.uploadFromClient(e.token, "bank_statement", csv("good"));
    expect(bank()).toMatchObject({ status: "ok", note: null });
  });

  it("never reveals firm-side data through the link", async () => {
    const e = await readyFile(c, [diff("hidden difference")]);
    const view = await c.engagements.clientView(e.token);
    expect(view.items.map((i) => i.key)).not.toContain("gstr2b");
    const json = JSON.stringify(view);
    for (const s of ["hidden difference", "Riya", "Amit", e.id, "file_path", '"details":']) expect(json).not.toContain(s);
  });

  it("rejects bad links, firm documents, empty and oversized files", async () => {
    const e = await openFile(c);
    const send = (token: string, key: string, bytes: Uint8Array) => c.engagements.uploadFromClient(token, key, { ...csv("x"), bytes });
    const x = new Uint8Array(1);
    const before = c.stored.size;
    await expect(send("nope", "bank_statement", x)).rejects.toMatchObject({ code: "not_found" });
    await expect(send("", "bank_statement", x)).rejects.toMatchObject({ code: "not_found" });
    await expect(send(e.token, "gstr2b", x)).rejects.toMatchObject({ code: "not_found" });
    await expect(send(e.token, "bank_statement", new Uint8Array())).rejects.toThrow("empty");
    await expect(send(e.token, "bank_statement", new Uint8Array(MAX_FILE_BYTES + 1))).rejects.toThrow("4 MB");
    expect(c.stored.size).toBe(before);
  });

  it("holds a warning for staff to confirm, unless something failed outright", () => {
    expect(summarise([{ check: "t", status: "warn", message: "Look" }])).toEqual({ status: "review", note: "Look" });
    expect(summarise([{ check: "a", status: "warn", message: "Look" }, { check: "b", status: "fail", message: "Fix" }])).toEqual({ status: "issue", note: "Look\nFix" });
    expect(summarise([])).toEqual({ status: "ok", note: null });
  });
});

describe("becoming ready", () => {
  it("is ready only once every required document passes, and goes back if one is replaced by a bad one", async () => {
    const e = await readyFile(c);
    expect(e).toMatchObject({ status: "ready", recon_state: "done" });
    await c.engagements.uploadFromClient(e.token, "sales_register", csv("bad"));
    expect((await c.engagements.get(e.id)).status).toBe("waiting");
  });

  it("waits for an optional document that staff asked for again", async () => {
    const e = await openFile(c, { template: "itr", period: "2025", dueDate: "2026-12-31" });
    const send = (key: string) => c.engagements.uploadFromFirm(e.id, key, csv("good"), "Riya");
    for (const key of ["bank_statement", "form_16", "ais"]) await send(key);
    await c.engagements.requestDocument({ engagementId: e.id, key: "deductions", note: "Please send the LIC receipt", actor: "Riya" });
    expect((await send("ais")).status).toBe("waiting");
    const row = (await c.engagements.today()).waiting.find((r) => r.id === e.id)!;
    expect(row.outstanding.map((o) => o.key)).toEqual(["deductions"]);
    expect((await send("deductions")).status).toBe("ready");
  });

  it("does not wait for an optional document nobody sent", async () => {
    const e = await openFile(c, { template: "itr", period: "2025", dueDate: "2026-12-31" });
    for (const key of ["bank_statement", "form_16"]) await c.engagements.uploadFromClient(e.token, key, csv("good"));
    expect((await c.engagements.uploadFromFirm(e.id, "ais", csv("good"), "Riya")).status).toBe("ready");
  });

  it("stays in waiting if reconciliation fails, and recovers on retry", async () => {
    c.state.reconcileError = new Error("boom");
    const e = await readyFile(c);
    expect(e).toMatchObject({ status: "waiting", recon_state: "pending" });
    c.state.reconcileError = null;
    c.state.differences = [diff("INV-1")];
    const after = await c.engagements.retryReconcile(e.id);
    expect(after.status).toBe("ready");
    expect(after.exceptions).toMatchObject([{ title: "INV-1", severity: "medium", amount: 1000, status: "open" }]);
  });

  it("ignores a reconciliation of files that have since been replaced", async () => {
    c.state.reconcileError = new Error("boom");
    const e = await readyFile(c);
    c.state.reconcileError = null;
    const hash = (kind: string) => e.items.find((i) => i.kind === kind)!.file_hash;
    const current = { p_register_hash: hash("purchase_register"), p_gstr2b_hash: hash("gstr2b") };
    for (const stale of [{ p_register_hash: "old" }, { p_gstr2b_hash: "old" }]) {
      const after = await c.db.call("tu_save_exceptions", { p_engagement_id: e.id, ...current, ...stale, p_exceptions: [] });
      expect(after).toMatchObject({ status: "waiting", recon_state: "pending" });
    }
  });
});

describe("today board", () => {
  it("gives every file its documents in checklist order, each with its state", async () => {
    const e = await openFile(c);
    await c.engagements.uploadFromClient(e.token, "sales_register", csv("good"));
    await c.engagements.uploadFromClient(e.token, "bank_statement", csv("bad"));
    const row = (await c.engagements.today()).waiting.find((r) => r.id === e.id)!;
    expect(row.documents.map((d) => [d.short, d.status])).toEqual([["Sales", "ok"], ["Purchases", "missing"], ["Bank", "issue"], ["GSTR-2B", "missing"]]);
  });

  it("leaves out an optional document nobody asked for, and shows it once staff do", async () => {
    const e = await openFile(c, { template: "itr", period: "2025", dueDate: "2026-12-31" });
    const shorts = async () => (await c.engagements.today()).waiting.find((r) => r.id === e.id)!.documents.map((d) => d.short);
    expect(await shorts()).toEqual(["Bank", "Income", "AIS"]);
    await c.engagements.requestDocument({ engagementId: e.id, key: "deductions", note: "LIC receipt please", actor: "Riya" });
    expect(await shorts()).toEqual(["Bank", "Income", "Deductions", "AIS"]);
  });

  it("groups by status and counts days from the date in India", async () => {
    const e = await openFile(c);
    await c.engagements.uploadFromClient(e.token, "bank_statement", csv("bad"));
    const row = (await c.engagements.today()).waiting.find((r) => r.id === e.id)!;
    // 20:00 UTC on the 18th is already the 19th in India, and the file is due on the 20th.
    expect(row).toMatchObject({ days_left: 1, items_total: 4, items_ok: 0, open_exceptions: 0 });
    expect(row.outstanding.map((o) => o.key)).toEqual(["sales_register", "purchase_register", "bank_statement", "gstr2b"]);
    const r = await readyFile(c, [diff("A", 500), diff("B", 250.5)]);
    expect((await c.engagements.today()).ready.find((x) => x.id === r.id)).toMatchObject({ open_exceptions: 2, open_amount: 750.5, outstanding: [] });
  });
});
