'use server'

import { revalidatePath } from 'next/cache'
import { getAuthedProfile } from '@/lib/auth'
import { isAllowedGenre, slugify, slugifyUsername } from '@/lib/slug'
import {
  disconnectMount,
  issueStationPassword,
  removeStationPassword,
  stationPassword,
} from '@/lib/station-secrets'

export type ActionResult = { error?: string; password?: string }

async function requireDj() {
  const auth = await getAuthedProfile()
  if (!auth.ok) return { error: auth.error } as const
  return auth
}

export async function toggleStream(formData: FormData): Promise<ActionResult> {
  const auth = await requireDj()
  if ('error' in auth) return { error: auth.error }

  const streamId = String(formData.get('stream_id') || '')
  const isLive = formData.get('is_live') === 'true'
  const { data: existing } = await auth.supabase
    .from('live_streams')
    .select('mount')
    .eq('id', streamId)
    .eq('dj_id', auth.user.id)
    .maybeSingle()

  if (!existing) return { error: 'Stream not found' }

  const { error } = await auth.supabase
    .from('live_streams')
    .update(isLive ? { is_live: false, listeners_count: 0 } : { is_live: true })
    .eq('id', streamId)
    .eq('dj_id', auth.user.id)

  if (error) return { error: 'Could not update stream' }

  if (isLive && existing.mount) {
    await disconnectMount(existing.mount)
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
    removeStationPassword(existing.mount)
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
  const { error } = await auth.supabase
    .from('live_streams')
    .update({ record_stream: !recordStream })
    .eq('id', streamId)
    .eq('dj_id', auth.user.id)

  if (error) return { error: 'Could not update recording setting' }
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
  const mount = `/live/${username}-${slug}-${Date.now().toString().slice(-6)}`
  issueStationPassword(mount)

  const { error } = await auth.supabase.from('live_streams').insert({
    dj_id: auth.user.id,
    name,
    mount,
    genre,
    is_live: false,
  })

  if (error) {
    removeStationPassword(mount)
    return { error: 'Could not create stream' }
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

  const current = stationPassword(existing.mount)
  if (current) return { password: current }

  const password = issueStationPassword(existing.mount)
  revalidatePath('/dashboard')
  return { password }
}
