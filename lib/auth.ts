import { createClient } from '@/lib/supabase/server'
import type { Profile } from '@/types/supabase'
import type { User } from '@supabase/supabase-js'

export type Authed = {
  supabase: Awaited<ReturnType<typeof createClient>>
  user: User
  profile: Profile
}

export async function getAuthedProfile(): Promise<
  | { ok: true; supabase: Authed['supabase']; user: User; profile: Profile }
  | { ok: false; status: number; error: string }
> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, status: 401, error: 'Unauthorized' }

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()

  if (!profile) return { ok: false, status: 404, error: 'Profile not found' }
  if (profile.is_banned) return { ok: false, status: 403, error: 'You are banned' }
  return { ok: true, supabase, user, profile }
}

export async function requireAdmin() {
  const auth = await getAuthedProfile()
  if (!auth.ok) return auth
  if (!auth.profile.is_admin) return { ok: false as const, status: 403, error: 'Forbidden' }
  return auth
}
