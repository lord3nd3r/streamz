import { NextResponse } from 'next/server'
import {
  createAdminClient,
  normalizeMount,
  passwordMatches,
  stationPassword,
  legacyPasswordAllowed,
  webhookSecretMatches,
} from '@/lib/station-secrets'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function verdict(allowed: boolean, message: string) {
  const response = new NextResponse(allowed ? 'ok' : 'no', { status: 200 })
  response.headers.set('icecast-auth-user', allowed ? '1' : '0')
  response.headers.set('icecast-auth-message', message)
  return response
}

function readSecret(request: Request, params: URLSearchParams): string | null {
  const header = request.headers.get('x-icecast-auth-secret')
  if (header) return header
  const url = new URL(request.url)
  return url.searchParams.get('secret') || params.get('secret')
}

async function handleAuth(request: Request, params: URLSearchParams) {
  if (!webhookSecretMatches(readSecret(request, params))) {
    return verdict(false, 'bad webhook secret')
  }

  const action = params.get('action') || 'stream_auth'
  if (action !== 'stream_auth') return verdict(true, 'ignored')

  const mount = normalizeMount(params.get('mount') || '')
  const pass = params.get('pass') || params.get('password') || ''
  if (!mount) return verdict(false, 'missing mount')

  try {
    const admin = createAdminClient()
    let streamQuery = await admin
      .from('live_streams')
      .select('dj_id, broadcast_enabled')
      .eq('mount', mount)
      .maybeSingle()

    if (streamQuery.error && /broadcast_enabled/i.test(streamQuery.error.message)) {
      streamQuery = await admin
        .from('live_streams')
        .select('dj_id')
        .eq('mount', mount)
        .maybeSingle() as typeof streamQuery
    }

    const stream = streamQuery.data as { dj_id: string; broadcast_enabled?: boolean } | null
    if (!stream?.dj_id) return verdict(false, 'unknown station')
    if (stream.broadcast_enabled === false) return verdict(false, 'broadcast disabled')

    const { data: profile } = await admin
      .from('profiles')
      .select('is_banned')
      .eq('id', stream.dj_id)
      .maybeSingle()

    if (profile?.is_banned) return verdict(false, 'banned')

    if (passwordMatches(mount, pass)) return verdict(true, 'ok')

    if (!stationPassword(mount) && legacyPasswordAllowed(pass)) {
      return verdict(true, 'legacy source password')
    }

    return verdict(false, 'bad password')
  } catch {
    return verdict(false, 'auth unavailable')
  }
}

export async function POST(request: Request) {
  const params = new URLSearchParams(await request.text())
  return handleAuth(request, params)
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  return handleAuth(request, params)
}
