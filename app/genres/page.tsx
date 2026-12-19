import { createClient } from '@/lib/supabase/server'
import Sidebar from '@/components/Sidebar'
import Topbar from '@/components/Topbar'
import CoverArt from '@/components/CoverArt'
import Link from 'next/link'
import { STREAM_GENRES } from '@/lib/slug'
import { isUiPreview, PREVIEW_STREAMS } from '@/lib/ui-preview'
import { getNavState } from '@/lib/nav'
import type { Metadata } from 'next'

export const dynamic = 'force-dynamic'
export const revalidate = 0

const title = 'Electronic Music Genres · Streamz'
const description =
  'Browse live electronic music DJ streams by genre, including techno, trance, deep house, drum and bass, and more on Streamz.'

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: '/genres' },
  openGraph: {
    title,
    description,
    url: '/genres',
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

function liveByGenre(streams: { genre: string | null }[]) {
  const counts: Record<string, number> = {}
  for (const stream of streams) {
    const genre = stream.genre || 'Other'
    counts[genre] = (counts[genre] || 0) + 1
  }
  return counts
}

export default async function GenresPage() {
  let liveStreams: { genre: string | null }[] = []
  const nav = isUiPreview() ? { signedIn: false, isAdmin: false, userEmail: undefined } : await getNavState()

  if (isUiPreview()) {
    liveStreams = PREVIEW_STREAMS.filter((stream) => stream.is_live)
  } else {
    const supabase = await createClient()
    const { data } = await supabase
      .from('live_streams')
      .select('genre')
      .eq('is_live', true)
    liveStreams = data || []
  }

  const counts = liveByGenre(liveStreams)
  const liveCount = liveStreams.length
  const genres = STREAM_GENRES.filter((genre) => genre !== 'Other' || (counts.Other || 0) > 0)

  return (
    <>
      <Sidebar active="genres" liveCount={liveCount} signedIn={nav.signedIn} isAdmin={nav.isAdmin} />
      <div className="main-content">
        <Topbar userEmail={nav.userEmail} />
        <div className="page">
          <header className="masthead">
            <div>
              <h1>Genres</h1>
              <p className="lead">Browse the live directory by electronic genre.</p>
            </div>
            <div className="broadcast-stats">
              <div>
                <strong>{String(liveCount).padStart(2, '0')}</strong>
                Live channels
              </div>
            </div>
          </header>

          <div className="genre-grid">
            {genres.map((genre) => (
              <Link key={genre} href={`/genre/${encodeURIComponent(genre)}`} className="genre-tile">
                <CoverArt seed={genre} />
                <span className="genre-tile-scrim">
                  <span className="genre-tile-name">{genre}</span>
                  <span className="genre-tile-count">
                    {(counts[genre] || 0) > 0 ? `${counts[genre]} live` : 'Directory'}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
