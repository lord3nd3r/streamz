import { NextResponse } from 'next/server'
import { getAuthedProfile } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'

type ModerateAction = 'ban' | 'mod' | 'demod' | 'purge'

export async function POST(request: Request) {
  const auth = await getAuthedProfile()
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const body = await request.json() as {
    stream_id?: string
    action?: ModerateAction
    target_username?: string
    target_user_id?: string
  }

  const streamId = body.stream_id
  const action = body.action
  const targetUsername = body.target_username?.trim()
  const targetUserId = body.target_user_id?.trim()

  if (!streamId || !action || (!targetUsername && !targetUserId)) {
    return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
  }

  const { data: stream } = await auth.supabase
    .from('live_streams')
    .select('id, dj_id')
    .eq('id', streamId)
    .maybeSingle()

  if (!stream) {
    return NextResponse.json({ error: 'Stream not found' }, { status: 404 })
  }

  const { data: modRow } = await auth.supabase
    .from('chat_mods')
    .select('id')
    .eq('stream_id', streamId)
    .eq('mod_user_id', auth.user.id)
    .maybeSingle()

  const isOwner = stream.dj_id === auth.user.id
  const isMod = Boolean(modRow) || auth.profile.is_admin
  if (!isOwner && !isMod) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const admin = createAdminClient()
  let target: { id: string; username: string | null } | null = null
  if (targetUserId) {
    const { data } = await admin
      .from('profiles')
      .select('id, username')
      .eq('id', targetUserId)
      .maybeSingle()
    target = data
  } else if (targetUsername) {
    const { data } = await admin
      .from('profiles')
      .select('id, username')
      .eq('username', targetUsername)
      .maybeSingle()
    target = data
  }

  if (!target) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  if (target.id === auth.user.id) {
    return NextResponse.json({ error: 'Cannot moderate yourself' }, { status: 400 })
  }

  if (action === 'purge') {
    const { error } = await admin
      .from('chat_messages')
      .delete()
      .eq('stream_id', streamId)
      .eq('user_id', target.id)
    if (error) return NextResponse.json({ error: 'Could not purge messages' }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  if (!isOwner && !auth.profile.is_admin) {
    return NextResponse.json({ error: 'Only the DJ can ban or assign mods' }, { status: 403 })
  }

  if (action === 'ban') {
    const { error } = await admin.from('chat_bans').insert({
      stream_id: streamId,
      banned_user_id: target.id,
      banned_username: target.username,
    })
    if (error) return NextResponse.json({ error: 'Could not ban user' }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  if (action === 'mod') {
    const { error } = await admin.from('chat_mods').insert({
      stream_id: streamId,
      mod_user_id: target.id,
      mod_username: target.username,
    })
    if (error) return NextResponse.json({ error: 'Could not add moderator' }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  if (action === 'demod') {
    const { error } = await admin
      .from('chat_mods')
      .delete()
      .eq('stream_id', streamId)
      .eq('mod_user_id', target.id)
    if (error) return NextResponse.json({ error: 'Could not remove moderator' }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
}
