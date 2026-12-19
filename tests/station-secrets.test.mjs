import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { readStoreFromDisk, withStore } = require('../lib/secrets-store.js')

let dir
let secretsFile

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'streamz-secrets-'))
  secretsFile = path.join(dir, 'station-secrets.json')
  process.env.STATION_SECRETS_PATH = secretsFile
})

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

describe('station secrets store', () => {
  it('treats a missing file as first initialization', () => {
    assert.deepEqual(readStoreFromDisk(), {})
  })

  it('preserves existing mount-keyed passwords', () => {
    fs.writeFileSync(secretsFile, JSON.stringify({ '/live/end3r': 'keep-me' }))
    withStore((store) => {
      store['/live/new-station'] = 'fresh'
    })
    const stored = JSON.parse(fs.readFileSync(secretsFile, 'utf8'))
    assert.equal(stored['/live/end3r'], 'keep-me')
    assert.equal(stored['/live/new-station'], 'fresh')
    assert.equal(JSON.parse(fs.readFileSync(`${secretsFile}.bak`, 'utf8'))['/live/end3r'], 'keep-me')
  })

  it('does not overwrite a corrupt store with an empty object', () => {
    fs.writeFileSync(secretsFile, '{not-json')
    assert.throws(() => readStoreFromDisk())
    assert.throws(() => withStore((store) => { store['/live/x'] = 'nope' }))
    assert.equal(fs.readFileSync(secretsFile, 'utf8'), '{not-json')
  })

  it('recovers from a stale lock file', () => {
    fs.writeFileSync(secretsFile, JSON.stringify({ '/live/end3r': 'keep-me' }))
    const lock = `${secretsFile}.lock`
    fs.writeFileSync(lock, '999999')
    const past = Date.now() - 60_000
    fs.utimesSync(lock, past / 1000, past / 1000)
    withStore((store) => {
      store['/live/end3r'] = 'keep-me'
    })
    assert.equal(JSON.parse(fs.readFileSync(secretsFile, 'utf8'))['/live/end3r'], 'keep-me')
  })
})
