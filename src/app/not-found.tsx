import Link from "next/link";
import { Logo } from "@/components/brand";
import { GlassButton } from "@/components/liquid-glass/glass-button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col gap-16 bg-haldi px-5 py-6 sm:px-10">
      <Logo />
      <div>
        <h1 className="text-title">There is nothing at this address</h1>
        <p className="mt-3 max-w-[40ch] text-lg">The file may have been removed, or the link may be incomplete.</p>
        <GlassButton asChild material="tinted" className="mt-6 bg-kajal text-chuna"><Link href="/today">Go to today&apos;s files</Link></GlassButton>
      </div>
    </main>
  );
}
