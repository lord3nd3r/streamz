import { createClient } from '@/lib/supabase/server'
import Sidebar from '@/components/Sidebar'
import Topbar from '@/components/Topbar'
import CoverArt from '@/components/CoverArt'
import Link from 'next/link'
import { escapeIlike } from '@/lib/slug'

export const dynamic = 'force-dynamic'

export default async function GenrePage({ params }: { params: Promise<{ name: string }> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { name } = await params
  const genreName = name

  const { data: streams } = await supabase
    .from('live_streams')
    .select('*, profiles(username, avatar_url)')
    .ilike('genre', escapeIlike(genreName))
    .order('is_live', { ascending: false })
    .order('listeners_count', { ascending: false })

  const displayTitle = genreName.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
  const liveCount = streams?.filter((stream) => stream.is_live).length || 0

  return (
    <>
      <Sidebar active="home" liveCount={liveCount} />
      <div className="main-content">
        <Topbar userEmail={user?.email} />

        <div className="page">
          <header className="masthead">
            <div>
              <div className="kicker" style={{ marginTop: 0 }}>
                <Link href="/" style={{ color: 'var(--muted)', textDecoration: 'none', marginRight: '8px' }}>On Air</Link>
                Directory
              </div>
              <h1>{displayTitle}</h1>
              <p className="lead">Stations broadcasting in this genre.</p>
            </div>
            <div className="broadcast-stats">
              <div>
                <strong>{String(liveCount).padStart(2, '0')}</strong>
                Live now
              </div>
            </div>
          </header>

          {streams && streams.length > 0 ? (
            <div className="broadcast-grid" style={{ marginTop: 24 }}>
              {streams.map((stream, index) => (
                <Link key={stream.id} href={`/stream/${stream.id}`} className="broadcast-card">
                  <span className="broadcast-art">
                    <CoverArt seed={stream.name} coverUrl={stream.cover_url} avatarUrl={stream.profiles?.avatar_url} sizes="420px" />
                    <span className="broadcast-overlay">
                      <span className="broadcast-tags">
                        {stream.is_live ? (
                          <span className="live-mark">
                            <span className="tally-dot is-live" />
                            LIVE
                          </span>
                        ) : (
                          <span className="channel-tag">OFFLINE</span>
                        )}
                        <span className="channel-tag">{`CH ${String(index + 1).padStart(2, '0')}`}</span>
                      </span>
                    </span>
                  </span>
                  <span className="broadcast-body">
                    <span className="broadcast-title">{stream.name}</span>
                    <span className="broadcast-dj">DJ {stream.profiles?.username || 'Guest'}</span>
                    <span className="broadcast-meta">
                      <span>{stream.is_live ? `${stream.listeners_count || 0} listening` : 'Offline'}</span>
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty">No stations in this genre yet.</div>
          )}
        </div>
      </div>
    </>
  )
}
