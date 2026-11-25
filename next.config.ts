import type { NextConfig } from "next";

const devOrigins = process.env.DEV_ORIGIN
  ? process.env.DEV_ORIGIN.split(",").map((s) => s.trim()).filter(Boolean)
  : [];

const nextConfig: NextConfig = {
  ...(devOrigins.length > 0 ? { allowedDevOrigins: devOrigins } : {}),
};

export default nextConfig;
