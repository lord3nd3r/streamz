function mountPath(mount) {
  return mount.startsWith('/') ? mount : `/${mount}`
}

function icecastPublicBase() {
  return (process.env.NEXT_PUBLIC_ICECAST_URL || '').replace(/\/$/, '')
}

function publicSiteOrigin() {
  return (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
}

function livePlaybackUrl(mount) {
  const path = mountPath(mount)
  const publicBase = icecastPublicBase()
  if (publicBase) return `${publicBase}${path}`
  return path
}

function recordingPlaybackUrl(filename) {
  return `/api/recordings/${encodeURIComponent(filename)}`
}

function publicLiveUrl(mount) {
  const playback = livePlaybackUrl(mount)
  if (/^https?:\/\//i.test(playback)) return playback
  const origin = publicSiteOrigin()
  if (origin) return `${origin}${playback.startsWith('/') ? playback : `/${playback}`}`
  return playback
}

module.exports = {
  livePlaybackUrl,
  recordingPlaybackUrl,
  publicSiteOrigin,
  publicLiveUrl,
}
