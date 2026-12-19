"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { signOut, type Result } from "@/app/actions";
import { Logo } from "@/components/brand";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassDialog, GlassDialogContent, GlassDialogDescription, GlassDialogTitle } from "@/components/liquid-glass/glass-dialog";
import { toast } from "@/components/liquid-glass/glass-toast";
import type { Staff } from "@/server/staff";

export const MAIN = "bg-pine text-white";
/** The main button when it stands on the dark ground. */
export const ON_PINE = "bg-white text-pine";

/** Runs a server action, says what happened, and reloads the page's data. */
export function useAct() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const act = <T,>(work: () => Promise<Result<T>>, done?: string, after?: (data: T) => void) =>
    start(async () => {
      const result = await work().catch(() => null);
      if (!result?.ok) {
        if (result?.code === "signed_out") return router.push("/sign-in");
        toast.error(result?.message ?? "Could not reach True-up. Check your connection and try again.");
        return;
      }
      if (done) toast.success(done);
      after?.(result.data);
      router.refresh();
    });
  return { act, pending };
}

export function StaffHeader({ staff }: { staff: Staff }) {
  const { act, pending } = useAct();
  const router = useRouter();
  return (
    <header className="mx-auto flex max-w-[82rem] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 pt-5 sm:px-10">
      <Logo />
      <nav className="flex items-center gap-4">
        <Link href="/today" className="font-semibold underline-offset-4 hover:underline">Today</Link>
        <span className="max-sm:hidden">{staff.name}</span>
        <GlassButton size="sm" tint={0.12} className="!text-white" disabled={pending} onClick={() => act(signOut, undefined, () => router.push("/sign-in"))}>Sign out</GlassButton>
      </nav>
    </header>
  );
}

/** A question that needs a written answer. Stays open with the words in it if the action fails. */
export function AskDialog({ open, onClose, title, hint, label, confirm, pending, onSubmit }: {
  open: boolean; onClose: () => void; title: string; hint?: string; label: string; confirm: string; pending: boolean; onSubmit: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  return (
    <GlassDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <GlassDialogContent>
        <GlassDialogTitle>{title}</GlassDialogTitle>
        {hint && <GlassDialogDescription>{hint}</GlassDialogDescription>}
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); onSubmit(note); }}>
          <label className="flex flex-col gap-1.5 font-medium">
            {label}
            <textarea required maxLength={500} rows={3} value={note} onChange={(e) => setNote(e.target.value)} className="field font-normal" />
          </label>
          <div className="flex justify-end gap-2 pb-2">
            <GlassButton type="button" onClick={onClose}>Cancel</GlassButton>
            <GlassButton type="submit" material="tinted" className={MAIN} disabled={pending || !note.trim()}>{confirm}</GlassButton>
          </div>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  );
}
