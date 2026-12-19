import { NextResponse } from 'next/server'
import { getAuthedProfile } from '@/lib/auth'
import { rateLimit } from '@/lib/rate-limit'

type MessageType = 'PRIVMSG' | 'ACTION' | 'NOTICE'

interface ChatPayload {
  stream_id: string
  message: string
}

interface ChatResponse {
  ok: boolean
  type?: MessageType
  username?: string
  error?: string
}

export async function POST(request: Request): Promise<NextResponse<ChatResponse>> {
  try {
    const auth = await getAuthedProfile()
    if (!auth.ok) {
      return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status })
    }

    if (!rateLimit(`chat:${auth.user.id}`, 8, 10_000)) {
      return NextResponse.json({ ok: false, error: 'Slow down' }, { status: 429 })
    }

    const body = await request.json() as ChatPayload
    const { stream_id, message } = body

    if (!stream_id || !message || typeof message !== 'string') {
      return NextResponse.json({ ok: false, error: 'Missing stream_id or message' }, { status: 400 })
    }

    const trimmed = message.trim()
    if (!trimmed) {
      return NextResponse.json({ ok: false, error: 'Message cannot be empty' }, { status: 400 })
    }

    const { data: stream } = await auth.supabase
      .from('live_streams')
      .select('id')
      .eq('id', stream_id)
      .maybeSingle()

    if (!stream) {
      return NextResponse.json({ ok: false, error: 'Stream not found' }, { status: 404 })
    }

    const username = auth.profile.username || auth.user.email?.split('@')[0] || 'User'

    const { data: chatBan } = await auth.supabase
      .from('chat_bans')
      .select('id')
      .eq('stream_id', stream_id)
      .eq('banned_user_id', auth.user.id)
      .maybeSingle()

    if (chatBan) {
      return NextResponse.json({ ok: false, error: 'You are banned from this chat' }, { status: 403 })
    }

    let msgType: MessageType = 'PRIVMSG'
    let finalMessage = trimmed.slice(0, 500)

    if (trimmed.startsWith('/')) {
      const spaceIdx = trimmed.indexOf(' ')
      const cmd = spaceIdx > 0 ? trimmed.slice(1, spaceIdx).toLowerCase() : trimmed.slice(1).toLowerCase()
      const args = spaceIdx > 0 ? trimmed.slice(spaceIdx + 1).trim() : ''

      switch (cmd) {
        case 'me': {
          if (!args) {
            return NextResponse.json({ ok: false, error: '/me requires an action text' }, { status: 400 })
          }
          msgType = 'ACTION'
          finalMessage = args.slice(0, 500)
          break
        }
        case 'shrug': {
          finalMessage = `${args ? args + ' ' : ''}¯\\_(ツ)_/¯`
          break
        }
        case 'tableflip': {
          finalMessage = `${args ? args + ' ' : ''}(╯°□°)╯︵ ┻━┻`
          break
        }
        case 'unflip': {
          finalMessage = `${args ? args + ' ' : ''}┬─┬ノ( º _ ºノ)`
          break
        }
        case 'np':
        case 'nowplaying': {
          msgType = 'ACTION'
          finalMessage = 'is vibing to the stream'
          break
        }
        default: {
          finalMessage = trimmed.slice(0, 500)
          break
        }
      }
    }

    const storedMessage = msgType === 'ACTION' ? `\x01ACTION ${finalMessage}\x01` : finalMessage

    const { error } = await auth.supabase.from('chat_messages').insert({
      stream_id,
      user_id: auth.user.id,
      username,
      message: storedMessage,
    })

    if (error) {
      return NextResponse.json({ ok: false, error: 'Could not send message' }, { status: 500 })
    }

    return NextResponse.json({ ok: true, type: msgType, username })
  } catch {
    return NextResponse.json({ ok: false, error: 'Server error' }, { status: 500 })
  }
}
