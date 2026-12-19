import { expect, it } from "vitest";
import { checks } from "../src/checks";
import { entryAt, STORY } from "../src/components/landing/story-data";
import { engagementService } from "../src/server/engagement";
import { agree, sample, setup } from "./helpers";

it("the landing page's log is word for word what True-up writes when those files are sent", async () => {
  const c = await setup();
  const app = engagementService({ ...c.deps, checks });
  const client = await app.createClient({ name: "Sharma Traders" });
  const e = await app.open({ clientId: client.id, template: "gst_monthly", period: "2026-11", assignee: "Riya", reviewer: "Amit", actor: "Amit" });
  await agree(c, e.token);
  const send = (key: string, path: string, name: string) => app.uploadFromClient(e.token, key, { ...sample(path), name });
  const scales = async () => (await app.get(e.id)).items.map((i) => i.status);

  const seen = [await scales()];
  const after = async (work: Promise<unknown>) => { await work; seen.push(await scales()); };
  await after(send("purchase_register", "issues/duplicate.csv", "bills.csv"));
  await after(send("purchase_register", "clean/register.csv", "bills-fixed.csv"));
  await after(send("sales_register", "clean/register.csv", "sales.csv"));
  await after(send("bank_statement", "issues/partial.csv", "statement.csv"));
  await after(app.confirmDocument({ engagementId: e.id, key: "bank_statement", note: "Shop was shut for a family wedding", actor: "Riya" }));
  await after(app.uploadFromFirm(e.id, "gstr2b", sample("clean/gstr2b.csv"), "Riya"));
  seen.push(seen.at(-1)!);

  const log = (await app.get(e.id)).events.map((v) => ({ who: v.actor, says: v.message })).reverse()
    .filter((v) => !v.says.startsWith("Agreed to") && !v.says.startsWith("Matched"));
  expect(STORY.map(({ who, says }) => ({ who, says }))).toEqual(log);
  expect(STORY.map((s) => s.scales)).toEqual(seen);
});

it("shows the last entry that has passed the reading line, however far the page jumped", () => {
  expect(entryAt([900, 1200, 1500], 500)).toBe(0);
  expect(entryAt([-300, 200, 480, 700], 500)).toBe(2);
  expect(entryAt([-2000, -1500, -900, -400], 500)).toBe(3);
});
