import type { NextConfig } from "next";

const config: NextConfig = {
  // Uploads go through server actions. Vercel rejects bodies over 4.5 MB, so files are capped at 4 MB.
  experimental: { serverActions: { bodySizeLimit: "4.4mb" } },
};

export default config;
