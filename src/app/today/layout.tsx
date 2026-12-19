import { GlassToaster } from "@/components/liquid-glass/glass-toast";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}<GlassToaster /></>;
}
