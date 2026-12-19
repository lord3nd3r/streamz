function mountPath(mount: string): string {
  return mount.startsWith('/') ? mount : `/${mount}`
}

function icecastPublicBase(): string {
  return (process.env.NEXT_PUBLIC_ICECAST_URL || '').replace(/\/$/, '')
}

export function publicSiteOrigin(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
}

/** Same-origin or Icecast URL used by both the player and Copy MP3. */
export function livePlaybackUrl(mount: string): string {
  const path = mountPath(mount)
  const publicBase = icecastPublicBase()
  if (publicBase) return `${publicBase}${path}`
  return path
}

export function recordingPlaybackUrl(filename: string): string {
  return `/api/recordings/${encodeURIComponent(filename)}`
}

/** Absolute public URL for sharing. Uses the same origin as livePlaybackUrl. */
export function publicLiveUrl(mount: string): string {
  const playback = livePlaybackUrl(mount)
  if (/^https?:\/\//i.test(playback)) return playback
  const origin = publicSiteOrigin()
  if (origin) return `${origin}${playback.startsWith('/') ? playback : `/${playback}`}`
  return playback
}
