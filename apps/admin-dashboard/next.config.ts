import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Development only: hosts (e.g. a tunnel) allowed to use this dev server, comma separated.
  allowedDevOrigins: (process.env.DEV_ORIGINS ?? "").split(",").map((host) => host.trim()).filter(Boolean),
};

export default nextConfig;
