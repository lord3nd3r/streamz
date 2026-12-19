'use client'

import Sidebar from '@/components/Sidebar'
import Topbar from '@/components/Topbar'
import CoverArt from '@/components/CoverArt'
import Link from 'next/link'
import { useState } from 'react'
import { useAudio } from '@/context/AudioContext'
import Visualizer from '@/components/Visualizer'
import LiveChat from '@/components/LiveChat'
import { livePlaybackUrl, publicLiveUrl } from '@/lib/playback'

type StreamView = {
  id: string
  name: string
  mount: string
  genre: string
  is_live: boolean
  listeners_count: number
  dj_id: string
  cover_url?: string | null
  profiles: { username: string | null; avatar_url: string | null } | null
}

export default function StreamClient({
  stream,
  userEmail,
  signedIn = false,
  isAdmin = false,
}: {
  stream: StreamView
  userEmail?: string
  signedIn?: boolean
  isAdmin?: boolean
}) {
  const [showVisualizer, setShowVisualizer] = useState(false)
  const [showChat, setShowChat] = useState(false)
  const [shareStatus, setShareStatus] = useState<'idle' | 'shortening' | 'copied'>('idle')
  const { activeStream, isPlaying, playStream, togglePlay } = useAudio()

  const playable = { ...stream, mount: livePlaybackUrl(stream.mount), kind: 'live' as const }

  const handleShare = async () => {
    setShareStatus('shortening')
    const fullUrl = window.location.href
    try {
      const res = await fetch(`https://is.gd/create.php?format=json&url=${encodeURIComponent(fullUrl)}`)
      const data = await res.json() as { shorturl?: string }
      if (data.shorturl) {
        await navigator.clipboard.writeText(data.shorturl)
        setShareStatus('copied')
        setTimeout(() => setShareStatus('idle'), 3000)
      } else {
        throw new Error('Shortening failed')
      }
    } catch {
      await navigator.clipboard.writeText(fullUrl)
      setShareStatus('copied')
      setTimeout(() => setShareStatus('idle'), 3000)
    }
  }

  const copyMp3 = (e: React.MouseEvent<HTMLButtonElement>) => {
    navigator.clipboard.writeText(publicLiveUrl(stream.mount))
    const btn = e.currentTarget
    const original = btn.innerText
    btn.innerText = 'Copied'
    setTimeout(() => { btn.innerText = original }, 2000)
  }

  const playing = activeStream?.id === stream.id && isPlaying

  return (
    <>
      <Sidebar active="home" liveCount={stream.is_live ? 1 : 0} signedIn={signedIn} isAdmin={isAdmin} />
      <div className="main-content">
        <Topbar userEmail={userEmail} />
        <div className="page">
          <div className="stage">
            <div className="stage-art">
              {showVisualizer ? (
                <Visualizer />
              ) : (
                <CoverArt seed={stream.name} coverUrl={stream.cover_url} avatarUrl={stream.profiles?.avatar_url} sizes="460px" />
              )}
              {stream.is_live && (
                <span className="live-mark">
                  <span className="tally-dot is-live" />
                  LIVE
                </span>
              )}
            </div>

            <div className="stage-copy">
              <div className="kicker" style={{ marginTop: 0 }}>{stream.genre || 'Station'}</div>
              <h1>{stream.name}</h1>
              <p className="stage-dj">DJ {stream.profiles?.username || 'Guest'}</p>
              <p className="broadcast-meta" style={{ marginTop: 16 }}>
                <span>{stream.listeners_count || 0} listening</span>
                <span>192 KBPS</span>
              </p>
              <div className="stage-actions">
                <button
                  type="button"
                  className="icon-btn icon-btn-lg"
                  aria-label={playing ? 'Pause' : 'Play'}
                  onClick={() => activeStream?.id === stream.id ? togglePlay() : playStream(playable)}
                >
                  {playing ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                  )}
                </button>
                <button type="button" className="header-btn header-btn-line" onClick={handleShare}>
                  {shareStatus === 'idle' ? 'Share' : shareStatus === 'shortening' ? 'Copying' : 'Copied'}
                </button>
                <button type="button" className="header-btn header-btn-line" onClick={() => setShowVisualizer(!showVisualizer)}>
                  {showVisualizer ? 'Artwork' : 'Visuals'}
                </button>
                <button type="button" className="header-btn header-btn-line" onClick={() => setShowChat(!showChat)}>
                  {showChat ? 'Hide chat' : 'Chat'}
                </button>
                <button type="button" className="header-btn header-btn-line" onClick={copyMp3}>MP3</button>
                <Link href="/" className="header-btn">All stations</Link>
              </div>
            </div>

            {showChat && (
              <div className="stage-chat">
                <LiveChat streamId={stream.id} djId={stream.dj_id} />
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
