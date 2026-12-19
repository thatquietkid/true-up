"use client";

import { useEffect, useRef } from "react";
import { LEDGER, place } from "@/brand/match";

const SPEED = 30;
const ROWS_ON_SCREEN = 12;
const SAMPLES = 60;

/**
 * Two sets of records moving up the screen and locking together.
 * Every moving part is a transform or an opacity handed to the browser once, so it runs on the graphics chip
 * and the page does no work per frame. It stops while it is off screen, when `moving` is false, and for
 * visitors who prefer less motion. `complete` gives every open record its other half.
 */
export function MatchField({ moving = true, complete = false, className = "" }: { moving?: boolean; complete?: boolean; className?: string }) {
  const field = useRef<HTMLDivElement>(null);
  const running = useRef<Animation[]>([]);
  const seen = useRef(true);
  const play = useRef(moving);

  useEffect(() => {
    const box = field.current!;
    const less = matchMedia("(prefers-reduced-motion: reduce)");
    const settle = () => { for (const a of running.current) if (play.current && seen.current && !less.matches) a.play(); else a.pause(); };

    const build = () => {
      const height = box.clientHeight;
      if (!height) return;
      const rows = [...box.querySelectorAll<HTMLElement>("[data-row]")];
      const pitch = Math.max(52, height / ROWS_ON_SCREEN);
      const reach = box.clientWidth * 0.14;
      const loop = Math.max(pitch * rows.length, height + pitch);
      const duration = (loop / SPEED) * 1000;
      const at = Number(running.current[0]?.currentTime ?? 0);
      for (const a of running.current) a.cancel();

      const path = (kind: "match" | "missing") => Array.from({ length: SAMPLES + 1 }, (_, i) => {
        const y = loop - pitch - (i / SAMPLES) * loop;
        return place(1 - (y + pitch / 2) / height, kind);
      });
      const found = path("match");
      const slide = (sign: 1 | -1) => found.map(({ apart }) => ({ transform: `translate3d(${(sign * apart * reach).toFixed(1)}px,0,0)` }));
      const [toLeft, toRight, light] = [slide(-1), slide(1), found.map(({ joined }) => ({ opacity: joined ? 1 : 0 }))];

      running.current = rows.flatMap((row, i) => {
        const matched = complete || LEDGER[i].kind === "match";
        row.dataset.open = String(!matched);
        // Each row starts further along the same loop.
        const timing = { duration, iterations: Infinity, delay: -((loop - pitch - i * pitch + loop) % loop) / loop * duration };
        const rise = row.animate([{ transform: `translate3d(0,${loop - pitch}px,0)` }, { transform: `translate3d(0,${-pitch}px,0)` }], timing);
        if (!matched) return [rise];
        const [left, right] = row.querySelectorAll<HTMLElement>(".match-half");
        const lit = row.querySelector<HTMLElement>(".match-lit")!;
        return [rise, left.animate(toLeft, timing), right.animate(toRight, timing), lit.animate(light, timing)];
      });
      for (const a of running.current) a.currentTime = at;
      settle();
    };

    const resized = new ResizeObserver(build);
    const visible = new IntersectionObserver(([entry]) => { seen.current = entry.isIntersecting; settle(); });
    resized.observe(box);
    visible.observe(box);
    less.addEventListener("change", settle);
    return () => { resized.disconnect(); visible.disconnect(); less.removeEventListener("change", settle); };
  }, [complete]);

  useEffect(() => {
    play.current = moving;
    const still = !moving || !seen.current || matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const a of running.current) if (still) a.pause(); else a.play();
  }, [moving]);

  return (
    <div ref={field} aria-hidden className={`overflow-hidden select-none ${className}`}>
      {LEDGER.map((r) => (
        <div key={r.ref} data-row data-open={r.kind === "missing"} className="match-row">
          <div className="match-half rounded-l-lg">
            <span><span className="font-semibold">{r.ref}</span><span className="ml-3 opacity-65 max-sm:hidden">{r.name}</span></span>
            <span>{r.amount}</span>
          </div>
          <div className="match-half rounded-r-lg">
            <span className="match-found">{r.amount}</span>
            <span className="match-found font-semibold">{r.ref}</span>
            <span className="match-lost font-semibold">Not on the portal</span>
          </div>
          <div className="match-lit rounded-lg" />
        </div>
      ))}
    </div>
  );
}
