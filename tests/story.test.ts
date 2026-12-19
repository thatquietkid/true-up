import { describe, expect, it } from "vitest";
import { checks } from "../src/checks";
import { BEATS, STEPS } from "../src/components/landing/story";
import { sample } from "./helpers";

const NOV = { start: "2026-11-01", end: "2026-11-30" };
const register = (path: string) => checks.checkFile({ kind: "purchase_register", ...sample(path) }, NOV);

describe("the landing page's demo", () => {
  it("shows the WhatsApp message True-up really writes", () => {
    const text = checks.buildNudge(["Purchase register"], "https://true-up.example/upload/link");
    expect(BEATS[0].message).toEqual(text.split("\n").slice(0, -1));
  });

  it("shows the answer the client really gets for a bill entered twice", async () => {
    const problem = (await register("issues/duplicate.csv")).find((r) => r.status === "fail")!;
    expect(BEATS.find((b) => b.register === "issue")?.answer).toBe(problem.message);
    expect((await register("clean/register.csv")).every((r) => r.status === "pass")).toBe(true);
  });

  it("ends with a complete file, and only then calls it ready", () => {
    expect(BEATS.map((b) => b.ready)).toEqual(BEATS.map((b) => b.register === "ok"));
    expect(BEATS.at(-1)).toMatchObject({ register: "ok", ready: true });
  });

  it("gives every step at least one beat, in order", () => {
    const order = BEATS.map((b) => b.step);
    expect(order).toEqual([...order].sort());
    expect(new Set(order).size).toBe(STEPS.length);
  });
});
