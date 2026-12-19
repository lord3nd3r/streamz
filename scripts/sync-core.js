const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')
const {
  partialPathFor,
  finalizeRecording,
} = require('./recording-files')

const POLL_INTERVAL = 10000
const MAX_BACKOFF = 60000
const HEALTH_STALE_MS = 90_000

function recordingFilename(mount, now = new Date()) {
  const timestamp = now.toISOString().replace(/[:.]/g, '-')
  return `${mount.replace(/\//g, '_')}_${timestamp}.mp3`
}

function diskFreeBytes(dir) {
  try {
    const stats = fs.statfsSync(dir)
    return Number(stats.bavail) * Number(stats.bsize)
  } catch {
    return null
  }
}

function writeHealth(healthPath, payload) {
  const tmp = `${healthPath}.${process.pid}.tmp`
  fs.mkdirSync(path.dirname(healthPath), { recursive: true })
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2))
  fs.renameSync(tmp, healthPath)
}

function readHealth(healthPath) {
  return JSON.parse(fs.readFileSync(healthPath, 'utf8'))
}

function healthIsOk(health, now = Date.now(), staleMs = HEALTH_STALE_MS) {
  if (!health || !health.lastSuccessAt) return false
  const last = Date.parse(health.lastSuccessAt)
  if (!Number.isFinite(last)) return false
  return now - last <= staleMs && health.ok !== false
}

function defaultSpawnRecorder(url, outPath) {
  return spawn('curl', ['-s', url, '-o', outPath])
}

