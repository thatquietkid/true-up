import Link from "next/link";
import type { ItemStatus } from "@/server/types";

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

export type ScaleState = ItemStatus;
const WORDS: Record<ScaleState, string> = { ok: "in", issue: "needs fixing", review: "needs a look", missing: "missing" };
const LOOK: Record<ScaleState, string> = {
  ok: "fill-kajal stroke-kajal",
  review: "fill-haldi-pale stroke-kajal",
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

const PLATE: Record<ScaleState, string> = {
  ok: "fill-kajal stroke-haldi",
  review: "fill-haldi-pale stroke-kajal",
  issue: "fill-kumkum stroke-haldi",
  missing: "fill-transparent stroke-kumkum [stroke-dasharray:5_4]",
};
const ON: Record<ScaleState, string> = { ok: "text-chuna", review: "text-kajal", issue: "text-white", missing: "text-kumkum-ink" };

/** A file's documents as overlapping plates with their names on them. A missing one is a hole: the ground shows through. */
export function Hide({ documents, className = "" }: { documents: { label: string; short: string; status: ScaleState }[]; className?: string }) {
  return (
    <ul className={`flex ${className}`} aria-label="Documents">
      {documents.map((d, i) => (
        <li key={d.label} title={`${d.label}: ${WORDS[d.status]}`} className="relative -mr-[2.5%] aspect-[10/11] min-w-0 flex-1 [container-type:inline-size]" style={{ zIndex: documents.length - i }}>
          <svg viewBox="-2 -2 104 114" className="absolute inset-0 size-full" aria-hidden>
            <path d="M50 1C78 9 97 30 97 55C97 82 76 101 50 110C24 101 3 82 3 55C3 30 22 9 50 1Z" strokeWidth="3" className={`transition-[fill,stroke] duration-500 ${PLATE[d.status]}`} />
          </svg>
          <span className={`absolute inset-0 flex items-center justify-center px-1 text-center text-[clamp(0.72rem,17cqw,1.15rem)] leading-tight font-semibold transition-colors duration-500 ${ON[d.status]}`}>{d.short}</span>
          <span className="sr-only">: {WORDS[d.status]}</span>
        </li>
      ))}
    </ul>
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
