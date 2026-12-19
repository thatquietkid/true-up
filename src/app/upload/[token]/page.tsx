import type { Metadata } from "next";
import { clientPage } from "@/app/actions";
import { Logo } from "@/components/brand";
import { UploadView } from "./view";

// The address is the client's only key, so it must not reach search engines or other sites.
export const metadata: Metadata = { title: "Send your documents", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function UploadPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const page = await clientPage(token);
  if (!page.ok) {
    return (
      <main className="flex min-h-dvh flex-col gap-16 ground-pine px-5 py-6 sm:px-10">
        <Logo />
        <div>
          <h1 className="text-title">{page.code === "not_found" ? "This link does not work" : "Something went wrong"}</h1>
          <p className="mt-3 max-w-[38ch] text-lg">{page.message}</p>
        </div>
      </main>
    );
  }
  return <UploadView token={token} first={page.data} />;
}
