const { createClient } = require('@supabase/supabase-js')
const { createSyncWorker, POLL_INTERVAL, MAX_BACKOFF } = require('./sync-core')

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

const ICECAST_BASE = process.env.ICECAST_INTERNAL_URL || 'http://127.0.0.1:8000'
const RECORDINGS_DIR = process.env.RECORDINGS_DIR || '/tmp/dumpfiles'
const HEALTH_PATH = process.env.SYNC_HEALTH_PATH || '/tmp/sync-health.json'

process.on('uncaughtException', (err) => {
  console.error(`[FATAL] Uncaught exception: ${err.message}`)
  console.error(err.stack)
})

process.on('unhandledRejection', (reason) => {
  console.error('[FATAL] Unhandled rejection:', reason)
})

function missingColumn(error) {
  const message = error?.message || ''
  return /broadcast_enabled|recording_status|byte_size|finalized_at|status/i.test(message)
}

async function listStreams() {
  const full = await supabase
    .from('live_streams')
    .select('id, dj_id, mount, record_stream, is_live, broadcast_enabled, recording_status')
  if (!full.error) return full.data || []
  if (!missingColumn(full.error)) throw new Error(`Supabase query failed: ${full.error.message}`)

  const fallback = await supabase
    .from('live_streams')
    .select('id, dj_id, mount, record_stream, is_live')
  if (fallback.error) throw new Error(`Supabase query failed: ${fallback.error.message}`)
  return fallback.data || []
}

const db = {
  listStreams,
  async markLive(mount, listeners) {
    const { error } = await supabase.from('live_streams')
      .update({ listeners_count: listeners, is_live: true })
      .eq('mount', mount)
    if (error) console.error(`Failed to update mount ${mount}: ${error.message}`)
  },
  async markOffline(id, mount) {
    const { error } = await supabase.from('live_streams')
      .update({ is_live: false, listeners_count: 0 })
      .eq('id', id)
    if (error) console.error(`Failed to mark ${mount} offline: ${error.message}`)
  },
  async setRecordingStatus(streamId, status) {
    const { error } = await supabase.from('live_streams')
      .update({ recording_status: status })
      .eq('id', streamId)
    if (error && !missingColumn(error)) {
      console.error(`Failed to set recording_status for ${streamId}: ${error.message}`)
    }
  },
  async finalizeRecording(row) {
    const payload = {
      dj_id: row.dj_id,
      stream_id: row.stream_id,
      mount: row.mount,
      filename: row.filename,
      status: 'complete',
      byte_size: row.byte_size,
      finalized_at: new Date().toISOString(),
    }
    const inserted = await supabase.from('recordings').insert(payload)
    if (!inserted.error) return
    if (missingColumn(inserted.error)) {
      const fallback = await supabase.from('recordings').insert({
        dj_id: row.dj_id,
        stream_id: row.stream_id,
        mount: row.mount,
        filename: row.filename,
      })
      if (fallback.error) console.error(`Failed to index recording ${row.filename}: ${fallback.error.message}`)
      return
    }
    console.error(`Failed to index recording ${row.filename}: ${inserted.error.message}`)
  },
  async markRecordingFailed(filename, reason) {
    console.error(`Recording ${filename} failed validation: ${reason}`)
  },
}

async function fetchStatus() {
  const response = await fetch(`${ICECAST_BASE}/status-json.xsl`, {
    signal: AbortSignal.timeout(8000)
  })
  if (!response.ok) throw new Error(`Icecast status fetch failed: ${response.status}`)
  return response.json()
}

const worker = createSyncWorker({
  icecastBase: ICECAST_BASE,
  recordingsDir: RECORDINGS_DIR,
  healthPath: HEALTH_PATH,
  db,
  fetchStatus,
})

async function runLoop() {
  while (true) {
    await worker.poll()
    await new Promise((resolve) => setTimeout(resolve, worker.nextDelay()))
  }
}

if (require.main === module) {
  console.log('Starting enhanced sync loop (Listener + Recording)...')
  console.log(`Poll interval: ${POLL_INTERVAL / 1000}s | Max backoff: ${MAX_BACKOFF / 1000}s`)
  runLoop()
}

module.exports = { worker, db }
