import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import type { LiveStream } from '@/types/supabase'

export type StreamDjProfile = {
  username: string | null
  avatar_url: string | null
}

export type StreamWithDj = LiveStream & {
  profiles: StreamDjProfile | null
}

const STREAM_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isStreamId(value: string): boolean {
  return STREAM_ID_RE.test(value)
}

function normalizeDjProfile(
  profiles: StreamDjProfile | StreamDjProfile[] | null | undefined,
): StreamDjProfile | null {
  if (!profiles) return null
  if (Array.isArray(profiles)) return profiles[0] ?? null
  return profiles
}

export const getStreamById = cache(async (id: string): Promise<StreamWithDj | null> => {
  if (!isStreamId(id)) return null

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('live_streams')
    .select('*, profiles ( username, avatar_url )')
    .eq('id', id)
    .maybeSingle()

  if (error || !data) return null

  return {
    ...data,
    profiles: normalizeDjProfile(
      data.profiles as StreamDjProfile | StreamDjProfile[] | null,
    ),
  }
})
