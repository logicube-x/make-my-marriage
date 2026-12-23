import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  turbopack: { root: process.cwd() },
  // Let next-env.d.ts load only the active dev or production route validator.
  experimental: { strictRouteTypes: true },
};

export default nextConfig;
