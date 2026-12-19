import { NextResponse } from 'next/server'
import fs from 'fs/promises'
import path from 'path'
import { getAuthedProfile } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { filenameMatchesAnyMount, recordingsDir } from '@/lib/recordings'

export const runtime = 'nodejs'

export async function GET() {
  const auth = await getAuthedProfile()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { data: streams } = await auth.supabase
    .from('live_streams')
    .select('mount')
    .eq('dj_id', auth.user.id)

  const mounts = (streams || []).map((s) => s.mount)
  const admin = createAdminClient()
  const { data: ownedRows } = await admin
    .from('recordings')
    .select('filename')
    .eq('dj_id', auth.user.id)

  const ownedNames = new Set((ownedRows || []).map((row) => row.filename))
  const dir = recordingsDir()

  try {
    const files = await fs.readdir(dir)
    const recordings = await Promise.all(
      files
        .filter((f) => f.endsWith('.mp3'))
        .filter((f) => auth.profile.is_admin || ownedNames.has(f) || filenameMatchesAnyMount(f, mounts))
        .map(async (f) => {
          const safeName = path.basename(f)
          const filePath = path.join(dir, safeName)
          const stats = await fs.stat(filePath)
          return {
            name: safeName,
            size: Math.round(stats.size / 1024 / 1024 * 10) / 10 + ' MB',
            modified: stats.mtime.toISOString().split('T')[0],
            url: `/api/recordings/${encodeURIComponent(safeName)}`,
          }
        })
    )
    return NextResponse.json({ recordings })
  } catch {
    return NextResponse.json({ recordings: [] })
  }
}
