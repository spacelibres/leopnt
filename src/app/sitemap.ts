import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['/', '/atlas', '/guide', '/technology', '/console', '/opportunities', '/docs', '/pitch'].map(path => ({
    url: `${SITE_URL}${path === '/' ? '' : path}`,
  }));
}
