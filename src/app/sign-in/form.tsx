"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { signIn } from "@/app/actions";
import { GlassButton } from "@/components/liquid-glass/glass-button";
import { GlassCard } from "@/components/liquid-glass/glass-card";
import { MAIN } from "@/components/staff";

export function SignInForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  return (
    <GlassCard tint={0.92} blur={6} className="[--glass-tint:#ffffff] rounded-[1.75rem] p-7 text-ink">
      <h1 className="text-title">Staff sign in</h1>
      <form
        method="post"
        className="mt-5 flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          start(async () => {
            const result = await signIn({ email: String(form.get("email")), password: String(form.get("password")) }).catch(() => null);
            if (result?.ok) router.push("/today");
            else setError(result?.message ?? "Could not reach True-up. Check your connection and try again.");
          });
        }}
      >
        <label className="flex flex-col gap-1.5 font-medium">Work email
          <input name="email" type="email" autoComplete="username" required className="field" />
        </label>
        <label className="flex flex-col gap-1.5 font-medium">Password
          <input name="password" type="password" autoComplete="current-password" required className="field" />
        </label>
        <p role="alert" className="min-h-6 font-medium text-alert">{error}</p>
        <GlassButton type="submit" size="lg" material="tinted" className={`w-full ${MAIN}`} disabled={pending}>{pending ? "Signing in" : "Sign in"}</GlassButton>
      </form>
      <p className="mt-4 text-sm">Are you a client? Use the link your accountant sent you. You do not need a password.</p>
    </GlassCard>
  );
}
