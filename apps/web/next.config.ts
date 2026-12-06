import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
  transpilePackages: ["@workshop/contracts", "@workshop/domain"],
  serverExternalPackages: ["pg", "pino"],
  poweredByHeader: false,
  reactStrictMode: true,
  typedRoutes: false,
  // No next/image usage in the MVP; keeps optional LGPL libvips binaries out
  // of the distributed image while the engineering boundary stays clean.
  images: { unoptimized: true },
  outputFileTracingExcludes: {
    "*": [
      "../../node_modules/sharp/**/*",
      "../../node_modules/@img/**/*",
      "./node_modules/sharp/**/*",
      "./node_modules/@img/**/*",
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
