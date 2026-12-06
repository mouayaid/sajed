import type { NextConfig } from "next";
import { parseSiteOrigin } from "./src/config/site-origin";

// Next loads this configuration during both `next build` and `next start`.
parseSiteOrigin(process.env.SAJED_SITE_URL);

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  skipProxyUrlNormalize: true,
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
