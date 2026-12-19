import { expect, it } from "vitest";
import { checks } from "../src/checks";
import { engagementService } from "../src/server/engagement";
import { openFile, sample, setup } from "./helpers";

it("checks the actual PDF upload and reopens a ready file after a bad replacement", async () => {
  const c = await setup();
  try {
    const service = engagementService({ ...c.deps, checks });
    const e = await openFile(c);
    const request = await service.clientView(e.token);
    expect(request.items.find(item => item.key === "bank_statement")?.hint).toMatch(/PDF/);
    const bank = (path: string) => service.uploadFromClient(e.token, "bank_statement", {
      ...sample(path), mimeType: "application/pdf",
    });
    await service.uploadFromClient(e.token, "sales_register", sample("clean/register.csv"));
    await service.uploadFromClient(e.token, "purchase_register", sample("clean/register.csv"));
    await service.uploadFromFirm(e.id, "gstr2b", sample("clean/gstr2b.csv"), "Riya");
    const partial = await bank("issues/partial.pdf");
    expect(JSON.stringify(partial)).toContain("23 to 30 Nov");
    expect((await service.get(e.id)).status).toBe("waiting");
    await bank("clean/bank.pdf");
    expect((await service.get(e.id)).status).toBe("ready");
    const broken = await bank("issues/balance.pdf");
    expect(JSON.stringify(broken)).toContain("page 2");
    expect((await service.get(e.id)).status).toBe("waiting");
  } finally {
    await c.pg.close();
  }
}, 60000);
