import { createAdminClient } from '@/lib/supabase/admin'

export type RecordingRow = {
  id: string
  dj_id: string
  filename: string
  status?: string | null
}

export async function findRecordingByFilename(filename: string): Promise<RecordingRow | null> {
  const admin = createAdminClient()
  const full = await admin
    .from('recordings')
    .select('id, dj_id, filename, status')
    .eq('filename', filename)
    .maybeSingle()

  if (!full.error) return full.data
  if (!/status/i.test(full.error.message)) return null

  const fallback = await admin
    .from('recordings')
    .select('id, dj_id, filename')
    .eq('filename', filename)
    .maybeSingle()
  return fallback.data
}

export async function findRecordingById(id: string): Promise<RecordingRow | null> {
  const admin = createAdminClient()
  const full = await admin
    .from('recordings')
    .select('id, dj_id, filename, status')
    .eq('id', id)
    .maybeSingle()
  if (!full.error) return full.data
  if (!/status/i.test(full.error.message)) return null
  const fallback = await admin
    .from('recordings')
    .select('id, dj_id, filename')
    .eq('id', id)
    .maybeSingle()
  return fallback.data
}

export async function publishedMixForRecording(recording: RecordingRow | null, filename: string) {
  const admin = createAdminClient()
  if (recording?.id) {
    const byId = await admin
      .from('published_mixes')
      .select('id, dj_id, recording_id, filename')
      .eq('recording_id', recording.id)
      .maybeSingle()
    if (!byId.error && byId.data) return byId.data
    if (byId.error && !/recording_id/i.test(byId.error.message) && byId.error.code !== 'PGRST116') {
      // Fall through to filename match for pre-migration databases.
    }
  }

  const byName = await admin
    .from('published_mixes')
    .select('id, dj_id, filename')
    .eq('filename', filename)
    .maybeSingle()
  return byName.data
}

export async function canReadRecording(filename: string, userId: string | null, isAdmin: boolean) {
  const recording = await findRecordingByFilename(filename)
  const published = await publishedMixForRecording(recording, filename)
  if (published) {
    if (!recording) return true
    if (recording.status && recording.status !== 'complete') return Boolean(userId && (isAdmin || recording.dj_id === userId))
    return true
  }
  if (!userId) return false
  if (isAdmin) return true
  return recording?.dj_id === userId
}

export async function canManageRecording(filename: string, userId: string, isAdmin: boolean) {
  if (isAdmin) return true
  const recording = await findRecordingByFilename(filename)
  return recording?.dj_id === userId
}
