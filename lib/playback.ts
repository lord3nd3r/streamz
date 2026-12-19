export function livePlaybackUrl(mount: string): string {
  const path = mount.startsWith('/') ? mount : `/${mount}`
  const publicBase = process.env.NEXT_PUBLIC_ICECAST_URL?.replace(/\/$/, '')
  if (publicBase) return `${publicBase}${path}`
  return path
}

export function recordingPlaybackUrl(filename: string): string {
  return `/api/recordings/${encodeURIComponent(filename)}`
}

export function publicSiteOrigin(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
}

export function publicLiveUrl(mount: string): string {
  const path = mount.startsWith('/live/')
    ? mount
    : `/live/${mount.replace(/^\//, '')}`
  const origin = publicSiteOrigin()
  if (origin) return `${origin}${path}`
  const icecast = process.env.NEXT_PUBLIC_ICECAST_URL?.replace(/\/$/, '')
  if (icecast) return `${icecast}${path}`
  return path
}
