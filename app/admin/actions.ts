'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { disconnectMount } from '@/lib/station-secrets'

export type AdminActionResult = { error?: string }

export async function toggleAdmin(formData: FormData): Promise<AdminActionResult> {
  const auth = await requireAdmin()
  if (!auth.ok) return { error: auth.error }

  const targetId = String(formData.get('user_id') || '')
  const currentStatus = formData.get('current_status') === 'true'
  if (!targetId) return { error: 'Missing user' }
  if (targetId === auth.user.id) return { error: 'You cannot change your own admin role' }

  const admin = createAdminClient()
  if (currentStatus) {
    const { count } = await admin
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('is_admin', true)
    if ((count || 0) <= 1) return { error: 'Cannot demote the last admin' }
  }

  const { error } = await admin.from('profiles').update({ is_admin: !currentStatus }).eq('id', targetId)
  if (error) return { error: 'Could not update admin role' }
  revalidatePath('/admin')
  return {}
}

export async function toggleBan(formData: FormData): Promise<AdminActionResult> {
  const auth = await requireAdmin()
  if (!auth.ok) return { error: auth.error }

  const targetId = String(formData.get('user_id') || '')
  const currentStatus = formData.get('current_status') === 'true'
  if (!targetId) return { error: 'Missing user' }
  if (targetId === auth.user.id) return { error: 'You cannot ban yourself' }

  const banning = !currentStatus
  const admin = createAdminClient()
  const { error } = await admin.from('profiles').update({ is_banned: banning }).eq('id', targetId)
  if (error) return { error: 'Could not update ban status' }

  if (banning) {
    const { data: mounts } = await admin.from('live_streams').select('mount').eq('dj_id', targetId)
    for (const row of mounts || []) {
      if (row.mount) await disconnectMount(row.mount)
    }
  }

  revalidatePath('/admin')
  return {}
}
