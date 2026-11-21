import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: { staleTimes: { static: 30, dynamic: 30 } },
};

export default nextConfig;
