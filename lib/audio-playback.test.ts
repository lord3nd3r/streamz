import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  assignSrcAndPlay,
  configureAudioElement,
  isIOSOrIPadOS,
  isLikelyCorsOrMediaError,
  liveSrc,
  playbackKind,
  shouldAttachMediaElementSource,
} from './audio-playback.ts'

describe('isIOSOrIPadOS', () => {
  it('detects iPhone, iPod, and classic iPad user agents', () => {
    assert.equal(isIOSOrIPadOS({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }), true)
    assert.equal(isIOSOrIPadOS({ userAgent: 'Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X)' }), true)
    assert.equal(isIOSOrIPadOS({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 12_0 like Mac OS X)' }), true)
  })

  it('detects iPadOS 13+ Safari that reports Macintosh with multi-touch', () => {
    assert.equal(isIOSOrIPadOS({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
      platform: 'MacIntel',
      maxTouchPoints: 5,
    }), true)
  })

  it('treats a Macintosh UA with multi-touch as iPadOS even without platform', () => {
    assert.equal(isIOSOrIPadOS({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
      maxTouchPoints: 5,
    }), true)
  })

  it('does not treat desktop Mac, Windows, or Android as iOS', () => {
    assert.equal(isIOSOrIPadOS({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
      platform: 'MacIntel',
      maxTouchPoints: 0,
    }), false)
    assert.equal(isIOSOrIPadOS({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
      platform: 'Win32',
      maxTouchPoints: 0,
    }), false)
    assert.equal(isIOSOrIPadOS({
      userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36',
      platform: 'Linux armv8l',
      maxTouchPoints: 5,
    }), false)
  })

  it('returns false when navigator is missing', () => {
    assert.equal(isIOSOrIPadOS(null), false)
    assert.equal(isIOSOrIPadOS(undefined), false)
  })
})

describe('shouldAttachMediaElementSource', () => {
  it('skips the analyser graph on iOS and iPadOS', () => {
    assert.equal(shouldAttachMediaElementSource({ userAgent: 'iPhone' }), false)
    assert.equal(shouldAttachMediaElementSource({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      platform: 'MacIntel',
      maxTouchPoints: 5,
    }), false)
  })

  it('keeps the analyser graph on desktop browsers', () => {
    assert.equal(shouldAttachMediaElementSource({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0',
      platform: 'Win32',
      maxTouchPoints: 0,
    }), true)
  })
})

describe('playback helpers', () => {
  it('classifies live mounts and archive recordings', () => {
    assert.equal(playbackKind(null), 'live')
    assert.equal(playbackKind({ mount: '/live/techno' }), 'live')
    assert.equal(playbackKind({ mount: '/api/recordings/set.mp3' }), 'archive')
    assert.equal(playbackKind({ mount: '/live/techno', kind: 'archive' }), 'archive')
  })

  it('adds a cache-busting query to live sources', () => {
    assert.equal(liveSrc('/live/techno', 123), '/live/techno?t=123')
    assert.equal(liveSrc('/live/techno?foo=1', 123), '/live/techno?foo=1&t=123')
  })

  it('sets crossOrigin only when the analyser will attach', () => {
    const withAnalyser = fakeAudio()
    configureAudioElement(withAnalyser as unknown as HTMLAudioElement, { attachAnalyser: true })
    assert.equal(withAnalyser.preload, 'none')
    assert.equal(withAnalyser.crossOrigin, 'anonymous')
    assert.equal(withAnalyser.attrs.playsinline, 'true')

    const native = fakeAudio()
    native.crossOrigin = 'anonymous'
    native.attrs.crossorigin = 'anonymous'
    configureAudioElement(native as unknown as HTMLAudioElement, { attachAnalyser: false })
    assert.equal(native.preload, 'none')
    assert.equal(native.crossOrigin, null)
    assert.equal(native.attrs.crossorigin, undefined)
  })

  it('assigns src and calls play without load()', async () => {
    const audio = fakeAudio()
    const playResult = assignSrcAndPlay(audio as unknown as HTMLAudioElement, '/live/techno?t=1')
    assert.equal(audio.src, '/live/techno?t=1')
    assert.equal(audio.loadCalls, 0)
    assert.equal(audio.playCalls, 1)
    await playResult
  })

  it('recognizes CORS and media playback failures', () => {
    assert.equal(isLikelyCorsOrMediaError({ name: 'NotSupportedError' }), true)
    assert.equal(isLikelyCorsOrMediaError({ name: 'NotAllowedError' }), false)
    assert.equal(isLikelyCorsOrMediaError(null, {
      error: { code: 4 },
    } as HTMLAudioElement), true)
  })
})

function fakeAudio() {
  return {
    preload: '',
    crossOrigin: null as string | null,
    src: '',
    loadCalls: 0,
    playCalls: 0,
    attrs: {} as Record<string, string | undefined>,
    setAttribute(name: string, value: string) {
      this.attrs[name] = value
    },
    removeAttribute(name: string) {
      delete this.attrs[name]
    },
    load() {
      this.loadCalls += 1
    },
    play() {
      this.playCalls += 1
      return Promise.resolve()
    },
  }
}
