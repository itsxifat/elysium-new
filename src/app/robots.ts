import type { MetadataRoute } from 'next';
import { absoluteUrl, siteUrl } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Private, transactional and per-visitor pages never belong in search results.
        disallow: ['/admin', '/account', '/checkout', '/order', '/bag', '/wishlist', '/api', '/search', '/*?*sort=', '/*?*colour=', '/*?*size='],
      },
    ],
    sitemap: absoluteUrl('/sitemap.xml'),
    host: siteUrl(),
  };
}
