import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['web-push'],
  reactStrictMode: false,
  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;

