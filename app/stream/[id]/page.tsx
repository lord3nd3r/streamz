import { createClient } from '@/lib/supabase/server'
import { getStreamById, type StreamWithDj } from '@/lib/streams'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import StreamClient from './StreamClient'

export const dynamic = 'force-dynamic'

const FALLBACK_TITLE = 'Streamz — Live Electronic Music DJ Streams'

function siteOrigin(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || 'https://streamz.lol').replace(/\/$/, '')
}

function absoluteUrl(url: string, origin: string): string {
  if (/^https?:\/\//i.test(url)) return url
  if (url.startsWith('//')) return `https:${url}`
  return `${origin}${url.startsWith('/') ? url : `/${url}`}`
}

function streamShareCopy(stream: StreamWithDj) {
  const djName = stream.profiles?.username?.trim() || ''
  const pageTitle = djName
    ? `${stream.name} — ${djName} · Streamz`
    : `${stream.name} · Streamz`
  const shareTitle = djName ? `${stream.name} — ${djName}` : stream.name
  const byDj = djName ? ` by ${djName}` : ''
  const genre = stream.genre ? ` (${stream.genre})` : ''
  const description = stream.is_live
    ? `Listen live to ${stream.name}${byDj}${genre} on Streamz.`
    : `Listen to ${stream.name}${byDj}${genre} on Streamz.`

  return { pageTitle, shareTitle, description }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params

  try {
    const stream = await getStreamById(id)
    if (!stream) {
      return { title: { absolute: FALLBACK_TITLE } }
    }

    const origin = siteOrigin()
    const { pageTitle, shareTitle, description } = streamShareCopy(stream)
    const image = absoluteUrl(
      stream.cover_url || stream.profiles?.avatar_url || `${origin}/art/1.png`,
      origin,
    )
    const url = `${origin}/stream/${id}`

    return {
      title: { absolute: pageTitle },
      description,
      openGraph: {
        title: shareTitle,
        description,
        url,
        siteName: 'Streamz',
        type: 'website',
        images: [image],
      },
      twitter: {
        card: 'summary_large_image',
        title: shareTitle,
        description,
        images: [image],
      },
    }
  } catch {
    return { title: { absolute: FALLBACK_TITLE } }
  }
}

export default async function StreamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const stream = await getStreamById(id)

  if (!stream) notFound()

  return <StreamClient stream={stream} userEmail={user?.email} />
}
