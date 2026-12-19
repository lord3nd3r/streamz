import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { livePlaybackUrl, publicLiveUrl, recordingPlaybackUrl } = require('../lib/playback-url.js')

const ORIGINAL = {
  icecast: process.env.NEXT_PUBLIC_ICECAST_URL,
  site: process.env.NEXT_PUBLIC_SITE_URL,
}

beforeEach(() => {
  delete process.env.NEXT_PUBLIC_ICECAST_URL
  delete process.env.NEXT_PUBLIC_SITE_URL
})

afterEach(() => {
  if (ORIGINAL.icecast === undefined) delete process.env.NEXT_PUBLIC_ICECAST_URL
  else process.env.NEXT_PUBLIC_ICECAST_URL = ORIGINAL.icecast
  if (ORIGINAL.site === undefined) delete process.env.NEXT_PUBLIC_SITE_URL
  else process.env.NEXT_PUBLIC_SITE_URL = ORIGINAL.site
})

describe('playback URLs', () => {
  it('uses same-origin mounts for playback and sharing', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://app.example'
    assert.equal(livePlaybackUrl('/live/christmas'), '/live/christmas')
    assert.equal(publicLiveUrl('/live/christmas'), 'https://app.example/live/christmas')
  })

  it('uses the public Icecast origin for both playback and Copy MP3', () => {
    process.env.NEXT_PUBLIC_ICECAST_URL = 'https://audio.example'
    process.env.NEXT_PUBLIC_SITE_URL = 'https://app.example'
    assert.equal(livePlaybackUrl('/live/christmas'), 'https://audio.example/live/christmas')
    assert.equal(publicLiveUrl('/live/christmas'), 'https://audio.example/live/christmas')
  })

  it('builds recording playback paths', () => {
    assert.equal(recordingPlaybackUrl('set.mp3'), '/api/recordings/set.mp3')
  })
})
