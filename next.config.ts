import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  devIndicators: false,
  typedRoutes: true,
  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
};
export default nextConfig;
