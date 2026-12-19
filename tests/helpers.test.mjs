import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { finalizeRecording, looksLikeMp3 } = require('../scripts/recording-files.js')

describe('slug helpers via source', () => {
  it('keeps existing genre and recording helpers available', async () => {
    const source = fs.readFileSync(new URL('../lib/slug.ts', import.meta.url), 'utf8')
    assert.match(source, /STREAM_GENRES/)
    assert.match(source, /'Other'/)
  })
})

describe('recording finalization', () => {
  it('rejects tiny or non-audio files', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'streamz-rec-'))
    const partial = path.join(dir, 'set.mp3.part')
    const finalPath = path.join(dir, 'set.mp3')
    fs.writeFileSync(partial, 'nope')
    const result = finalizeRecording(partial, finalPath)
    assert.equal(result.ok, false)
    assert.equal(fs.existsSync(finalPath), false)
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('accepts MP3 frame sync bytes', () => {
    assert.equal(looksLikeMp3(Buffer.from([0xff, 0xfb, 0x90, 0x00])), true)
    assert.equal(looksLikeMp3(Buffer.from('ID3xxxx')), true)
  })
})
