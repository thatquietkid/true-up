import { describe, expect, it } from "vitest";
import { drawPangolin, HERO_GAP } from "../src/brand/pangolin";

const size = { cols: 150, rows: 64 };
const inked = (layer: string) => layer.replace(/\s/g, "").length;

describe("pangolin", () => {
  it("fills exactly the grid it is given", () => {
    for (const layer of Object.values(drawPangolin(size))) {
      const lines = layer.split("\n");
      expect(lines).toHaveLength(64);
      expect(new Set(lines.map((l) => l.length))).toEqual(new Set([150]));
    }
  });

  it("is the same every time, so the server and the browser agree", () => {
    expect(drawPangolin(size)).toEqual(drawPangolin(size));
  });

  it("has no gap when nothing is missing", () => {
    expect(inked(drawPangolin(size).gap)).toBe(0);
  });

  it("shows a gap where a scale is missing, and takes that scale out of the body", () => {
    const whole = drawPangolin(size);
    const open = drawPangolin({ ...size, missing: [HERO_GAP] });
    expect(inked(open.gap)).toBeGreaterThan(8);
    expect(inked(open.body)).toBeLessThan(inked(whole.body));
    const overlap = [...open.gap].some((ch, i) => ch.trim() && open.body[i]!.trim());
    expect(overlap).toBe(false);
  });
});
