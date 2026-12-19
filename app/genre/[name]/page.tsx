import { createClient } from '@/lib/supabase/server'
import Sidebar from '@/components/Sidebar'
import Topbar from '@/components/Topbar'
import CoverArt from '@/components/CoverArt'
import Link from 'next/link'
import { escapeIlike } from '@/lib/slug'
import { isUiPreview, PREVIEW_STREAMS } from '@/lib/ui-preview'
import { decodeGenreParam, genreDisplayTitle, siteOrigin } from '@/lib/seo'
import JsonLd from '@/components/JsonLd'
import { getNavState } from '@/lib/nav'
import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ name: string }>
}): Promise<Metadata> {
  const { name } = await params
  const genreName = decodeGenreParam(name)
  const displayTitle = genreDisplayTitle(genreName)
  const title = `${displayTitle} Live DJ Streams · Streamz`
  const description = `Listen to live ${displayTitle} DJ streams on Streamz. Tune into ${displayTitle} stations broadcasting electronic music now.`
  const canonical = `/genre/${encodeURIComponent(genreName)}`

  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: 'Streamz',
      type: 'website',
      images: ['/art/1.png'],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/art/1.png'],
    },
  }
}

export default async function GenrePage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params
  const genreName = decodeGenreParam(name)
  const nav = isUiPreview() ? { signedIn: false, isAdmin: false, userEmail: undefined } : await getNavState()
  let liveCount = 0
  let streams: Array<{
    id: string
    name: string
    is_live: boolean
    listeners_count: number
    cover_url: string | null
    profiles: { username: string | null; avatar_url: string | null } | null
  }> = []

  if (isUiPreview()) {
    streams = PREVIEW_STREAMS
      .filter((stream) => stream.is_live && (stream.genre || 'Other').toLowerCase() === genreName.toLowerCase())
      .sort((a, b) => (b.listeners_count || 0) - (a.listeners_count || 0) || a.name.localeCompare(b.name))
    liveCount = PREVIEW_STREAMS.filter((stream) => stream.is_live).length
  } else {
    const supabase = await createClient()

    const [{ data }, { data: liveRows }] = await Promise.all([
      supabase
        .from('live_streams')
        .select('*, profiles(username, avatar_url)')
        .eq('is_live', true)
        .ilike('genre', escapeIlike(genreName))
        .order('listeners_count', { ascending: false, nullsFirst: false })
        .order('name', { ascending: true }),
      supabase
        .from('live_streams')
        .select('id')
        .eq('is_live', true),
    ])

    streams = data || []
    liveCount = liveRows?.length || 0
  }

  const displayTitle = genreDisplayTitle(genreName)
  const genreLiveCount = streams.length
  const origin = siteOrigin()
  const genreUrl = `${origin}/genre/${encodeURIComponent(genreName)}`

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'On Air',
              item: `${origin}/`,
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'Genres',
              item: `${origin}/genres`,
            },
            {
              '@type': 'ListItem',
              position: 3,
              name: displayTitle,
              item: genreUrl,
            },
          ],
        }}
      />
      <Sidebar active="genres" liveCount={liveCount} signedIn={nav.signedIn} isAdmin={nav.isAdmin} />
      <div className="main-content">
        <Topbar userEmail={nav.userEmail} />

        <div className="page">
          <header className="masthead">
            <div>
              <div className="kicker" style={{ marginTop: 0 }}>
                <Link href="/genres" style={{ color: 'var(--muted)', textDecoration: 'none', marginRight: '8px' }}>Genres</Link>
                Directory
              </div>
              <h1>{displayTitle}</h1>
              <p className="lead">Stations broadcasting in this genre.</p>
            </div>
            <div className="broadcast-stats">
              <div>
                <strong>{String(genreLiveCount).padStart(2, '0')}</strong>
                Live now
              </div>
            </div>
          </header>

          {streams.length > 0 ? (
            <div className="broadcast-grid" style={{ marginTop: 24 }}>
              {streams.map((stream, index) => (
                <Link key={stream.id} href={`/stream/${stream.id}`} className="broadcast-card">
                  <span className="broadcast-art">
                    <CoverArt seed={stream.name} coverUrl={stream.cover_url} avatarUrl={stream.profiles?.avatar_url} sizes="420px" />
                    <span className="broadcast-overlay">
                      <span className="broadcast-tags">
                        <span className="live-mark">
                          <span className="tally-dot is-live" />
                          LIVE
                        </span>
                        <span className="channel-tag">{`CH ${String(index + 1).padStart(2, '0')}`}</span>
                      </span>
                    </span>
                  </span>
                  <span className="broadcast-body">
                    <span className="broadcast-title">{stream.name}</span>
                    <span className="broadcast-dj">DJ {stream.profiles?.username || 'Guest'}</span>
                    <span className="broadcast-meta">
                      <span>{stream.listeners_count || 0} listening</span>
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty">Nothing is on the air in this genre right now.</div>
          )}
        </div>
      </div>
    </>
  )
}
