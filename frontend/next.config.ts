import type { NextConfig } from "next";

const backendMedia = new URL(process.env.NEXT_PUBLIC_MEDIA_ORIGIN || "http://localhost:8000");
// Next 16 blocks optimizing images from private IPs (SSRF guard). Only relax it when the media
// origin itself is local (dev / docker-compose); production with a real domain keeps the guard.
const localMedia = ["localhost", "127.0.0.1"].includes(backendMedia.hostname);

const nextConfig: NextConfig = {
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  images: {
    dangerouslyAllowLocalIP: localMedia,
    remotePatterns: [
      {
        protocol: backendMedia.protocol.replace(":", "") as "http" | "https",
        hostname: backendMedia.hostname,
        port: backendMedia.port,
        pathname: "/media/**",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
