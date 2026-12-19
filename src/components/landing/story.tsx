"use client";

import { useEffect, useRef, useState } from "react";
import { Hide } from "@/components/brand";
import { entryAt, STORY, STORY_SCALES } from "./story-data";

/** One file's activity log. The four scales beside it show the file as it stood at the entry being read. */
export function Story() {
  const list = useRef<HTMLOListElement>(null);
  const [at, setAt] = useState(0);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      setAt(entryAt([...list.current!.children].map((item) => item.getBoundingClientRect().top), innerHeight * 0.55));
    };
    const queue = () => { frame ||= requestAnimationFrame(read); };
    read();
    addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    return () => { cancelAnimationFrame(frame); removeEventListener("scroll", queue); removeEventListener("resize", queue); };
  }, []);

  const scales = STORY_SCALES.map((short, i) => ({ short, label: short, status: STORY[at].scales[i] }));

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-20">
      <div className="sticky top-0 z-10 -mx-5 bg-haldi px-5 py-4 sm:-mx-10 sm:px-10 lg:top-[26vh] lg:mx-0 lg:self-start lg:p-0">
        <Hide documents={scales} className="w-full max-w-[34rem]" />
      </div>
      <ol ref={list} className="lg:py-[18vh]">
        {STORY.map((entry, i) => (
          <li key={entry.says} data-at={i} className={`py-8 transition-opacity duration-300 sm:py-12 ${i === at ? "" : "lg:opacity-70"}`}>
            <p className="font-semibold">{entry.who}</p>
            <p className="max-w-[30ch] font-display text-[clamp(1.35rem,1rem+1.3vw,2.1rem)] leading-tight font-semibold tracking-tight">{entry.says}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
