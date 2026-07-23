import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Attachment bytes go to Supabase Storage from the browser; keep headroom for other actions.
  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
    },
  },
};

export default nextConfig;
