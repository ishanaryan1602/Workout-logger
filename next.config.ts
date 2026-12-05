import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  devIndicators: false,
  typedRoutes: true,
  // A second dev server (preview on 3001) needs its own folder, or the two corrupt each other's cache.
  distDir: process.env.NODE_ENV === "development" ? process.env.NEXT_DIST_DIR || ".next-dev" : ".next",
};
export default nextConfig;
