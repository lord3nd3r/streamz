import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { escapeIlike, isAllowedGenre, slugify, slugifyUsername } from './slug.ts'
import { filenameMatchesMount, safeRecordingName } from './recordings.ts'
import { rateLimit } from './rate-limit.ts'

describe('slugify', () => {
  it('strips punctuation and lowercases', () => {
    assert.equal(slugify('DJ Cool!'), 'dj-cool')
  })

  it('falls back when username is empty', () => {
    assert.equal(slugifyUsername(''), 'dj')
    assert.equal(slugifyUsername('Hello World'), 'hello-world')
  })
})

describe('escapeIlike', () => {
  it('escapes wildcards', () => {
    assert.equal(escapeIlike('100%_Live'), '100\\%\\_Live')
  })
})

describe('genres', () => {
  it('accepts known genres only', () => {
    assert.equal(isAllowedGenre('Techno'), true)
    assert.equal(isAllowedGenre('Jazz'), false)
  })
})

describe('recordings', () => {
  it('rejects path traversal', () => {
    assert.equal(safeRecordingName('../secret.mp3'), null)
    assert.equal(safeRecordingName('set.mp3'), 'set.mp3')
  })

  it('matches mount prefixes used by the sync daemon', () => {
    assert.equal(filenameMatchesMount('_live_dj-set-123_2026.mp3', '/live/dj-set-123'), true)
    assert.equal(filenameMatchesMount('_live_other_2026.mp3', '/live/dj-set-123'), false)
  })
})

describe('rateLimit', () => {
  it('blocks after the limit', () => {
    const key = `test-${Date.now()}`
    assert.equal(rateLimit(key, 2, 10_000), true)
    assert.equal(rateLimit(key, 2, 10_000), true)
    assert.equal(rateLimit(key, 2, 10_000), false)
  })
})
