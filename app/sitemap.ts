import { MetadataRoute } from 'next'
import { createClient } from '@supabase/supabase-js'
import { STREAM_GENRES } from '@/lib/slug'
import { siteOrigin } from '@/lib/seo'

export const dynamic = 'force-dynamic'

async function liveStreamEntries(baseUrl: string): Promise<MetadataRoute.Sitemap> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !supabaseKey) return []

  const supabase = createClient(supabaseUrl, supabaseKey)
  const { data, error } = await supabase
    .from('live_streams')
    .select('id, created_at')
    .eq('is_live', true)

  if (error || !data) return []

  return data.map((stream) => ({
    url: `${baseUrl}/stream/${stream.id}`,
    lastModified: stream.created_at ? new Date(stream.created_at) : new Date(),
    changeFrequency: 'always' as const,
    priority: 0.7,
  }))
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = siteOrigin()
  const genres = STREAM_GENRES.filter((genre) => genre !== 'Other')

  const genreUrls = genres.map((genre) => ({
    url: `${baseUrl}/genre/${encodeURIComponent(genre)}`,
    lastModified: new Date(),
    changeFrequency: 'always' as const,
    priority: 0.8,
  }))

  let streamUrls: MetadataRoute.Sitemap = []
  try {
    streamUrls = await liveStreamEntries(baseUrl)
  } catch {
    streamUrls = []
  }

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
      url: `${baseUrl}/mixes`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    },
    ...genreUrls,
    ...streamUrls,
  ]
}
