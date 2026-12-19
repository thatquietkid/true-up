/**
 * True-up's animal, drawn as text. A pangolin's armour only works with every scale in place, and so does a client file.
 * A missing document is a missing scale: it leaves the body layer and appears, solid, in the gap layer.
 */

type Point = { x: number; y: number };
type Vertebra = Point & { r: number };

/** Snout to tail tip, walking left. One unit is the width of the animal without its tail tip. */
const SPINE: Vertebra[] = [
  { x: 0.0, y: 0.69, r: 0.011 },
  { x: 0.045, y: 0.665, r: 0.021 },
  { x: 0.095, y: 0.625, r: 0.036 },
  { x: 0.15, y: 0.575, r: 0.055 },
  { x: 0.225, y: 0.515, r: 0.084 },
  { x: 0.32, y: 0.45, r: 0.125 },
  { x: 0.43, y: 0.415, r: 0.152 },
  { x: 0.54, y: 0.425, r: 0.152 },
  { x: 0.64, y: 0.475, r: 0.126 },
  { x: 0.74, y: 0.545, r: 0.1 },
  { x: 0.86, y: 0.605, r: 0.079 },
  { x: 0.99, y: 0.625, r: 0.056 },
  { x: 1.1, y: 0.6, r: 0.032 },
  { x: 1.18, y: 0.56, r: 0.012 },
];
/** Near legs are dark, far legs lighter. Each is a line with a thickness. */
const LEGS = [
  { from: { x: 0.285, y: 0.53 }, to: { x: 0.235, y: 0.7 }, r: 0.034, shade: 0.72 },
  { from: { x: 0.615, y: 0.53 }, to: { x: 0.63, y: 0.7 }, r: 0.042, shade: 0.72 },
  { from: { x: 0.37, y: 0.53 }, to: { x: 0.35, y: 0.685 }, r: 0.027, shade: 0.3 },
  { from: { x: 0.53, y: 0.53 }, to: { x: 0.505, y: 0.685 }, r: 0.032, shade: 0.3 },
];
const EYE = { x: 0.088, y: 0.613, r: 0.0085 };
const EAR = { x: 0.142, y: 0.555, r: 0.014 };
const HEAD_ENDS = 0.17;
const SCALE_LENGTH = 0.06;
const SCALE_WIDTH = 0.5;

/** Light to dark. Figures from a ledger carry the middle of the range. */
const RAMP = " .,:;~+=i1735290648#%@";
const CELL_ASPECT = 0.6;
const WORLD = { left: -0.015, width: 1.21, top: 0.245, height: 0.49 };

export type ScaleId = `${number}:${number}`;
/** On the flank, where scales look largest, clear of the headline and the card on the landing page. */
export const HERO_GAP: ScaleId = "5:0";

const samples = (() => {
  const out: (Vertebra & { u: number })[] = [];
  let u = 0;
  const at = (i: number) => SPINE[Math.min(SPINE.length - 1, Math.max(0, i))];
  for (let i = 0; i < SPINE.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < 24; s++) {
      const t = s / 24;
      const mix = (k: "x" | "y" | "r") =>
        0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      const p = { x: mix("x"), y: mix("y"), r: mix("r") };
      const last = out.at(-1);
      if (last) u += Math.hypot(p.x - last.x, p.y - last.y);
      out.push({ ...p, u });
    }
  }
  return out;
})();
const HEAD_U = samples.find((s) => s.x >= HEAD_ENDS)!.u;

/** How far along the spine (u) and around the body (v, -1 at the back to 1 at the belly) a point lies. */
function onBody(x: number, y: number) {
  let best = { depth: -1, u: 0, v: 0 };
  for (let i = 1; i < samples.length; i++) {
    const s = samples[i];
    const depth = 1 - Math.hypot(x - s.x, y - s.y) / s.r;
    if (depth <= best.depth) continue;
    const prev = samples[i - 1];
    const side = (s.x - prev.x) * (y - s.y) - (s.y - prev.y) * (x - s.x);
    best = { depth, u: s.u, v: Math.sign(side) * (1 - depth) };
  }
  return best.depth >= 0 ? best : null;
}

/** The scale covering a point. Each row overlaps the one behind it, as roof tiles do. */
function scaleAt(u: number, v: number) {
  const around = Math.asin(Math.max(-1, Math.min(1, v))) / SCALE_WIDTH;
  const row = Math.floor((u - HEAD_U) / SCALE_LENGTH);
  for (let k = row - 1; k <= row; k++) {
    const column = Math.round(around + (k % 2 ? 0.5 : 0));
    const across = Math.abs(around + (k % 2 ? 0.5 : 0) - column) * 2;
    const along = ((u - HEAD_U) / SCALE_LENGTH - k) / (1.72 - 0.78 * across * across);
    if (along >= 0 && along <= 1) return { id: `${k}:${column}` as ScaleId, along, across };
  }
  return null;
}

const toLine = (p: Point, a: Point, b: Point) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return { distance: Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t), t };
};

export function drawPangolin({ cols, rows, missing = [] }: { cols: number; rows: number; missing?: readonly ScaleId[] }) {
  const gone = new Set(missing);
  // Fit the animal inside the grid without stretching it.
  const unit = Math.max(WORLD.width / cols, (WORLD.height / rows) * CELL_ASPECT);
  const left = WORLD.left - (cols * unit - WORLD.width) / 2;
  const top = WORLD.top - ((rows * unit) / CELL_ASPECT - WORLD.height) / 2;
  const body: string[] = [];
  const gap: string[] = [];

  for (let row = 0; row < rows; row++) {
    let ink = "";
    let hole = "";
    for (let col = 0; col < cols; col++) {
      const p = { x: left + (col + 0.5) * unit, y: top + ((row + 0.5) * unit) / CELL_ASPECT };
      let shade = 0;
      let outline = " ";
      const hit = onBody(p.x, p.y);
      if (hit) {
        const light = 0.5 + 0.5 * hit.v;
        const scale = hit.u > HEAD_U ? scaleAt(hit.u, hit.v) : null;
        if (scale && gone.has(scale.id)) {
          outline = "█";
        } else if (scale) {
          // Pale in the middle, dark along the free edge and where it slides under its neighbours.
          const rim = Math.min(1, Math.max(0, scale.along - 0.6) / 0.26);
          const root = Math.max(0, 0.2 - scale.along) / 0.2;
          shade = 0.05 + 0.2 * light * light + 0.1 * scale.across + 0.88 * rim + 0.25 * root;
        } else {
          shade = 0.12 + 0.3 * light + (hit.depth < 0.3 ? 0.45 : 0);
          if (Math.hypot(p.x - EAR.x, p.y - EAR.y) < EAR.r) shade = 0.9;
          const eye = Math.hypot(p.x - EYE.x, p.y - EYE.y) / EYE.r;
          if (eye < 1) shade = 1;
          else if (eye < 1.9) shade = 0.05;
        }
      } else {
        for (const leg of LEGS) {
          const { distance, t } = toLine(p, leg.from, leg.to);
          // Digging claws: the foot spreads forward and splits at the ground.
          const claws = t >= 1 && Math.sin(p.x * 260) > 0.15;
          const edge = distance / (leg.r * (1 - 0.18 * t));
          if (edge < 1 && !claws) { shade = leg.shade * (0.45 + 0.55 * edge * edge); break; }
        }
      }
      ink += RAMP[Math.round(Math.max(0, Math.min(1, shade)) * (RAMP.length - 1))];
      hole += outline;
    }
    body.push(ink);
    gap.push(hole);
  }
  return { body: body.join("\n"), gap: gap.join("\n") };
}
