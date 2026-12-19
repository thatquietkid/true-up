"use client";

import { useRef } from "react";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { toast } from "@/components/liquid-glass/glass-toast";

const MAX_MB = 4;

/** A button that picks one file and hands it over as the form the upload actions expect. */
export function FilePick({ label, size = "sm", className = "bg-haldi text-kajal", disabled, onPick, children }: {
  label: string; size?: "sm" | "lg"; className?: string; disabled?: boolean; onPick: (form: FormData) => void; children: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={input} type="file" className="hidden" tabIndex={-1} aria-hidden data-testid={label}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          // The server checks again. Saying it here saves a slow upload on a phone.
          if (file.size > MAX_MB * 1024 * 1024) return void toast.error(`This file is larger than ${MAX_MB} MB. Please send a smaller one.`);
          const form = new FormData();
          form.set("file", file);
          onPick(form);
        }} />
      <GlassButton size={size} material="tinted" className={className} disabled={disabled} aria-label={label} onClick={() => input.current?.click()}>{children}</GlassButton>
    </>
  );
}