function createSyncWorker(options) {
  const {
    icecastBase,
    recordingsDir,
    healthPath,
    db,
    fetchStatus,
    spawnRecorder = defaultSpawnRecorder,
    now = () => new Date(),
    log = console,
  } = options

  const activeRecordings = {}
  let consecutiveFailures = 0
  let totalSyncs = 0
  let lastSuccessAt = null
  let lastError = null
  let lastBytesWritten = 0

  function persistHealth(ok) {
    if (!healthPath) return
    writeHealth(healthPath, {
      ok,
      lastSuccessAt,
      lastError,
      consecutiveFailures,
      totalSyncs,
      activeRecordings: Object.keys(activeRecordings).length,
      lastBytesWritten,
      diskFreeBytes: diskFreeBytes(recordingsDir),
      updatedAt: now().toISOString(),
    })
  }

  async function setRecordingStatus(streamId, status) {
    if (!streamId || !db.setRecordingStatus) return
    try {
      await db.setRecordingStatus(streamId, status)
    } catch (err) {
      log.error(`Failed to set recording status ${status} for ${streamId}: ${err.message}`)
    }
  }

  async function finalizeMount(mount, reason) {
    const rec = activeRecordings[mount]
    if (!rec) return
    delete activeRecordings[mount]
    log.log(`Stopping recording for ${mount} (${reason})`)
    try {
      rec.process.kill()
    } catch {
      // already dead
    }

    await new Promise((resolve) => {
      if (rec.exited) return resolve()
      rec.process.once('exit', resolve)
      setTimeout(resolve, 2000)
    })

    try {
      if (!fs.existsSync(rec.partialPath)) {
        await setRecordingStatus(rec.streamId, 'idle')
        return
      }
      const result = finalizeRecording(rec.partialPath, rec.finalPath)
      if (!result.ok) {
        log.error(`Discarded incomplete recording for ${mount}: ${result.error}`)
        if (db.markRecordingFailed) await db.markRecordingFailed(rec.filename, result.error)
        await setRecordingStatus(rec.streamId, 'idle')
        return
      }
      lastBytesWritten = result.size
      if (db.finalizeRecording) {
        await db.finalizeRecording({
          dj_id: rec.djId,
          stream_id: rec.streamId,
          mount,
          filename: rec.filename,
          byte_size: result.size,
        })
      }
    } catch (err) {
      log.error(`Failed to finalize recording for ${mount}: ${err.message}`)
    }
    await setRecordingStatus(rec.streamId, 'idle')
  }

  async function startRecording(source, dbStream) {
    fs.mkdirSync(recordingsDir, { recursive: true })
    const filename = recordingFilename(source.mount, now())
    const finalPath = path.join(recordingsDir, filename)
    const partialPath = partialPathFor(finalPath)
    const curl = spawnRecorder(`${icecastBase}${source.mount}`, partialPath)
    const rec = {
      process: curl,
      filename,
      finalPath,
      partialPath,
      streamId: dbStream.id,
      djId: dbStream.dj_id,
      exited: false,
    }
    activeRecordings[source.mount] = rec

    curl.on('exit', (code) => {
      rec.exited = true
      log.log(`Recording for ${source.mount} ended with code ${code}`)
    })
    curl.on('error', (err) => {
      rec.exited = true
      log.error(`Recording process error for ${source.mount}: ${err.message}`)
    })

    await setRecordingStatus(dbStream.id, 'recording')
  }

  async function poll() {
    try {
      const data = await fetchStatus()
      if (!data || !data.icestats) {
        throw new Error('Icecast returned malformed response (missing icestats)')
      }

      let sources = data.icestats.source
      if (!sources) sources = []
      if (!Array.isArray(sources)) sources = [sources]

      const icecastActiveMounts = sources.map((s) => {
        let mount = s.listenurl || s.mount
        if (mount && mount.startsWith('http')) {
          const url = new URL(mount)
          mount = url.pathname
        }
        return { mount, listeners: s.listeners || 0 }
      }).filter((s) => s.mount)

      const dbStreams = await db.listStreams()
      const icecastMountPaths = new Set(icecastActiveMounts.map((am) => am.mount))
      const streamsByMount = new Map((dbStreams || []).map((stream) => [stream.mount, stream]))

      for (const source of icecastActiveMounts) {
        await db.markLive(source.mount, source.listeners)
        const dbStream = streamsByMount.get(source.mount)
        if (!dbStream) continue

        const wantsRecord = Boolean(dbStream.record_stream)
        const current = activeRecordings[source.mount]
        if (wantsRecord && !current) {
          await startRecording(source, dbStream)
        } else if (!wantsRecord && current) {
          await setRecordingStatus(dbStream.id, 'stopping')
          await finalizeMount(source.mount, 'recording disabled')
        }
      }

      const stale = (dbStreams || []).filter((stream) => stream.is_live && !icecastMountPaths.has(stream.mount))
      for (const stream of stale) {
        await db.markOffline(stream.id, stream.mount)
      }

      for (const mount of Object.keys(activeRecordings)) {
        const stream = streamsByMount.get(mount)
        if (!icecastMountPaths.has(mount)) {
          await finalizeMount(mount, 'stream ended')
        } else if (!stream) {
          await finalizeMount(mount, 'station removed')
        }
      }

      consecutiveFailures = 0
      totalSyncs++
      lastSuccessAt = now().toISOString()
      lastError = null
      persistHealth(true)

      if (totalSyncs % 30 === 0) {
        log.log(`[HEARTBEAT] Synced ${totalSyncs} times. ${icecastActiveMounts.length} active streams. ${Object.keys(activeRecordings).length} recording. Uptime: ${Math.floor(process.uptime() / 60)}m`)
      }
    } catch (err) {
      consecutiveFailures++
      lastError = err.message
      persistHealth(false)
      log.error(`[ERROR] Sync failed (attempt #${consecutiveFailures}): ${err.message}`)
      if (consecutiveFailures >= 5) {
        const backoff = Math.min(consecutiveFailures * POLL_INTERVAL, MAX_BACKOFF)
        log.warn(`[BACKOFF] ${consecutiveFailures} consecutive failures, next retry in ${backoff / 1000}s`)
      }
    }
  }

  function nextDelay() {
    return consecutiveFailures >= 5
      ? Math.min(consecutiveFailures * POLL_INTERVAL, MAX_BACKOFF)
      : POLL_INTERVAL
  }

  return {
    poll,
    nextDelay,
    activeRecordings,
    getState() {
      return { consecutiveFailures, totalSyncs, lastSuccessAt, lastError, lastBytesWritten }
    },
  }
}

module.exports = {
  POLL_INTERVAL,
  MAX_BACKOFF,
  HEALTH_STALE_MS,
  recordingFilename,
  createSyncWorker,
  writeHealth,
  readHealth,
  healthIsOk,
  diskFreeBytes,
}
