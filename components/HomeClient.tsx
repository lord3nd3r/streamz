'use client'

import { useAudio } from '@/context/AudioContext'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import Sidebar from '@/components/Sidebar'
import Topbar from '@/components/Topbar'
import CoverArt from '@/components/CoverArt'
import { livePlaybackUrl, publicLiveUrl } from '@/lib/playback'
import { STREAM_GENRES } from '@/lib/slug'
import type { LiveStream } from '@/types/supabase'

type HomeStream = LiveStream & {
  profiles: { username: string | null; avatar_url: string | null } | null
}

function PlayIcon({ playing }: { playing: boolean }) {
  if (playing) {
    return <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
  }
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
}

function channelLabel(index: number) {
  return `CH ${String(index + 1).padStart(2, '0')}`
}

export default function Home({ liveStreams: initialLiveStreams, userEmail }: { liveStreams: HomeStream[], userEmail?: string }) {
  const { activeStream, isPlaying, playStream, togglePlay } = useAudio()
  const router = useRouter()
  const [genreFilter, setGenreFilter] = useState('All')

  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 15000)
    return () => clearInterval(timer)
  }, [router])

  const handlePlayClick = (e: React.MouseEvent, stream: HomeStream) => {
    e.preventDefault()
    e.stopPropagation()
    const playable = { ...stream, mount: livePlaybackUrl(stream.mount) }
    if (activeStream?.id === stream.id) togglePlay()
    else playStream(playable)
  }

  const copyMount = (e: React.MouseEvent<HTMLButtonElement>, stream: HomeStream) => {
    e.preventDefault()
    e.stopPropagation()
    navigator.clipboard.writeText(publicLiveUrl(stream.mount))
    const btn = e.currentTarget
    const original = btn.innerText
    btn.innerText = 'Copied'
    setTimeout(() => { btn.innerText = original }, 2000)
  }

  const ranked = useMemo(
    () => [...(initialLiveStreams || [])].sort((a, b) => (b.listeners_count || 0) - (a.listeners_count || 0)),
    [initialLiveStreams]
  )

  const liveGenres = useMemo(() => {
    const present = new Set(ranked.map((stream) => stream.genre || 'Other'))
    return ['All', ...STREAM_GENRES.filter((genre) => present.has(genre))]
  }, [ranked])

  const visible = genreFilter === 'All'
    ? ranked
    : ranked.filter((stream) => (stream.genre || 'Other') === genreFilter)

  const listeners = ranked.reduce((sum, stream) => sum + (stream.listeners_count || 0), 0)

  const liveByGenre = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const stream of ranked) {
      const genre = stream.genre || 'Other'
      counts[genre] = (counts[genre] || 0) + 1
    }
    return counts
  }, [ranked])

  return (
    <>
      <Sidebar active="home" liveCount={ranked.length} />
      <div className="main-content">
        <Topbar userEmail={userEmail} />
        <div className="page">
          <header className="masthead">
            <div>
              <h1>On Air</h1>
              <p className="lead">
                Live electronic radio. Listen without an account. <Link href="/register">Register</Link> to claim a mount.
              </p>
            </div>
            <div className="broadcast-stats">
              <div>
                <strong>{String(ranked.length).padStart(2, '0')}</strong>
                Live channels
              </div>
              <div>
                <strong>{String(listeners).padStart(2, '0')}</strong>
                Listening
              </div>
            </div>
          </header>

          <section>
            <div className="kicker">Live now</div>
            {liveGenres.length > 1 && (
              <div className="genre-filters">
                {liveGenres.map((genre) => (
                  <button
                    key={genre}
                    type="button"
                    className={genreFilter === genre ? 'genre-pill is-active' : 'genre-pill'}
                    onClick={() => setGenreFilter(genre)}
                  >
                    {genre}
                  </button>
                ))}
              </div>
            )}

            {visible.length > 0 ? (
              <div className="broadcast-grid">
                {visible.map((stream, index) => {
                  const playing = activeStream?.id === stream.id && isPlaying
                  const featured = index === 0 && genreFilter === 'All' && visible.length > 1
                  return (
                    <Link
                      key={stream.id}
                      href={`/stream/${stream.id}`}
                      className={featured ? 'broadcast-card is-featured' : 'broadcast-card'}
                    >
                      <span className="broadcast-art">
                        <CoverArt
                          seed={stream.name}
                          coverUrl={stream.cover_url}
                          avatarUrl={stream.profiles?.avatar_url}
                          sizes={featured ? '900px' : '420px'}
                        />
                        <span className="broadcast-overlay">
                          <span className="broadcast-tags">
                            <span className="live-mark">
                              <span className="tally-dot is-live" />
                              LIVE
                            </span>
                            <span className="channel-tag">{channelLabel(index)}</span>
                          </span>
                          <button
                            type="button"
                            className="card-play"
                            aria-label={playing ? 'Pause' : 'Play'}
                            onClick={(e) => handlePlayClick(e, stream)}
                          >
                            <PlayIcon playing={playing} />
                          </button>
                        </span>
                      </span>
                      <span className="broadcast-body">
                        <span className="broadcast-title">{stream.name}</span>
                        <span className="broadcast-dj">DJ {stream.profiles?.username || 'Guest'}</span>
                        <span className="broadcast-meta">
                          <span className="genre-badge">{stream.genre || 'Other'}</span>
                          <span>{stream.listeners_count || 0} listening</span>
                          <span>192 KBPS</span>
                        </span>
                        <span className="broadcast-actions">
                          <span className="text-btn">Enter room</span>
                          <button type="button" className="text-btn" title="Copy direct MP3 link" onClick={(e) => copyMount(e, stream)}>
                            MP3
                          </button>
                        </span>
                      </span>
                    </Link>
                  )
                })}
              </div>
            ) : (
              <div className="empty">Nothing is on the air right now.</div>
            )}
          </section>

          <section>
            <div className="kicker">Genres</div>
            <div className="genre-grid">
              {STREAM_GENRES.filter((g) => g !== 'Other').map((g) => (
                <Link key={g} href={`/genre/${encodeURIComponent(g)}`} className="genre-tile">
                  <CoverArt seed={g} />
                  <span className="genre-tile-scrim">
                    <span className="genre-tile-name">{g}</span>
                    <span className="genre-tile-count">
                      {(liveByGenre[g] || 0) > 0 ? `${liveByGenre[g]} live` : 'Directory'}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  )
}
