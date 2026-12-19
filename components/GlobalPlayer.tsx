'use client'

import { useAudio } from '@/context/AudioContext'
import CoverArt from '@/components/CoverArt'
import LevelMeter from '@/components/LevelMeter'
import Link from 'next/link'
import { useState } from 'react'

function PlayIcon({ playing }: { playing: boolean }) {
  if (playing) {
    return <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
  }
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
}

export default function GlobalPlayer() {
  const { activeStream, isPlaying, volume, togglePlay, updateVolume } = useAudio()
  const [muted, setMuted] = useState(false)
  const [restoreVolume, setRestoreVolume] = useState(0.8)

  if (!activeStream) return null

  const roomHref = activeStream.mount.startsWith('/api/recordings/') ? '/mixes' : `/stream/${activeStream.id}`
  const isLive = !activeStream.mount.startsWith('/api/recordings/')

  const toggleMute = () => {
    if (muted) {
      updateVolume(restoreVolume || 0.8)
      setMuted(false)
      return
    }
    setRestoreVolume(volume || 0.8)
    updateVolume(0)
    setMuted(true)
  }

  return (
    <div className="global-player-container">
      <div className="player-id">
        <div className="player-art">
          <CoverArt
            seed={activeStream.name}
            coverUrl={activeStream.cover_url}
            avatarUrl={activeStream.profiles?.avatar_url}
            sizes="52px"
          />
        </div>
        <div className="player-copy">
          {isLive && (
            <span className="live-mark">
              <span className="tally-dot is-live" />
              LIVE
            </span>
          )}
          <Link href={roomHref} className="player-station">{activeStream.name}</Link>
          <span className="player-dj">DJ {activeStream.profiles?.username || 'Guest'}</span>
        </div>
      </div>
      <div className="player-center">
        <button className="player-transport" onClick={togglePlay} type="button" aria-label={isPlaying ? 'Pause' : 'Play'}>
          <PlayIcon playing={isPlaying} />
        </button>
        <LevelMeter />
        <Link href={roomHref} className="header-btn header-btn-line">
          {isLive ? 'Room' : 'Mixes'}
        </Link>
      </div>
      <div className="player-vol-container">
        <span>{isLive ? '192 KBPS' : 'MIX'}</span>
        <button className="mute-btn" type="button" onClick={toggleMute} aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'}>
          {muted || volume === 0 ? 'M' : 'VOL'}
        </button>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={muted ? 0 : volume}
          onChange={(e) => {
            const next = parseFloat(e.target.value)
            setMuted(next === 0)
            updateVolume(next)
          }}
        />
      </div>
    </div>
  )
}
