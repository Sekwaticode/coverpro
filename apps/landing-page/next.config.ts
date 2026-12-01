import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Development only: hosts (e.g. a tunnel) allowed to use this dev server, comma separated.
  allowedDevOrigins: (process.env.DEV_ORIGINS ?? "").split(",").map((host) => host.trim()).filter(Boolean),
  images: {
    remotePatterns: [
      {
        hostname: "img.clerk.com",
      },
      {
        hostname: "ik.imagekit.io",
      },
    ],
  },
  // The old job listings page.
  async redirects() {
    return [{ source: "/works", destination: "/signup?role=freelancer", permanent: false }];
  },
};

export default nextConfig;
