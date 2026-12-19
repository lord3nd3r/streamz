import { NextResponse } from 'next/server'
import { getAuthedProfile } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { safeRecordingName } from '@/lib/recordings'
import { findRecordingByFilename, findRecordingById } from '@/lib/recording-access'

export async function POST(request: Request) {
  const auth = await getAuthedProfile()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const body = await request.json() as { filename?: string; title?: string; recording_id?: string }
  const title = body.title?.trim()
  const filename = body.filename ? safeRecordingName(body.filename) : null
  const recordingId = body.recording_id?.trim() || null

  if (!title || (!filename && !recordingId)) {
    return NextResponse.json({ error: 'Title and recording are required' }, { status: 400 })
  }

  const recording = recordingId
    ? await findRecordingById(recordingId)
    : filename
      ? await findRecordingByFilename(filename)
      : null

  if (!recording) {
    return NextResponse.json({ error: 'Recording not found' }, { status: 404 })
  }
  if (recording.status && recording.status !== 'complete') {
    return NextResponse.json({ error: 'Only finished recordings can be published' }, { status: 409 })
  }
  if (recording.dj_id !== auth.user.id && !auth.profile.is_admin) {
    return NextResponse.json({ error: 'You can only publish your own recordings' }, { status: 403 })
  }

  const insertPayload = {
    dj_id: recording.dj_id,
    title,
    filename: recording.filename,
    recording_id: recording.id,
  }

  let { error } = await auth.supabase.from('published_mixes').insert(insertPayload)
  if (error && /recording_id/i.test(error.message)) {
    const fallback = await auth.supabase.from('published_mixes').insert({
      dj_id: recording.dj_id,
      title,
      filename: recording.filename,
    })
    error = fallback.error
  }

  if (error) {
    return NextResponse.json({ error: 'Could not publish mix' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}

export async function DELETE(request: Request) {
  const auth = await getAuthedProfile()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const body = await request.json() as { mix_id?: string; recording_id?: string; filename?: string }
  const admin = createAdminClient()

  let query = admin.from('published_mixes').select('id, dj_id, filename, recording_id')
  if (body.mix_id) query = query.eq('id', body.mix_id)
  else if (body.recording_id) query = query.eq('recording_id', body.recording_id)
  else if (body.filename) {
    const filename = safeRecordingName(body.filename)
    if (!filename) return NextResponse.json({ error: 'Invalid file type' }, { status: 400 })
    query = query.eq('filename', filename)
  } else {
    return NextResponse.json({ error: 'Mix id or recording is required' }, { status: 400 })
  }

  let { data: mix, error } = await query.maybeSingle()
  if (error && /recording_id/i.test(error.message)) {
    let fallback = admin.from('published_mixes').select('id, dj_id, filename')
    if (body.mix_id) fallback = fallback.eq('id', body.mix_id)
    else if (body.filename) fallback = fallback.eq('filename', body.filename)
    const result = await fallback.maybeSingle()
    mix = result.data as typeof mix
    error = result.error
  }

  if (error) return NextResponse.json({ error: 'Could not unpublish mix' }, { status: 500 })
  if (!mix) return NextResponse.json({ error: 'Published mix not found' }, { status: 404 })
  if (mix.dj_id !== auth.user.id && !auth.profile.is_admin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const deleted = await auth.supabase.from('published_mixes').delete().eq('id', mix.id)
  if (deleted.error) {
    const adminDelete = await admin.from('published_mixes').delete().eq('id', mix.id)
    if (adminDelete.error) {
      return NextResponse.json({ error: 'Could not unpublish mix' }, { status: 500 })
    }
  }

  return NextResponse.json({ ok: true })
}
