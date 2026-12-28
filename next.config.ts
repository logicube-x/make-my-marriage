import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  turbopack: { root: process.cwd() },
  // Let next-env.d.ts load only the active dev or production route validator.
  experimental: {
    strictRouteTypes: true,
    serverActions: {
      // Allow typical phone photos (up to ~4 MB) below Vercel's 4.5 MB function payload limit.
      bodySizeLimit: '4mb',
    },
  },
  async headers() {
    return [
      {
        source: '/team/accept',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
      {
        source: '/invite',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
    ];
  },
};

export default nextConfig;
