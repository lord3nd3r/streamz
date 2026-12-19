import type { NextConfig } from "next";

const icecastInternal = process.env.ICECAST_INTERNAL_URL || 'http://127.0.0.1:8000'

const nextConfig: NextConfig = {
  output: 'standalone',
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
      },
    ],
  },
  async rewrites() {
    return [
      {
        source: '/live/:path*',
        destination: `${icecastInternal}/live/:path*`,
      },
    ]
  },
};

export default nextConfig;
