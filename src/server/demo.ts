import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { engagementService } from "./engagement";
import { AppError } from "./errors";
import type { reviewService } from "./review";
import type { Engagement } from "./types";

type App = { engagements: ReturnType<typeof engagementService>; review: ReturnType<typeof reviewService> };

const STAFF = "Riya (Article)";
const SENIOR = "Amit (Senior)";

/**
 * Seven made-up clients for November 2026, matching the dates in backend/samples.
 * Everything goes through the normal services, so each check, status and log entry is real.
 */
export async function seedDemo({ engagements, review }: App): Promise<void> {
  if ((await engagements.listClients()).length) throw new AppError("conflict", "This database already has clients, so the demo was not added");

  const sample = async (path: string) => ({
    name: path.split("/")[1], mimeType: "text/csv", bytes: new Uint8Array(await readFile(join(process.cwd(), "backend/samples", path))),
  });

  async function open(name: string): Promise<Engagement> {
    const client = await engagements.createClient({ name });
    return engagements.open({ clientId: client.id, template: "gst_monthly", period: "2026-11", assignee: STAFF, reviewer: SENIOR, actor: SENIOR });
  }
  /** Sends all four documents, clean unless told otherwise. */
  async function fill(e: Engagement, { bank = "clean/bank.csv", register = "clean/register.csv", gstr2b = "clean/gstr2b.csv" } = {}) {
    const { notice } = await engagements.clientView(e.token);
    await engagements.giveConsent(e.token, { person: `Owner, ${e.client.name}`, noticeVersion: notice.version });
    await engagements.uploadFromClient(e.token, "sales_register", await sample("clean/register.csv"));
    await engagements.uploadFromClient(e.token, "purchase_register", await sample(register));
    await engagements.uploadFromClient(e.token, "bank_statement", await sample(bank));
    return engagements.uploadFromFirm(e.id, "gstr2b", await sample(gstr2b), STAFF);
  }
  const move = (e: Engagement, action: "start" | "submit" | "approve", actor = STAFF) => review.move({ engagementId: e.id, action, actor });

  await open("Sharma Traders");
  await fill(await open("Verma Foods"), { bank: "issues/partial.csv" });
  await fill(await open("Gupta Steel"), { register: "issues/duplicate.csv" });
  await fill(await open("Lakshmi Textiles"), { gstr2b: "issues/gstr2b.csv" });

  const patel = await fill(await open("Patel Electricals"), { gstr2b: "issues/gstr2b.csv" });
  await move(patel, "start");
  await review.settleException({ exceptionId: patel.exceptions[0].id, decision: "accepted", note: "Supplier files quarterly. Claim when it appears.", actor: STAFF });

  const nair = await fill(await open("Nair Exports"));
  await move(nair, "start");
  await move(nair, "submit");

  const khan = await fill(await open("Khan Motors"));
  await move(khan, "start");
  await move(khan, "submit");
  await move(khan, "approve", SENIOR);
}
