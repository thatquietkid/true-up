import Link from "next/link";

const SCALE = "M10 1C17 5 19.2 10.5 19.2 16C19.2 23 15 28 10 31C5 28 .8 23 .8 16C.8 10.5 3 5 10 1Z";

/** Armour up close: two scales behind, one in front, nothing between them. */
export function Mark({ className = "h-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={`w-auto ${className}`} aria-hidden>
      <g fill="currentColor">
        <path d={SCALE} transform="translate(0 1)" opacity=".55" />
        <path d={SCALE} transform="translate(20 1)" opacity=".55" />
        <path d={SCALE} transform="translate(8 8) scale(1.2 1)" />
      </g>
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2.5 ${className}`} aria-label="True-up home">
      <Mark />
      <span className="font-display text-[1.5rem] leading-none font-bold tracking-tight [font-stretch:115%]">True-up</span>
    </Link>
  );
}

export type ScaleState = "ok" | "issue" | "review" | "missing";
const WORDS: Record<ScaleState, string> = { ok: "in", issue: "needs fixing", review: "needs a look", missing: "missing" };
const LOOK: Record<ScaleState, string> = {
  ok: "fill-kajal stroke-kajal",
  review: "fill-haldi stroke-kajal",
  issue: "fill-kumkum stroke-kumkum",
  missing: "fill-transparent stroke-kumkum [stroke-dasharray:3_2.4]",
};

/** One document as one scale. Filled means it is in; a dashed red outline means it is missing. */
export function Scale({ state, className = "h-7" }: { state: ScaleState; className?: string }) {
  return (
    <svg viewBox="-1 0 22 32" className={`w-auto shrink-0 ${className}`} aria-hidden>
      <path d={SCALE} strokeWidth="1.8" className={LOOK[state]} />
    </svg>
  );
}

/** A file's documents as a row of armour. */
export function Armour({ items, className = "h-8" }: { items: { label: string; state: ScaleState }[]; className?: string }) {
  const label = items.map((i) => `${i.label}: ${WORDS[i.state]}`).join(", ");
  return (
    <span role="img" aria-label={label} title={label} className="inline-flex -space-x-1">
      {items.map((i) => <Scale key={i.label} state={i.state} className={className} />)}
    </span>
  );
}

/** The pangolin as page text, so the glass above it has something to bend. */
export function Art({ body, gap, className = "", children }: { body: string; gap?: string; className?: string; children?: React.ReactNode }) {
  return (
    <div aria-hidden className={`art ${className}`}>
      <pre>{body}</pre>
      {gap && <pre className="gap-call absolute inset-0 text-kumkum">{gap}</pre>}
      {children}
    </div>
  );
}
