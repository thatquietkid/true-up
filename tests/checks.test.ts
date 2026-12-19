import { describe, expect, it } from "vitest";
import { checks } from "../src/checks";
import type { DocKind } from "../src/contracts";
import { sample } from "./helpers";

const nov = { start: "2026-11-01", end: "2026-11-30" };
const run = async (kind: DocKind, path: string) => checks.checkFile({ kind, ...sample(path) }, nov);
const bad = async (kind: DocKind, path: string) => (await run(kind, path)).filter((r) => r.status !== "pass");

describe("the checks engine, connected", () => {
  it.each([
    ["bank_statement", "clean/bank.csv"],
    ["purchase_register", "clean/register.csv"],
    ["gstr2b", "clean/gstr2b.csv"],
    ["msme_list", "clean/udyam.csv"],
  ] as const)("passes a clean %s", async (kind, path) => {
    expect(await run(kind, path)).not.toHaveLength(0);
    expect(await bad(kind, path)).toEqual([]);
  });

  it.each([
    ["bank_statement", "issues/partial.csv", "warn", "bank_coverage"],
    ["bank_statement", "issues/balance.csv", "fail", "bank_balance"],
    ["purchase_register", "issues/duplicate.csv", "fail", "duplicate_invoice"],
    ["purchase_register", "issues/checksum.csv", "fail", "gstin_checksum"],
    ["msme_list", "issues/udyam.csv", "fail", "udyam_format"],
  ] as const)("finds the problem in %s %s", async (kind, path, status, check) => {
    expect(await bad(kind, path)).toMatchObject([{ status, check }]);
  });

  it("rejects a PDF sent where a CSV is needed", async () => {
    const pdf = { kind: "bank_statement" as const, name: "nov.pdf", mimeType: "application/pdf", bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0xff, 0xfe, 0x00]) };
    expect(await checks.checkFile(pdf, nov)).toMatchObject([{ status: "fail", message: expect.stringContaining("CSV") }]);
  });

  it("accepts documents it has no check for and says so, including sales to buyers without a GSTIN", async () => {
    const b2c = { ...sample("clean/register.csv"), bytes: new TextEncoder().encode("GSTIN,Invoice No,Invoice Value\n,S-1,500") };
    for (const kind of ["sales_register", "other"] as const) {
      expect(await checks.checkFile({ kind, ...b2c }, nov)).toEqual([
        { check: "received", status: "pass", message: "Received. Your accountant will look at this one." },
      ]);
    }
  });

  it("matches the purchase register with GSTR-2B", async () => {
    const found = await checks.reconcile({ kind: "purchase_register", ...sample("clean/register.csv") }, { kind: "gstr2b", ...sample("issues/gstr2b.csv") });
    expect(found.map((x) => [x.source, x.severity, x.amount])).toEqual([["gstr2b", "med", 100], ["gstr2b", "high", 300.25], ["register", "med", 300.25]]);
  });
});
