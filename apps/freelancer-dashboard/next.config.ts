import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Development only: hosts (e.g. a tunnel) allowed to use this dev server, comma separated.
  allowedDevOrigins: (process.env.DEV_ORIGINS ?? "").split(",").map((host) => host.trim()).filter(Boolean),
  images: {
    remotePatterns: [
      {
        hostname: "img.clerk.com*",
      },
    ],
  },
  // Pages from the old job board; saved notifications may still link to them.
  async redirects() {
    return [
      { source: "/jobs/:path*", destination: "/", permanent: false },
      { source: "/my-proposals", destination: "/bookings", permanent: false },
      { source: "/saved-jobs", destination: "/", permanent: false },
      { source: "/job-invitations", destination: "/bookings", permanent: false },
    ];
  },
};

export default nextConfig;
