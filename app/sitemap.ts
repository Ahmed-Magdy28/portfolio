import type { MetadataRoute } from 'next';
import { readSiteContent } from './lib/content.server';
import { readProjectsManifest } from './lib/projects-store.server';

export const dynamic = 'force-static';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://ahmedmagdy.site';
  const lastModified = new Date();
  const [{ projectCategories }, manifest] = await Promise.all([
    readSiteContent('en'),
    readProjectsManifest(),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified,
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/about`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/projects`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/languages`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/frameworks`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.6,
    },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = projectCategories
    .filter((c) => !c.isHidden)
    .map((c) => ({
      url: `${baseUrl}/projects/${c.id}`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.8,
    }));

  const projectRoutes: MetadataRoute.Sitemap = manifest.map((p) => ({
    url: `${baseUrl}/projects/${p.primaryCategory}/${p.slug}`,
    lastModified: new Date(p.updatedAt || lastModified),
    changeFrequency: 'monthly',
    priority: 0.75,
  }));

  return [...staticRoutes, ...categoryRoutes, ...projectRoutes];
}
