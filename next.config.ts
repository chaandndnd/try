import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page in this app is personal to the signed-in user, so pages are
  // rendered on each request (the classic model). The newer "Cache
  // Components" model is left off to keep the code easy to follow.
  cacheComponents: false,
  // Do not announce the framework in every response.
  poweredByHeader: false,
  // Basic browser protections on every response: no embedding in another
  // site's frame, no guessing of file types, no address sent to other sites.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
  // Hide the floating Next.js badge in development; it covers the navigation.
  devIndicators: false,
  // Photos are stored at their display size, so no image-resizing library
  // (a native module) is needed at run time.
  images: { unoptimized: true },
  // Load these as ordinary Node modules on the server instead of bundling them.
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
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
