import { describe, expect, it } from "vitest";
import { due, rupees, shortDate, when } from "../src/lib/format";

describe("words on screen", () => {
  it("says how long is left", () => {
    expect([-3, -1, 0, 1, 12].map(due)).toEqual(["3 days late", "1 day late", "Due today", "Due tomorrow", "12 days left"]);
  });
  it("writes rupees the Indian way", () => {
    expect(rupees(1234567.5)).toBe("₹12,34,567.5");
    expect(rupees(300)).toBe("₹300");
  });
  it("shows dates as given and times in India", () => {
    expect(shortDate("2026-12-20")).toBe("20 Dec");
    expect(when("2026-12-18T20:00:00Z")).toMatch(/19 Dec.*1:30/);
  });
});
