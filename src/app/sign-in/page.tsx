import type { Metadata } from "next";
import { drawPangolin } from "@/brand/pangolin";
import { Art, Logo } from "@/components/brand";
import { SignInForm } from "./form";

export const metadata: Metadata = { title: "Staff sign in" };
const { body } = drawPangolin({ cols: 180, rows: 44 });

export default function SignInPage() {
  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-haldi px-5 pt-5 pb-12 sm:px-10">
      <Art body={body} className="absolute top-[18vh] left-[-30vw] -z-10 text-[2.4vw] lg:left-[18vw] lg:text-[1.15vw]" />
      <Logo className="self-start" />
      <div className="my-auto w-full max-w-[25rem] pt-10">
        <SignInForm />
      </div>
    </main>
  );
}
