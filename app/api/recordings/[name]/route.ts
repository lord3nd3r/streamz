import { NextResponse } from 'next/server'
import fs from 'fs/promises'
import { createReadStream } from 'fs'
import path from 'path'
import { Readable } from 'stream'
import { createClient } from '@/lib/supabase/server'
import { getAuthedProfile } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { recordingsDir, safeRecordingName } from '@/lib/recordings'
import { parseByteRange } from '@/lib/http-range'
import { canManageRecording, canReadRecording, findRecordingByFilename, publishedMixForRecording } from '@/lib/recording-access'

export const runtime = 'nodejs'

function audioHeaders(safeName: string, size: number, extra?: Record<string, string>) {
  return {
    'Content-Type': 'audio/mpeg',
    'Accept-Ranges': 'bytes',
    'Content-Disposition': `inline; filename="${safeName}"`,
    'Cache-Control': 'private, max-age=0, must-revalidate',
    'Content-Length': String(size),
    ...extra,
  }
}

export async function GET(
  request: Request,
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

  const allowed = await canReadRecording(safeName, user?.id ?? null, isAdmin)
  if (!allowed) {
    return NextResponse.json({ error: 'Forbidden' }, { status: user ? 403 : 401 })
  }

  const filePath = path.join(recordingsDir(), safeName)
  try {
    const stats = await fs.stat(filePath)
    const range = parseByteRange(request.headers.get('range'), stats.size)

    if (range === 'unsatisfiable') {
      return new NextResponse(null, {
        status: 416,
        headers: {
          'Content-Range': `bytes */${stats.size}`,
          'Accept-Ranges': 'bytes',
        },
      })
    }

    if (range) {
      const chunkSize = range.end - range.start + 1
      const stream = createReadStream(filePath, { start: range.start, end: range.end })
      return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
        status: 206,
        headers: audioHeaders(safeName, chunkSize, {
          'Content-Range': `bytes ${range.start}-${range.end}/${stats.size}`,
        }),
      })
    }

    const stream = createReadStream(filePath)
    return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
      headers: audioHeaders(safeName, stats.size),
    })
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : ''
    if (code === 'ENOENT') {
      return NextResponse.json({ error: 'File not found' }, { status: 404 })
    }
    return NextResponse.json({ error: 'Recording storage is unavailable' }, { status: 503 })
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

  const allowed = await canManageRecording(safeName, auth.user.id, auth.profile.is_admin)
  if (!allowed) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const recording = await findRecordingByFilename(safeName)
  const published = await publishedMixForRecording(recording, safeName)
  if (published) {
    return NextResponse.json({ error: 'Unpublish this mix before deleting the recording' }, { status: 409 })
  }

  const filePath = path.join(recordingsDir(), safeName)
  const admin = createAdminClient()

  try {
    await fs.unlink(filePath)
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : ''
    if (code !== 'ENOENT') {
      return NextResponse.json({ error: 'Recording storage is unavailable' }, { status: 503 })
    }
  }

  if (recording?.id) {
    await admin.from('recordings').delete().eq('id', recording.id)
  } else {
    await admin.from('recordings').delete().eq('filename', safeName)
  }

  return NextResponse.json({ success: true })
}
