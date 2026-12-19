import { NextResponse } from 'next/server'
import fs from 'fs/promises'
import path from 'path'
import { getAuthedProfile } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { recordingsDir } from '@/lib/recordings'

export const runtime = 'nodejs'

function isPartial(name: string) {
  return name.endsWith('.part') || name.endsWith('.tmp') || name.endsWith('.partial')
}

export async function GET() {
  const auth = await getAuthedProfile()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const admin = createAdminClient()
  let ownedQuery = await admin
    .from('recordings')
    .select('id, filename, status, created_at')
    .eq('dj_id', auth.user.id)

  if (ownedQuery.error && /status/i.test(ownedQuery.error.message)) {
    ownedQuery = await admin
      .from('recordings')
      .select('id, filename, created_at')
      .eq('dj_id', auth.user.id) as typeof ownedQuery
  }

  if (ownedQuery.error) {
    return NextResponse.json({ error: 'Could not load recording index' }, { status: 503 })
  }

  let publishedQuery = await admin
    .from('published_mixes')
    .select('id, filename, recording_id')
    .eq('dj_id', auth.user.id)

  if (publishedQuery.error && /recording_id/i.test(publishedQuery.error.message)) {
    publishedQuery = await admin
      .from('published_mixes')
      .select('id, filename')
      .eq('dj_id', auth.user.id) as typeof publishedQuery
  }

  const publishedByRecording = new Map<string, string>()
  const publishedByFilename = new Map<string, string>()
  for (const row of publishedQuery.data || []) {
    publishedByFilename.set(row.filename, row.id)
    if ('recording_id' in row && row.recording_id) publishedByRecording.set(String(row.recording_id), row.id)
  }

  const ownedRows = ownedQuery.data || []
  const ownedByName = new Map(ownedRows.map((row) => [row.filename, row]))
  const dir = recordingsDir()

  let files: string[]
  try {
    files = await fs.readdir(dir)
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : ''
    if (code === 'ENOENT') {
      return NextResponse.json({ recordings: [] })
    }
    return NextResponse.json({ error: 'Recording storage is unavailable' }, { status: 503 })
  }

  const visible = auth.profile.is_admin
    ? files.filter((f) => f.endsWith('.mp3') && !isPartial(f))
    : files.filter((f) => f.endsWith('.mp3') && !isPartial(f) && ownedByName.has(f))

  try {
    const recordings = await Promise.all(
      visible.map(async (f) => {
        const safeName = path.basename(f)
        const filePath = path.join(dir, safeName)
        const stats = await fs.stat(filePath)
        const row = ownedByName.get(safeName)
        const mixId = (row?.id && publishedByRecording.get(row.id)) || publishedByFilename.get(safeName) || null
        return {
          id: row?.id || null,
          name: safeName,
          size: Math.round(stats.size / 1024 / 1024 * 10) / 10 + ' MB',
          modified: stats.mtime.toISOString().split('T')[0],
          url: `/api/recordings/${encodeURIComponent(safeName)}`,
          status: row && 'status' in row && row.status ? row.status : 'complete',
          published: Boolean(mixId),
          mixId,
        }
      })
    )
    return NextResponse.json({ recordings })
  } catch {
    return NextResponse.json({ error: 'Recording storage is unavailable' }, { status: 503 })
  }
}
