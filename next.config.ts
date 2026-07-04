import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: false,
  serverExternalPackages: ['winston', 'winston-daily-rotate-file'],
};

export default nextConfig;
