import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Enable edge runtime for Cloudflare Pages
  experimental: {
    // Optimize for edge deployment
  },

  // Transpile shared package
  transpilePackages: ['@synthetica/shared'],

  // Image optimization
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'assets.synthetica.bharathdigital.com',
      },
    ],
    unoptimized: true, // Required for Cloudflare Pages
  },

  // Disable source maps in production
  productionBrowserSourceMaps: false,

  // Headers for security
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
