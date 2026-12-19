'use client'

import { useAudio } from '@/context/AudioContext'
import CoverArt from '@/components/CoverArt'
import { recordingPlaybackUrl } from '@/lib/playback'
import type { PublishedMix } from '@/types/supabase'
import Link from 'next/link'

type MixView = PublishedMix & {
  profiles: { username: string | null; avatar_url: string | null } | null
}

export default function MixesClient({ initialMixes }: { initialMixes: MixView[] }) {
  const { activeStream, isPlaying, playStream, togglePlay } = useAudio()

  if (initialMixes.length === 0) {
    return (
      <div className="empty">
        No mixes have been published yet.{' '}
        <Link href="/">Listen to live On Air sets</Link>
      </div>
    )
  }

  return (
    <div className="mix-grid">
      {initialMixes.map((mix) => {
        const pseudoStream = {
          id: mix.id,
          name: mix.title,
          mount: recordingPlaybackUrl(mix.filename),
          kind: 'archive' as const,
          profiles: mix.profiles
        }

        const isThisPlaying = activeStream?.id === mix.id && isPlaying

        return (
          <div key={mix.id} className="mix-card">
            <button
              type="button"
              className="mix-art"
              aria-label={isThisPlaying ? `Pause ${mix.title}` : `Play ${mix.title}`}
              onClick={() => activeStream?.id === mix.id ? togglePlay() : playStream(pseudoStream)}
            >
              <CoverArt seed={mix.title} avatarUrl={mix.profiles?.avatar_url} sizes="84px" />
            </button>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="mix-title">{mix.title}</div>
              <div className="broadcast-dj" style={{ margin: '6px 0 8px' }}>
                DJ {mix.profiles?.username || 'Guest'}
              </div>
              <div className="mix-date">
                {isThisPlaying ? 'Playing' : new Date(mix.created_at).toLocaleDateString()}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
