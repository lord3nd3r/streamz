'use server'

import crypto from 'crypto'
import { revalidatePath } from 'next/cache'
import { getAuthedProfile } from '@/lib/auth'
import { isAllowedGenre, slugify, slugifyUsername } from '@/lib/slug'
import {
  disconnectMount,
  issueStationPassword,
  removeStationPassword,
  stationPassword,
} from '@/lib/station-secrets'

export type ActionResult = { error?: string; password?: string; warning?: string }

async function requireDj() {
  const auth = await getAuthedProfile()
  if (!auth.ok) return { error: auth.error } as const
  return auth
}

function missingColumn(message: string | undefined, column: string) {
  return Boolean(message && message.includes(column))
}

export async function disconnectEncoder(formData: FormData): Promise<ActionResult> {
  const auth = await requireDj()
  if ('error' in auth) return { error: auth.error }

  const streamId = String(formData.get('stream_id') || '')
  const { data: existing } = await auth.supabase
    .from('live_streams')
    .select('mount')
    .eq('id', streamId)
    .eq('dj_id', auth.user.id)
    .maybeSingle()

  if (!existing?.mount) return { error: 'Stream not found' }

  const result = await disconnectMount(existing.mount)
  revalidatePath('/')
  revalidatePath('/dashboard')
  if (!result.ok) return { error: result.error }
  return {}
}

export async function setBroadcastEnabled(formData: FormData): Promise<ActionResult> {
  const auth = await requireDj()
  if ('error' in auth) return { error: auth.error }

  const streamId = String(formData.get('stream_id') || '')
  const enabled = formData.get('broadcast_enabled') === 'true'
  const { data: existing } = await auth.supabase
    .from('live_streams')
    .select('mount, broadcast_enabled')
    .eq('id', streamId)
    .eq('dj_id', auth.user.id)
    .maybeSingle()

  if (!existing) {
    const fallback = await auth.supabase
      .from('live_streams')
      .select('mount')
      .eq('id', streamId)
      .eq('dj_id', auth.user.id)
      .maybeSingle()
    if (!fallback.data) return { error: 'Stream not found' }
    if (!enabled && fallback.data.mount) {
      const result = await disconnectMount(fallback.data.mount)
      if (!result.ok) return { error: result.error }
    }
    return { warning: 'Broadcast permission needs the latest database migration' }
  }

  const { error } = await auth.supabase
    .from('live_streams')
    .update({ broadcast_enabled: enabled })
    .eq('id', streamId)
    .eq('dj_id', auth.user.id)

  if (error) {
    if (missingColumn(error.message, 'broadcast_enabled')) {
      return { error: 'Broadcast permission needs the latest database migration' }
    }
    return { error: 'Could not update broadcast permission' }
  }

  if (!enabled && existing.mount) {
    const result = await disconnectMount(existing.mount)
    revalidatePath('/')
    revalidatePath('/dashboard')
    if (!result.ok) {
      return { warning: `Broadcast disabled, but encoder disconnect failed: ${result.error}` }
    }
    return {}
  }

  revalidatePath('/')
  revalidatePath('/dashboard')
  return {}
}

export async function deleteStream(formData: FormData): Promise<ActionResult> {
  const auth = await requireDj()
  if ('error' in auth) return { error: auth.error }

  const streamId = String(formData.get('stream_id') || '')
  const { data: existing } = await auth.supabase
    .from('live_streams')
    .select('mount')
    .eq('id', streamId)
    .eq('dj_id', auth.user.id)
    .maybeSingle()

  const { error } = await auth.supabase
    .from('live_streams')
    .delete()
    .eq('id', streamId)
    .eq('dj_id', auth.user.id)

  if (error) return { error: 'Could not delete stream' }

  if (existing?.mount) {
    try {
      removeStationPassword(existing.mount)
    } catch {
      return { error: 'Station deleted, but the password store could not be updated' }
    }
    await disconnectMount(existing.mount)
  }

  revalidatePath('/')
  revalidatePath('/dashboard')
  return {}
}

function isOwnedCoverUrl(url: string, userId: string): boolean {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false
    return parsed.pathname.includes(`/storage/v1/object/public/covers/${userId}/`)
  } catch {
    return false
  }
}

