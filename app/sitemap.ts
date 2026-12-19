import { MetadataRoute } from 'next'
import { STREAM_GENRES } from '@/lib/slug'

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://streamz.lol').replace(/\/$/, '')
  const genres = STREAM_GENRES.filter((genre) => genre !== 'Other')

  const genreUrls = genres.map((genre) => ({
    url: `${baseUrl}/genre/${encodeURIComponent(genre)}`,
    lastModified: new Date(),
    changeFrequency: 'always' as const,
    priority: 0.8,
  }))

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'always',
      priority: 1,
    },
    {
      url: `${baseUrl}/genres`,
      lastModified: new Date(),
      changeFrequency: 'always',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/login`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${baseUrl}/register`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    ...genreUrls,
  ]
}
