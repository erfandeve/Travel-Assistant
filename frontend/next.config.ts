import type { NextConfig } from "next";

const backendMedia = new URL(process.env.NEXT_PUBLIC_MEDIA_ORIGIN || "http://localhost:8000");

const nextConfig: NextConfig = {
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  images: {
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
