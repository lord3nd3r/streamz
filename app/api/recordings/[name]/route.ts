import { NextResponse } from 'next/server'
import fs from 'fs/promises'
import { createReadStream } from 'fs'
import path from 'path'
import { Readable } from 'stream'
import { createClient } from '@/lib/supabase/server'
import { getAuthedProfile } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { filenameMatchesAnyMount, recordingsDir, safeRecordingName } from '@/lib/recordings'

export const runtime = 'nodejs'

async function canAccessRecording(filename: string, userId: string | null, isAdmin: boolean) {
  const admin = createAdminClient()
  const { data: published } = await admin
    .from('published_mixes')
    .select('id')
    .eq('filename', filename)
    .maybeSingle()

  if (published) return true
  if (!userId) return false
  if (isAdmin) return true

  const { data: recording } = await admin
    .from('recordings')
    .select('dj_id')
    .eq('filename', filename)
    .maybeSingle()

  if (recording?.dj_id === userId) return true

  const supabase = await createClient()
  const { data: streams } = await supabase
    .from('live_streams')
    .select('mount')
    .eq('dj_id', userId)

  return filenameMatchesAnyMount(filename, (streams || []).map((s) => s.mount))
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> }
) {
  const { name } = await params
  const safeName = safeRecordingName(name)
  if (!safeName) {
    return NextResponse.json({ error: 'Invalid file type' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  let isAdmin = false
  if (user) {
    const { data: profile } = await supabase.from('profiles').select('is_admin, is_banned').eq('id', user.id).maybeSingle()
    if (profile?.is_banned) {
      return NextResponse.json({ error: 'You are banned' }, { status: 403 })
    }
    isAdmin = Boolean(profile?.is_admin)
  }

  const allowed = await canAccessRecording(safeName, user?.id ?? null, isAdmin)
  if (!allowed) {
    return NextResponse.json({ error: 'Forbidden' }, { status: user ? 403 : 401 })
  }

  const filePath = path.join(recordingsDir(), safeName)
  try {
    const stats = await fs.stat(filePath)
    const stream = createReadStream(filePath)
    return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(stats.size),
        'Content-Disposition': `inline; filename="${safeName}"`,
        'Cache-Control': 'private, max-age=0, must-revalidate',
      },
    })
  } catch {
    return NextResponse.json({ error: 'File not found' }, { status: 404 })
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ name: string }> }
) {
  const auth = await getAuthedProfile()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const { name } = await params
  const safeName = safeRecordingName(name)
  if (!safeName) {
    return NextResponse.json({ error: 'Invalid file type' }, { status: 400 })
  }

  const allowed = await canAccessRecording(safeName, auth.user.id, auth.profile.is_admin)
  const admin = createAdminClient()
  const { data: published } = await admin
    .from('published_mixes')
    .select('id, dj_id')
    .eq('filename', safeName)
    .maybeSingle()

  if (published && published.dj_id !== auth.user.id && !auth.profile.is_admin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  if (!allowed && !auth.profile.is_admin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const filePath = path.join(recordingsDir(), safeName)

  try {
    await fs.unlink(filePath)
    await admin.from('recordings').delete().eq('filename', safeName)
    await admin.from('published_mixes').delete().eq('filename', safeName)
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'File not found' }, { status: 404 })
  }
}
