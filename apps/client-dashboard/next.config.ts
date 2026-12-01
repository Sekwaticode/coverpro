import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Development only: hosts (e.g. a tunnel) allowed to use this dev server, comma separated.
  allowedDevOrigins: (process.env.DEV_ORIGINS ?? "").split(",").map((host) => host.trim()).filter(Boolean),
  images: {
    remotePatterns: [
      {
        hostname: "img.clerk.com*",
      },
       {
        hostname: "ik.imagekit.io*",
      },
    ],
  },
  // Pages from the old job board; saved notifications may still link to them.
  async redirects() {
    return [
      { source: "/jobs/:path*", destination: "/talent", permanent: false },
      { source: "/proposals/:path*", destination: "/contracts", permanent: false },
    ];
  },
};

export default nextConfig;
