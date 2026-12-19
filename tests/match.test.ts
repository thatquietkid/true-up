import { describe, expect, it } from "vitest";
import { LEDGER, place } from "../src/brand/match";

const steps = Array.from({ length: 101 }, (_, i) => i / 100);

describe("the matching system in the hero", () => {
  it("brings the two sides of a record together and keeps them together", () => {
    expect(place(0, "match")).toMatchObject({ apart: 1, joined: false });
    expect(place(0.7, "match")).toMatchObject({ apart: 0, joined: true });
    const apart = steps.map((p) => place(p, "match").apart);
    expect(apart.every((a, i) => i === 0 || a <= apart[i - 1])).toBe(true);
    expect(steps.filter((p) => p >= 0.7).every((p) => place(p, "match").joined)).toBe(true);
  });

  it("does the joining in the upper half of the screen, clear of the card", () => {
    expect(place(0.5, "match")).toMatchObject({ joined: false });
    expect(place(0.5, "match").apart).toBeGreaterThan(0.5);
  });

  it("leaves a missing record open where the others have matched", () => {
    expect(steps.some((p) => place(p, "missing").joined)).toBe(false);
    expect(place(0.6, "missing").apart).toBe(1);
  });

  it("has mostly matches, with a few gaps that never sit side by side", () => {
    const gaps = LEDGER.map((r, i) => (r.kind === "missing" ? i : -1)).filter((i) => i >= 0);
    expect(gaps.length).toBeGreaterThanOrEqual(2);
    expect(gaps.length / LEDGER.length).toBeLessThan(0.3);
    expect(gaps.every((g) => LEDGER[(g + 1) % LEDGER.length].kind === "match")).toBe(true);
    expect(new Set(LEDGER.map((r) => r.ref)).size).toBe(LEDGER.length);
  });
});
