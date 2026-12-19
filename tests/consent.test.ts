import { beforeAll, describe, expect, it } from "vitest";
import { engagementService } from "../src/server/engagement";
import { agree, csv, openFile, setup, type Ctx } from "./helpers";

let c: Ctx;
beforeAll(async () => { c = await setup(); });
const fresh = () => openFile(c, {}, { consent: false });
const send = (token: string) => c.engagements.uploadFromClient(token, "bank_statement", csv("good"));
const consents = async (clientId: string) =>
  (await c.pg.query<Record<string, unknown>>("select action, person, notice_version, notice from tu_consents where client_id = $1 order by id", [clientId])).rows;

describe("privacy notice", () => {
  it("tells the client everything the DPDP rules ask for", async () => {
    const { notice, consent } = await c.engagements.clientView((await fresh()).token);
    expect(consent).toEqual({ given: false, person: null, at: null });
    expect(notice.version).toMatch(/^[0-9a-f]{12}$/);
    expect(notice.data.join(" ")).toMatch(/bank/i);
    expect(notice.purpose).toContain("Test & Co");
    expect(notice.withdraw).toMatch(/this link/i);
    expect(notice.rights).toContain("help@test.example");
    expect(notice.complain).toContain("Data Protection Board of India");
    expect(notice.contact).toBe("help@test.example");
  });
});

describe("consent", () => {
  it("is needed before a client can upload, and nothing is checked or stored without it", async () => {
    const e = await fresh();
    const [stored, seen] = [c.stored.size, c.state.seen.length];
    await expect(send(e.token)).rejects.toMatchObject({ code: "consent_needed" });
    expect([c.stored.size, c.state.seen.length]).toEqual([stored, seen]);
  });

  it("is enforced by the database too", async () => {
    const e = await fresh();
    await expect(c.db.call("tu_record_upload", {
      p_engagement_id: e.id, p_key: "bank_statement", p_by: "client", p_status: "ok", p_note: null, p_file_name: "x", p_file_path: "x",
      p_file_size: 1, p_file_hash: "x", p_meta: {}, p_actor: "x",
    })).rejects.toMatchObject({ code: "consent_needed" });
  });

  it("opens uploads once given, and keeps who agreed and the exact words they saw as proof", async () => {
    const e = await fresh();
    const { notice } = await c.engagements.clientView(e.token);
    const view = await c.engagements.giveConsent(e.token, { person: " Meena Sharma ", noticeVersion: notice.version });
    expect(view.consent).toMatchObject({ given: true, person: "Meena Sharma", at: expect.any(String) });
    expect((await send(e.token)).items.find((i) => i.key === "bank_statement")?.status).toBe("ok");
    expect(await consents(e.client_id)).toEqual([{ action: "given", person: "Meena Sharma", notice_version: notice.version, notice }]);
    expect((await c.engagements.get(e.id)).events.find((v) => v.kind === "consent_given")).toMatchObject({ actor: "Meena Sharma" });
  });

  it("covers the client's next file, so they are asked only once", async () => {
    const e = await openFile(c);
    const next = await c.engagements.open({ clientId: e.client_id, template: "gst_monthly", period: "2026-12", assignee: "Riya", reviewer: "Amit", actor: "Amit" });
    expect((await c.engagements.clientView(next.token)).consent.given).toBe(true);
    await send(next.token);
  });

  it("is recorded once when the button is pressed twice", async () => {
    const e = await openFile(c);
    await agree(c, e.token);
    expect(await consents(e.client_id)).toHaveLength(1);
  });

  it("needs a name and the notice that is showing now", async () => {
    const e = await fresh();
    const { notice } = await c.engagements.clientView(e.token);
    await expect(c.engagements.giveConsent(e.token, { person: " ", noticeVersion: notice.version })).rejects.toMatchObject({ code: "invalid" });
    await expect(c.engagements.giveConsent(e.token, { person: "Meena", noticeVersion: "old" })).rejects.toMatchObject({ code: "conflict" });
    await expect(c.engagements.giveConsent("nope", { person: "Meena", noticeVersion: notice.version })).rejects.toMatchObject({ code: "not_found" });
    expect(await consents(e.client_id)).toEqual([]);
  });

  it("is asked for again when the notice changes", async () => {
    const e = await openFile(c);
    const changed = engagementService({ ...c.deps, firm: () => ({ name: "Test & Co", contact: "new@test.example" }) });
    expect((await changed.clientView(e.token)).consent.given).toBe(false);
    await expect(changed.uploadFromClient(e.token, "bank_statement", csv("good"))).rejects.toMatchObject({ code: "consent_needed" });
  });
});

describe("withdrawing", () => {
  it("takes one step, stops uploads, and tells staff", async () => {
    const e = await openFile(c);
    expect((await c.engagements.withdrawConsent(e.token)).consent.given).toBe(false);
    await expect(send(e.token)).rejects.toMatchObject({ code: "consent_needed" });
    const file = await c.engagements.get(e.id);
    expect(file.consent).toMatchObject({ action: "withdrawn", person: "Test Person" });
    expect(file.events[0]).toMatchObject({ kind: "consent_withdrawn", actor: "Test Person" });
    expect((await c.engagements.today()).waiting.find((r) => r.id === e.id)?.consent).toBe("withdrawn");
  });

  it("keeps the earlier consent as proof and can be reversed", async () => {
    const e = await openFile(c);
    await c.engagements.withdrawConsent(e.token);
    await agree(c, e.token);
    expect((await consents(e.client_id)).map((x) => x.action)).toEqual(["given", "withdrawn", "given"]);
    await send(e.token);
  });

  it("does nothing when there was no consent", async () => {
    const e = await fresh();
    await c.engagements.withdrawConsent(e.token);
    expect(await consents(e.client_id)).toEqual([]);
    expect((await c.engagements.today()).waiting.find((r) => r.id === e.id)?.consent).toBe("none");
  });
});

describe("firm uploads", () => {
  it("do not depend on the client's consent, which staff hold outside True-up", async () => {
    const e = await fresh();
    await c.engagements.uploadFromFirm(e.id, "gstr2b", csv("good"), "Riya");
  });
});
