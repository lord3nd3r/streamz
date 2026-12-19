const { createClient } = require('@supabase/supabase-js')
const { spawn } = require('child_process')
const path = require('path')
const fs = require('fs')

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

const ICECAST_BASE = process.env.ICECAST_INTERNAL_URL || 'http://127.0.0.1:8000'
const RECORDINGS_DIR = process.env.RECORDINGS_DIR || '/tmp/dumpfiles'

const activeRecordings = {}
const POLL_INTERVAL = 10000
const MAX_BACKOFF = 60000
let consecutiveFailures = 0
let totalSyncs = 0

process.on('uncaughtException', (err) => {
  console.error(`[FATAL] Uncaught exception: ${err.message}`)
  console.error(err.stack)
})

process.on('unhandledRejection', (reason) => {
  console.error('[FATAL] Unhandled rejection:', reason)
})

function recordingFilename(mount) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  return `${mount.replace(/\//g, '_')}_${timestamp}.mp3`
}

async function syncListeners() {
  try {
    const response = await fetch(`${ICECAST_BASE}/status-json.xsl`, {
      signal: AbortSignal.timeout(8000)
    })
    if (!response.ok) throw new Error(`Icecast status fetch failed: ${response.status}`)
    const data = await response.json()

    if (!data || !data.icestats) {
      throw new Error('Icecast returned malformed response (missing icestats)')
    }

    let sources = data.icestats.source
    if (!sources) sources = []
    if (!Array.isArray(sources)) sources = [sources]

    const icecastActiveMounts = sources.map(s => {
      let mount = s.listenurl || s.mount
      if (mount && mount.startsWith('http')) {
        const url = new URL(mount)
        mount = url.pathname
      }
      return { mount, listeners: s.listeners || 0 }
    }).filter(s => s.mount)

    const { data: dbStreams, error: dbError } = await supabase
      .from('live_streams')
      .select('id, dj_id, mount, record_stream, is_live')
    if (dbError) {
      throw new Error(`Supabase query failed: ${dbError.message}`)
    }

    const icecastMountPaths = new Set(icecastActiveMounts.map(am => am.mount))

    for (const s of icecastActiveMounts) {
      const { error: updateError } = await supabase.from('live_streams')
        .update({ listeners_count: s.listeners, is_live: true })
        .eq('mount', s.mount)

      if (updateError) {
        console.error(`Failed to update mount ${s.mount}: ${updateError.message}`)
      }

      const dbStream = dbStreams?.find(ds => ds.mount === s.mount)
      if (dbStream && dbStream.record_stream) {
        if (!activeRecordings[s.mount]) {
          fs.mkdirSync(RECORDINGS_DIR, { recursive: true })
          const filename = recordingFilename(s.mount)
          const outPath = path.join(RECORDINGS_DIR, filename)
          const curl = spawn('curl', ['-s', `${ICECAST_BASE}${s.mount}`, '-o', outPath])

          activeRecordings[s.mount] = { process: curl, filename }

          supabase.from('recordings').insert({
            dj_id: dbStream.dj_id,
            stream_id: dbStream.id,
            mount: s.mount,
            filename,
          }).then(({ error }) => {
            if (error) console.error(`Failed to index recording ${filename}: ${error.message}`)
          })

          curl.on('exit', (code) => {
            console.log(`Recording for ${s.mount} ended with code ${code}`)
            delete activeRecordings[s.mount]
          })

          curl.on('error', (err) => {
            console.error(`Recording process error for ${s.mount}: ${err.message}`)
            delete activeRecordings[s.mount]
          })
        }
      }
    }

    const stale = (dbStreams || []).filter(stream => stream.is_live && !icecastMountPaths.has(stream.mount))
    for (const stream of stale) {
      const { error } = await supabase.from('live_streams')
        .update({ is_live: false, listeners_count: 0 })
        .eq('id', stream.id)
      if (error) console.error(`Failed to mark ${stream.mount} offline: ${error.message}`)
    }

    for (const mount of Object.keys(activeRecordings)) {
      if (!icecastMountPaths.has(mount)) {
        console.log(`Stopping recording for ${mount} (stream ended)`)
        try {
          activeRecordings[mount].process.kill()
        } catch {
          // already dead
        }
        delete activeRecordings[mount]
      }
    }

    consecutiveFailures = 0
    totalSyncs++

    if (totalSyncs % 30 === 0) {
      console.log(`[HEARTBEAT] Synced ${totalSyncs} times. ${icecastActiveMounts.length} active streams. ${Object.keys(activeRecordings).length} recording. Uptime: ${Math.floor(process.uptime() / 60)}m`)
    }
  } catch (err) {
    consecutiveFailures++
    console.error(`[ERROR] Sync failed (attempt #${consecutiveFailures}): ${err.message}`)

    if (consecutiveFailures >= 5) {
      const backoff = Math.min(consecutiveFailures * POLL_INTERVAL, MAX_BACKOFF)
      console.warn(`[BACKOFF] ${consecutiveFailures} consecutive failures, next retry in ${backoff / 1000}s`)
    }
  }
}

async function runLoop() {
  while (true) {
    await syncListeners()
    const delay = consecutiveFailures >= 5
      ? Math.min(consecutiveFailures * POLL_INTERVAL, MAX_BACKOFF)
      : POLL_INTERVAL
    await new Promise(resolve => setTimeout(resolve, delay))
  }
}

console.log('Starting enhanced sync loop (Listener + Recording)...')
console.log(`Poll interval: ${POLL_INTERVAL / 1000}s | Max backoff: ${MAX_BACKOFF / 1000}s`)
runLoop()
