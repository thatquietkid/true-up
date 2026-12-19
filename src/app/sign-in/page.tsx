import type { Metadata } from "next";
import { Logo } from "@/components/brand";
import { MatchField } from "@/components/landing/match-field";
import { SignInForm } from "./form";

export const metadata: Metadata = { title: "Staff sign in" };

export default function SignInPage() {
  return (
    <main className="ground-pine relative isolate flex min-h-dvh flex-col overflow-hidden px-5 pt-5 pb-12 sm:px-10">
      <MatchField moving={false} className="match-fade absolute inset-y-0 right-0 left-[34%] -z-10 opacity-60 max-lg:hidden" />
      <Logo className="self-start" />
      <div className="my-auto w-full max-w-[25rem] pt-10"><SignInForm /></div>
    </main>
  );
}