export async function updateStreamCover(formData: FormData): Promise<ActionResult> {
  const auth = await requireDj()
  if ('error' in auth) return { error: auth.error }

  const streamId = String(formData.get('stream_id') || '')
  const coverUrl = String(formData.get('cover_url') || '').trim()
  if (!coverUrl) return { error: 'Cover URL is required' }
  if (!isOwnedCoverUrl(coverUrl, auth.user.id)) return { error: 'Cover must be uploaded to your covers folder' }

  const { data: existing } = await auth.supabase
    .from('live_streams')
    .select('id')
    .eq('id', streamId)
    .eq('dj_id', auth.user.id)
    .maybeSingle()

  if (!existing) return { error: 'Stream not found' }

  const { error } = await auth.supabase
    .from('live_streams')
    .update({ cover_url: coverUrl })
    .eq('id', streamId)
    .eq('dj_id', auth.user.id)

  if (error) return { error: 'Could not update channel cover' }
  revalidatePath('/')
  revalidatePath('/dashboard')
  revalidatePath(`/stream/${streamId}`)
  return {}
}

export async function updateGenre(formData: FormData): Promise<ActionResult> {
  const auth = await requireDj()
  if ('error' in auth) return { error: auth.error }

  const streamId = String(formData.get('stream_id') || '')
  const genre = String(formData.get('genre') || '')
  if (!isAllowedGenre(genre)) return { error: 'Invalid genre' }

  const { error } = await auth.supabase
    .from('live_streams')
    .update({ genre })
    .eq('id', streamId)
    .eq('dj_id', auth.user.id)

  if (error) return { error: 'Could not update genre' }
  revalidatePath('/')
  revalidatePath('/dashboard')
  return {}
}

export async function toggleRecording(formData: FormData): Promise<ActionResult> {
  const auth = await requireDj()
  if ('error' in auth) return { error: auth.error }

  const streamId = String(formData.get('stream_id') || '')
  const recordStream = formData.get('record_stream') === 'true'
  const nextValue = !recordStream
  const { error } = await auth.supabase
    .from('live_streams')
    .update({ record_stream: nextValue })
    .eq('id', streamId)
    .eq('dj_id', auth.user.id)

  if (error) return { error: 'Could not update recording setting' }

  if (!nextValue) {
    await auth.supabase
      .from('live_streams')
      .update({ recording_status: 'stopping' })
      .eq('id', streamId)
      .eq('dj_id', auth.user.id)
  }

  revalidatePath('/dashboard')
  return {}
}

export async function createStream(formData: FormData): Promise<ActionResult> {
  const auth = await requireDj()
  if ('error' in auth) return { error: auth.error }

  const name = String(formData.get('name') || '').trim()
  const genre = String(formData.get('genre') || 'Other')
  if (!name) return { error: 'Stream name is required' }
  if (!isAllowedGenre(genre)) return { error: 'Invalid genre' }

  const username = slugifyUsername(auth.profile.username)
  const slug = slugify(name) || 'set'
  const mount = `/live/${username}-${slug}-${crypto.randomBytes(8).toString('hex')}`

  const insertPayload = {
    dj_id: auth.user.id,
    name,
    mount,
    genre,
    is_live: false,
    broadcast_enabled: true,
  }

  let inserted = await auth.supabase.from('live_streams').insert(insertPayload).select('id, mount').maybeSingle()
  if (inserted.error && missingColumn(inserted.error.message, 'broadcast_enabled')) {
    inserted = await auth.supabase.from('live_streams').insert({
      dj_id: auth.user.id,
      name,
      mount,
      genre,
      is_live: false,
    }).select('id, mount').maybeSingle()
  }

  if (inserted.error || !inserted.data) {
    return { error: 'Could not create stream' }
  }

  try {
    issueStationPassword(inserted.data.mount)
  } catch {
    await auth.supabase.from('live_streams').delete().eq('id', inserted.data.id).eq('dj_id', auth.user.id)
    return { error: 'Could not store the station password' }
  }

  revalidatePath('/')
  revalidatePath('/dashboard')
  return {}
}

export async function ensureStreamPassword(formData: FormData): Promise<ActionResult> {
  const auth = await requireDj()
  if ('error' in auth) return { error: auth.error }

  const streamId = String(formData.get('stream_id') || '')
  const { data: existing } = await auth.supabase
    .from('live_streams')
    .select('mount')
    .eq('id', streamId)
    .eq('dj_id', auth.user.id)
    .maybeSingle()

  if (!existing?.mount) return { error: 'Stream not found' }

  try {
    const current = stationPassword(existing.mount)
    if (current) return { password: current }
    const password = issueStationPassword(existing.mount)
    revalidatePath('/dashboard')
    return { password }
  } catch {
    return { error: 'Station password store is unavailable' }
  }
}
