export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
])

function icecastInternalUrl(): string {
  return (process.env.ICECAST_INTERNAL_URL || 'http://127.0.0.1:8000').replace(/\/$/, '')
}

async function proxyLive(request: Request, pathParts: string[]) {
  const mountPath = pathParts.map((part) => encodeURIComponent(decodeURIComponent(part))).join('/')
  const incoming = new URL(request.url)
  const target = `${icecastInternalUrl()}/live/${mountPath}${incoming.search}`

  const headers = new Headers()
  request.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase())) headers.set(key, value)
  })

  let upstream: Response
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      redirect: 'manual',
      cache: 'no-store',
    })
  } catch {
    return new Response('Icecast unavailable', { status: 502 })
  }

  const outHeaders = new Headers()
  upstream.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase())) outHeaders.set(key, value)
  })
  outHeaders.set('Cache-Control', 'no-store')

  return new Response(request.method === 'HEAD' ? null : upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  })
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params
  return proxyLive(request, path || [])
}

export async function HEAD(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params
  return proxyLive(request, path || [])
}
