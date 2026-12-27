import type { NextConfig } from "next";

/**
 * Sent with every page. Nothing may put CoverPro in a frame (clickjacking), and the pages use
 * no camera, microphone or location: calls and ID checks open on their own sites.
 */
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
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
  // Pages from the old job board; saved notifications may still link to them.
  async redirects() {
    return [
      { source: "/jobs/:path*", destination: "/talent", permanent: false },
      { source: "/proposals/:path*", destination: "/contracts", permanent: false },
    ];
  },
};

export default nextConfig;
