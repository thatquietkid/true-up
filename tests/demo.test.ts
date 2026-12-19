import { beforeAll, describe, expect, it } from "vitest";
import { checks } from "../src/checks";
import { seedDemo } from "../src/server/demo";
import { engagementService } from "../src/server/engagement";
import type { Board, BoardRow, EngagementStatus } from "../src/server/types";
import { setup, type Ctx } from "./helpers";

let c: Ctx;
let app: Parameters<typeof seedDemo>[0];
let board: Board;
beforeAll(async () => {
  c = await setup();
  const files = { save: async (p: string, b: Uint8Array) => void c.stored.set(p, b), read: async (p: string) => c.stored.get(p)! };
  // The real checks engine, so the demo shows what the product really says.
  app = { engagements: engagementService({ db: c.db, files, checks, appUrl: () => "https://true-up.test", firm: c.deps.firm, now: () => new Date("2026-12-19T04:00:00Z") }), review: c.review };
  await seedDemo(app);
  board = await app.engagements.today();
});
const row = (status: EngagementStatus, name: string): BoardRow => {
  const found = board[status].find((r) => r.client_name === name);
  if (!found) throw new Error(`${name} is not in ${status}`);
  return found;
};

describe("demo firm", () => {
  it("has seven clients, with every column of the board in use", () => {
    expect(Object.fromEntries(Object.entries(board).map(([k, rows]) => [k, rows.length]))).toEqual({ waiting: 3, ready: 1, in_prep: 1, in_review: 1, approved: 1 });
  });

  it("shows a client who has sent nothing, with a nudge ready", async () => {
    const r = row("waiting", "Sharma Traders");
    expect(r).toMatchObject({ items_ok: 0, days_left: 1 });
    expect(await app.engagements.draftNudge(r.id)).toContain("• Bank statement");
  });

  it("shows a bank statement that stops on the 22nd", () => {
    expect(row("waiting", "Verma Foods").outstanding).toMatchObject([{ key: "bank_statement", status: "review", note: expect.stringContaining("23 to 30 Nov 2026") }]);
  });

  it("shows a register the client must fix", () => {
    expect(row("waiting", "Gupta Steel").outstanding).toContainEqual(expect.objectContaining({ key: "purchase_register", status: "issue" }));
  });

  it("shows a ready file with GSTR-2B differences to work through", () => {
    expect(row("ready", "Lakshmi Textiles")).toMatchObject({ open_exceptions: 3, open_amount: 700.5 });
  });

  it("shows prep half done, a file awaiting review and an approved one", async () => {
    const prep = await app.engagements.get(row("in_prep", "Patel Electricals").id);
    expect(prep.exceptions.map((x) => x.status).sort()).toEqual(["accepted", "open", "open"]);
    const review = await app.engagements.get(row("in_review", "Nair Exports").id);
    expect(review).toMatchObject({ prepared_by: review.assignee, approved_by: null });
    const done = await app.engagements.get(row("approved", "Khan Motors").id);
    expect(done.approved_by).toBe(done.reviewer);
    expect(done.prepared_by).not.toBe(done.approved_by);
  });

  it("has consent from every client who sent something", () => {
    const all = Object.values(board).flat();
    expect(all.filter((r) => r.consent === "none").map((r) => r.client_name)).toEqual(["Sharma Traders"]);
  });

  it("refuses to run when there are already clients", async () => {
    await expect(seedDemo(app)).rejects.toThrow("already has clients");
    expect(await app.engagements.listClients()).toHaveLength(7);
  });
});
