import { NextResponse } from 'next/server'
import { getAuthedProfile } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { filenameMatchesAnyMount, safeRecordingName } from '@/lib/recordings'

export async function POST(request: Request) {
  const auth = await getAuthedProfile()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const body = await request.json() as { filename?: string; title?: string }
  const filename = body.filename ? safeRecordingName(body.filename) : null
  const title = body.title?.trim()

  if (!filename || !title) {
    return NextResponse.json({ error: 'Title and recording filename are required' }, { status: 400 })
  }

  const { data: streams } = await auth.supabase
    .from('live_streams')
    .select('mount')
    .eq('dj_id', auth.user.id)

  const mounts = (streams || []).map((s) => s.mount)
  const admin = createAdminClient()
  const { data: recording } = await admin
    .from('recordings')
    .select('dj_id, filename')
    .eq('filename', filename)
    .maybeSingle()

  const ownsRecording = recording?.dj_id === auth.user.id || filenameMatchesAnyMount(filename, mounts)
  if (!ownsRecording && !auth.profile.is_admin) {
    return NextResponse.json({ error: 'You can only publish your own recordings' }, { status: 403 })
  }

  const { error } = await auth.supabase.from('published_mixes').insert({
    dj_id: auth.user.id,
    title,
    filename,
  })

  if (error) {
    return NextResponse.json({ error: 'Could not publish mix' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
