import Link from "next/link";
import type { ItemStatus } from "@/server/types";

/** Records on two sides of a line, all in step. */
export function Mark({ className = "h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`w-auto ${className}`} aria-hidden>
      <g fill="currentColor">
        <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H15v6H4z" /><path d="M0 14.5A1.5 1.5 0 0 1 1.5 13H15v6H0z" /><path d="M7 22h8v6H8.500A1.5 1.5 0 0 1 7 26.500z" />
      </g>
      <g fill="var(--color-mint)">
        <path d="M17 4h9.500A1.5 1.5 0 0 1 28 5.500V10H17z" /><path d="M17 13h13.500a1.500 1.500 0 0 1 1.500 1.500V19H17z" /><path d="M17 22h8v4.500A1.500 1.500 0 0 1 23.500 28H17z" />
      </g>
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2.5 ${className}`} aria-label="True-up home">
      <Mark />
      <span className="font-display text-[1.45rem] leading-none font-semibold tracking-tight">True-up</span>
    </Link>
  );
}

const WORDS: Record<ItemStatus, string> = { ok: "in", issue: "needs fixing", review: "needs a look", missing: "missing" };
const LOOK: Record<ItemStatus, string> = {
  ok: "bg-mint text-pine",
  review: "bg-amber text-ink",
  issue: "bg-alert text-white",
  missing: "border-[1.5px] border-dashed border-current opacity-60",
};

/** One document's state. The sign inside says it too, so it never depends on colour alone. */
export function Slot({ state, className = "" }: { state: ItemStatus; className?: string }) {
  return (
    <span aria-hidden className={`inline-flex h-7 w-9 shrink-0 items-center justify-center rounded-md ${LOOK[state]} ${className}`}>
      {state === "ok" && <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3.500 8.500 6.500 11.500 12.500 4.500" /></svg>}
      {state === "issue" && <span className="font-bold">!</span>}
      {state === "review" && <span className="font-bold">?</span>}
    </span>
  );
}

/** All of a file's documents in one line. */
export function Slots({ items, className = "" }: { items: { label: string; state: ItemStatus }[]; className?: string }) {
  const label = items.map((i) => `${i.label}: ${WORDS[i.state]}`).join(", ");
  return (
    <span role="img" aria-label={label} title={label} className={`inline-flex gap-1 ${className}`}>
      {items.map((i) => <Slot key={i.label} state={i.state} />)}
    </span>
  );
}
