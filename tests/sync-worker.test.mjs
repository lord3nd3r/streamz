import { describe, it, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { createSyncWorker, healthIsOk, writeHealth } = require('../scripts/sync-core.js')
const { MIN_AUDIO_BYTES } = require('../scripts/recording-files.js')

function mp3Bytes(size = MIN_AUDIO_BYTES + 32) {
  const buf = Buffer.alloc(size, 0)
  buf[0] = 0xff
  buf[1] = 0xfb
  return buf
}

function fakeProcess() {
  const proc = new EventEmitter()
  proc.killed = false
  proc.kill = () => {
    proc.killed = true
    queueMicrotask(() => proc.emit('exit', 0))
  }
  return proc
}

let dir
let healthPath

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'streamz-sync-'))
  healthPath = path.join(dir, 'health.json')
})

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

describe('sync worker recording consent', () => {
  it('stops capture on the next poll when recording is turned off', async () => {
    const streams = [{
      id: 's1',
      dj_id: 'dj1',
      mount: '/live/one',
      record_stream: true,
      is_live: true,
    }]
    const starts = []
    const worker = createSyncWorker({
      icecastBase: 'http://icecast:8000',
      recordingsDir: dir,
      healthPath,
      fetchStatus: async () => ({
        icestats: { source: { listenurl: 'http://icecast:8000/live/one', listeners: 2 } },
      }),
      db: {
        listStreams: async () => streams.map((s) => ({ ...s })),
        markLive: async () => {},
        markOffline: async () => {},
        setRecordingStatus: async () => {},
        finalizeRecording: async () => {},
      },
      spawnRecorder: (_url, outPath) => {
        starts.push(outPath)
        fs.writeFileSync(outPath, mp3Bytes())
        return fakeProcess()
      },
      log: { log() {}, error() {}, warn() {} },
    })

    await worker.poll()
    assert.equal(starts.length, 1)
    assert.equal(Object.keys(worker.activeRecordings).length, 1)

    streams[0].record_stream = false
    await worker.poll()
    assert.equal(Object.keys(worker.activeRecordings).length, 0)
    assert.equal(starts.length, 1)
    const completed = fs.readdirSync(dir).filter((name) => name.endsWith('.mp3'))
    assert.equal(completed.length, 1)

    streams[0].record_stream = true
    await worker.poll()
    assert.equal(starts.length, 2)
    assert.equal(Object.keys(worker.activeRecordings).length, 1)
  })

  it('does not start a second recorder for a disabled mount', async () => {
    const streams = [
      { id: 's1', dj_id: 'dj1', mount: '/live/one', record_stream: true, is_live: true },
      { id: 's2', dj_id: 'dj2', mount: '/live/two', record_stream: false, is_live: true },
    ]
    const starts = []
    const worker = createSyncWorker({
      icecastBase: 'http://icecast:8000',
      recordingsDir: dir,
      healthPath,
      fetchStatus: async () => ({
        icestats: {
          source: [
            { listenurl: 'http://icecast:8000/live/one', listeners: 1 },
            { listenurl: 'http://icecast:8000/live/two', listeners: 1 },
          ],
        },
      }),
      db: {
        listStreams: async () => streams.map((s) => ({ ...s })),
        markLive: async () => {},
        markOffline: async () => {},
        setRecordingStatus: async () => {},
        finalizeRecording: async () => {},
      },
      spawnRecorder: (_url, outPath) => {
        starts.push(outPath)
        fs.writeFileSync(outPath, mp3Bytes())
        return fakeProcess()
      },
      log: { log() {}, error() {}, warn() {} },
    })

    await worker.poll()
    assert.equal(starts.length, 1)
    assert.match(starts[0], /_live_one_/)
  })

  it('stops capture when a station is removed', async () => {
    let streams = [{
      id: 's1',
      dj_id: 'dj1',
      mount: '/live/one',
      record_stream: true,
      is_live: true,
    }]
    const worker = createSyncWorker({
      icecastBase: 'http://icecast:8000',
      recordingsDir: dir,
      healthPath,
      fetchStatus: async () => ({
        icestats: { source: { listenurl: 'http://icecast:8000/live/one', listeners: 1 } },
      }),
      db: {
        listStreams: async () => streams.map((s) => ({ ...s })),
        markLive: async () => {},
        markOffline: async () => {},
        setRecordingStatus: async () => {},
        finalizeRecording: async () => {},
      },
      spawnRecorder: (_url, outPath) => {
        fs.writeFileSync(outPath, mp3Bytes())
        return fakeProcess()
      },
      log: { log() {}, error() {}, warn() {} },
    })

    await worker.poll()
    streams = []
    await worker.poll()
    assert.equal(Object.keys(worker.activeRecordings).length, 0)
  })
})

describe('sync health', () => {
  it('treats a fresh successful sync as healthy', () => {
    writeHealth(healthPath, {
      ok: true,
      lastSuccessAt: new Date().toISOString(),
    })
    const health = JSON.parse(fs.readFileSync(healthPath, 'utf8'))
    assert.equal(healthIsOk(health), true)
  })

  it('fails when the last success is stale', () => {
    const health = {
      ok: true,
      lastSuccessAt: new Date(Date.now() - 120_000).toISOString(),
    }
    assert.equal(healthIsOk(health), false)
  })
})
