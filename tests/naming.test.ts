import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("uses the True-up name everywhere", () => {
  const old = new RegExp(["pak" + "ka", "\\bp" + "k_", "\\bP" + "K4\\d\\d"].join("|"), "i");
  const list = (...flags: string[]) => execFileSync("git", ["ls-files", ...flags], { encoding: "utf8" }).trim().split("\n");
  const deleted = new Set(list("-d"));
  const files = list("-co", "--exclude-standard", "--deduplicate").filter((f) => f !== "package-lock.json" && !deleted.has(f));
  expect(files.length).toBeGreaterThan(20);
  expect(files.filter((f) => old.test(f) || old.test(readFileSync(f, "utf8")))).toEqual([]);
});
