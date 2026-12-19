import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { parseByteRange } = require('../lib/http-range.js')

describe('parseByteRange', () => {
  it('returns null when no range is requested', () => {
    assert.equal(parseByteRange(null, 1000), null)
  })

  it('parses an inclusive byte range', () => {
    assert.deepEqual(parseByteRange('bytes=0-99', 1000), { start: 0, end: 99 })
    assert.deepEqual(parseByteRange('bytes=100-', 1000), { start: 100, end: 999 })
  })

  it('parses a suffix range', () => {
    assert.deepEqual(parseByteRange('bytes=-50', 1000), { start: 950, end: 999 })
  })

  it('rejects unsatisfiable ranges', () => {
    assert.equal(parseByteRange('bytes=1000-1001', 1000), 'unsatisfiable')
    assert.equal(parseByteRange('bytes=abc', 1000), 'unsatisfiable')
  })
})
