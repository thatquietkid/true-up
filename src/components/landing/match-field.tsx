"use client";

import { useEffect, useRef } from "react";
import { LEDGER, place } from "@/brand/match";

const SPEED = 30;
const ROWS_ON_SCREEN = 12;

/**
 * Two sets of records moving up the screen and locking together. Real page text, so the glass above it bends it.
 * Still when `moving` is false or the visitor prefers less motion. `complete` gives every open record its other half.
 */
export function MatchField({ moving = true, complete = false, className = "" }: { moving?: boolean; complete?: boolean; className?: string }) {
  const field = useRef<HTMLDivElement>(null);
  const clock = useRef(0);

  useEffect(() => {
    const box = field.current!;
    const rows = [...box.querySelectorAll<HTMLElement>("[data-row]")];
    const still = !moving || matchMedia("(prefers-reduced-motion: reduce)").matches;
    let height = 0, pitch = 0, reach = 0, frame = 0, before = 0;

    const measure = () => {
      height = box.clientHeight;
      pitch = Math.max(52, height / ROWS_ON_SCREEN);
      reach = box.clientWidth * 0.14;
    };
    const draw = () => {
      const loop = Math.max(pitch * rows.length, height + pitch);
      rows.forEach((el, i) => {
        const y = (((i * pitch - clock.current * SPEED) % loop) + loop) % loop - pitch;
        const kind = complete ? "match" : LEDGER[i].kind;
        const { apart, joined } = place(1 - (y + pitch / 2) / height, kind);
        const x = (apart * reach).toFixed(1);
        const [left, right] = el.children as unknown as HTMLElement[];
        el.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`;
        left.style.transform = `translate3d(-${kind === "missing" ? "0" : x}px,0,0)`;
        right.style.transform = `translate3d(${kind === "missing" ? "0" : x}px,0,0)`;
        const state = kind === "missing" ? "open" : joined ? "joined" : "apart";
        if (el.dataset.state !== state) el.dataset.state = state;
      });
    };
    const tick = (now: number) => {
      // A tab left in the background must not jump when it comes back.
      clock.current += Math.min(0.05, (now - (before || now)) / 1000);
      before = now;
      draw();
      frame = requestAnimationFrame(tick);
    };

    const resized = new ResizeObserver(() => { measure(); draw(); });
    resized.observe(box);
    measure();
    draw();
    if (!still) frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); resized.disconnect(); };
  }, [moving, complete]);

  return (
    <div ref={field} aria-hidden className={`match-field overflow-hidden select-none ${className}`}>
      {LEDGER.map((r) => (
        <div key={r.ref} data-row data-state="apart" className="match-row">
          <div className="match-half justify-between rounded-l-lg pr-4 pl-4">
            <span><span className="font-semibold">{r.ref}</span><span className="ml-3 opacity-65 max-sm:hidden">{r.name}</span></span>
            <span>{r.amount}</span>
          </div>
          <div className="match-half justify-between rounded-r-lg pr-4 pl-4">
            <span className="match-found">{r.amount}</span>
            <span className="match-found font-semibold">{r.ref}</span>
            <span className="match-lost font-semibold">Not on the portal</span>
          </div>
        </div>
      ))}
    </div>
  );
}
