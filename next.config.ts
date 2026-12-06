import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

// Content Security Policy. Pages are statically rendered and cached for speed, so we
// can't use per-request nonces; 'unsafe-inline' scripts are required by Next.js itself.
// Everything else is locked to this origin.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? ' ws:' : ''}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "manifest-src 'self'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self), interest-cohort=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

const nextConfig: NextConfig = {
  // The server build (deploy/build.sh) sets NEXT_OUTPUT=standalone to get a self-contained
  // server.js with only the node_modules it needs. Local `npm run build && npm start` is unchanged.
  ...(process.env.NEXT_OUTPUT === 'standalone' ? { output: 'standalone' as const } : {}),
  poweredByHeader: false,
  images: {
    // Kept small for the shared, memory-short server. Resizing to AVIF, or to the default 2048 and
    // 3840 widths, takes far more memory than WebP. On 2026-12-06 a burst of w=3840 requests froze
    // the store. Uploads are at most 6 MB (src/lib/storage.ts).
    // 2560 is only for the full-screen hero and collection covers on high-density laptops and
    // desktops (1440 px at 2x wants 2880). Next never enlarges, and the photos in public/images are
    // at most 2560 x 1440 (wide banners) or 1536 px wide (products, tall banners), so no resize
    // decodes more than about 3.7 megapixels.
    formats: ['image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2560],
    maximumResponseBody: 10_000_000,
    // 85 for every image (Next uses the allowed value closest to its default of 75), 90 for the
    // full-screen hero and collection covers: at 75 WebP blurred fabric texture and smeared the
    // soft walls of the photos into bands. Quality costs bytes, not resizing memory.
    qualities: [85, 90],
    localPatterns: [
      { pathname: '/media/**', search: '' },
      { pathname: '/brand/**', search: '' },
      { pathname: '/images/**', search: '' },
    ],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      {
        source: '/brand/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/images/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
      },
    ];
  },
};

export default nextConfig;
