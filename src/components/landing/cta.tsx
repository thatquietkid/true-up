"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { GlassButton } from "@/components/liquid-glass/glass-button";

type Glass = typeof GlassButton;
const SIZE = { md: "h-10 px-5 text-sm", lg: "h-12 px-6 text-[15px]" };

let loaded: Glass | null = null;

/** Starting the glass engine blocks a phone for seconds, so only mouse users get it, once the page has settled. */
function useGlass(): Glass | null {
  const [glass, setGlass] = useState<Glass | null>(() => loaded);
  useEffect(() => {
    if (loaded) return void setGlass(() => loaded);
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let live = true;
    const start = () => import("@/components/liquid-glass/glass-button").then((m) => { loaded = m.GlassButton; if (live) setGlass(() => loaded); }, () => {});
    const wait = setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(start) : start()), 1500);
    return () => { live = false; clearTimeout(wait); };
  }, []);
  return glass;
}

/** The landing page's button: plain at first, glass when the visitor's computer has loaded it. `className` sets its colours. */
export function Cta({ href, size = "lg", className = "", children, ...button }: { href?: string; size?: "md" | "lg"; className?: string } & Pick<React.ComponentProps<"button">, "disabled" | "aria-label" | "children"> & { onClick?: () => void }) {
  const Glass = useGlass();
  if (Glass) {
    return href
      ? <Glass asChild size={size} material="tinted" className={className}><Link href={href}>{children}</Link></Glass>
      : <Glass size={size} material="tinted" className={className} {...button}>{children}</Glass>;
  }
  const plain = `inline-flex cursor-pointer items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-[scale,opacity] duration-150 active:scale-[0.97] disabled:opacity-60 ${SIZE[size]} ${className}`;
  return href ? <Link href={href} className={plain}>{children}</Link> : <button type="button" className={plain} {...button}>{children}</button>;
}
