import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "maitri-global-assets-2026.s3.ap-south-1.amazonaws.com",
      },
    ],
  },
};

export default nextConfig;
