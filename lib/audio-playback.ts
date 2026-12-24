export type PlaybackKind = 'live' | 'archive'

export type NavigatorLike = {
  userAgent?: string
  platform?: string
  maxTouchPoints?: number
}

export type PlayableLike = {
  kind?: PlaybackKind
  mount: string
}

type AudioContextWindow = {
  AudioContext?: typeof AudioContext
  webkitAudioContext?: typeof AudioContext
}

/** iPhone/iPod/iPad, including iPadOS 13+ Safari which reports a Macintosh UA. */
export function isIOSOrIPadOS(nav: NavigatorLike | null | undefined = defaultNavigator()): boolean {
  if (!nav) return false
  const ua = nav.userAgent || ''
  if (/iPad|iPhone|iPod/i.test(ua)) return true

  const touchPoints = nav.maxTouchPoints ?? 0
  // iPadOS 13+ desktop-class Safari: Macintosh UA + multi-touch.
  if (nav.platform === 'MacIntel' && touchPoints > 1) return true
  // Extra WebKit touch check when platform is missing or spoofed.
  if (/Macintosh/i.test(ua) && touchPoints > 1) return true
  return false
}

/**
 * Web Audio `createMediaElementSource` silences live Icecast MP3 on iOS/iPadOS.
 * Desktop browsers still get the analyser visualizer.
 */
export function shouldAttachMediaElementSource(
  nav: NavigatorLike | null | undefined = defaultNavigator(),
): boolean {
  return !isIOSOrIPadOS(nav)
}

export function playbackKind(stream: PlayableLike | null): PlaybackKind {
  if (!stream) return 'live'
  if (stream.kind) return stream.kind
  return stream.mount.startsWith('/api/recordings/') ? 'archive' : 'live'
}

export function liveSrc(mount: string, now = Date.now()): string {
  return `${mount}${mount.includes('?') ? '&' : '?'}t=${now}`
}

export function configureAudioElement(
  audio: HTMLAudioElement,
  options: { attachAnalyser: boolean },
): void {
  audio.preload = 'none'
  audio.setAttribute('playsinline', 'true')

  if (options.attachAnalyser) {
    audio.crossOrigin = 'anonymous'
    return
  }

  audio.removeAttribute('crossorigin')
  audio.crossOrigin = null
}

/** Set the source and start playback without `load()`, which can drop the iOS user-gesture unlock. */
export function assignSrcAndPlay(audio: HTMLAudioElement, src: string): Promise<void> {
  audio.src = src
  return audio.play()
}

export function isLikelyCorsOrMediaError(error: unknown, audio?: HTMLAudioElement | null): boolean {
  const mediaCode = audio?.error?.code
  // 2 = MEDIA_ERR_NETWORK, 4 = MEDIA_ERR_SRC_NOT_SUPPORTED
  if (mediaCode === 2 || mediaCode === 4) {
    return true
  }

  if (!error || typeof error !== 'object' || !('name' in error)) return false
  const name = String((error as { name?: string }).name || '')
  return name === 'NotSupportedError' || name === 'MEDIA_ELEMENT_ERROR'
}

export function getAudioContextConstructor(
  win: AudioContextWindow | null | undefined = typeof window === 'undefined' ? undefined : window,
): typeof AudioContext | null {
  if (!win) return null
  return win.AudioContext || win.webkitAudioContext || null
}

function defaultNavigator(): NavigatorLike | undefined {
  return typeof navigator === 'undefined' ? undefined : navigator
}
