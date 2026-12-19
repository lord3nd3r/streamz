import { createClient } from '@/lib/supabase/server'
import Sidebar from '@/components/Sidebar'
import Topbar from '@/components/Topbar'
import CoverArt from '@/components/CoverArt'
import Link from 'next/link'
import { STREAM_GENRES } from '@/lib/slug'
import { isUiPreview, PREVIEW_STREAMS } from '@/lib/ui-preview'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function liveByGenre(streams: { genre: string | null }[]) {
  const counts: Record<string, number> = {}
  for (const stream of streams) {
    const genre = stream.genre || 'Other'
    counts[genre] = (counts[genre] || 0) + 1
  }
  return counts
}

export default async function GenresPage() {
  let userEmail: string | undefined
  let liveStreams: { genre: string | null }[] = []

  if (isUiPreview()) {
    liveStreams = PREVIEW_STREAMS.filter((stream) => stream.is_live)
  } else {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    userEmail = user?.email
    const { data } = await supabase
      .from('live_streams')
      .select('genre')
      .eq('is_live', true)
    liveStreams = data || []
  }

  const counts = liveByGenre(liveStreams)
  const liveCount = liveStreams.length
  const genres = STREAM_GENRES.filter((genre) => genre !== 'Other')

  return (
    <>
      <Sidebar active="genres" liveCount={liveCount} />
      <div className="main-content">
        <Topbar userEmail={userEmail} />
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
