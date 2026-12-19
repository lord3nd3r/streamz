import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { createAdminClient } from '@/lib/supabase/admin'

type Store = Record<string, string>

const secretsPath = process.env.STATION_SECRETS_PATH || '/config/station-secrets.json'
const icecastConfig = process.env.ICECAST_CONFIG || '/config/icecast.xml'

function readTag(name: string): string {
  try {
    const xml = fs.readFileSync(/* turbopackIgnore: true */ icecastConfig, 'utf8')
    const match = xml.match(new RegExp(`<${name}>([^<]*)</${name}>`))
    return match?.[1]?.trim() || ''
  } catch {
    return ''
  }
}

function sleepMs(ms: number) {
  const lock = new Int32Array(new SharedArrayBuffer(4))
  Atomics.wait(lock, 0, 0, ms)
}

function withStore<T>(mutate: (store: Store) => T): T {
  const dir = path.dirname(secretsPath)
  fs.mkdirSync(dir, { recursive: true })
  const lock = `${secretsPath}.lock`
  let fd: number | null = null

  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      fd = fs.openSync(lock, 'wx')
      break
    } catch {
      sleepMs(20)
    }
  }

  if (fd === null) {
    throw new Error('Could not lock station secrets store')
  }

  try {
    let store: Store = {}
    try {
      store = JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ secretsPath, 'utf8')) as Store
    } catch {
      store = {}
    }
    const result = mutate(store)
    const tmp = `${secretsPath}.${process.pid}.${Date.now()}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { mode: 0o600 })
    fs.renameSync(tmp, secretsPath)
    return result
  } finally {
    try { fs.closeSync(fd) } catch { /* already closed */ }
    try { fs.unlinkSync(lock) } catch { /* lock already cleared */ }
  }
}

export function normalizeMount(mount: string): string {
  const bare = decodeURIComponent(mount.split('?')[0] || '').trim()
  if (!bare) return ''
  return bare.startsWith('/') ? bare : `/${bare}`
}

function randomPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  const bytes = crypto.randomBytes(20)
  let password = ''
  for (let i = 0; i < 20; i++) password += alphabet[bytes[i] % alphabet.length]
  return password
}

export function issueStationPassword(mount: string): string {
  const key = normalizeMount(mount)
  const password = randomPassword()
  withStore((store) => { store[key] = password })
  return password
}

function readStore(): Store {
  try {
    return JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ secretsPath, 'utf8')) as Store
  } catch {
    return {}
  }
}

export function stationPassword(mount: string): string | null {
  const key = normalizeMount(mount)
  return readStore()[key] || null
}

export function removeStationPassword(mount: string) {
  const key = normalizeMount(mount)
  withStore((store) => { delete store[key] })
}

function timingSafeEqualString(expected: string, given: string): boolean {
  const a = Buffer.from(expected)
  const b = Buffer.from(given)
  if (a.length !== b.length) {
    crypto.timingSafeEqual(a, a)
    return false
  }
  return crypto.timingSafeEqual(a, b)
}

export function passwordMatches(mount: string, given: string): boolean {
  const expected = stationPassword(mount)
  if (!expected || !given) return false
  return timingSafeEqualString(expected, given)
}

export function legacySourcePassword(): string {
  return process.env.ICECAST_SOURCE_PASSWORD || readTag('source-password')
}

export function legacyPasswordAllowed(given: string): boolean {
  if (process.env.ICECAST_ALLOW_LEGACY_SOURCE_PASSWORD !== 'true') return false
  const expected = legacySourcePassword()
  if (!expected || !given) return false
  if (expected === 'changeme') return false
  return timingSafeEqualString(expected, given)
}

export function icecastAdminCredentials(): { user: string; pass: string } | null {
  const user = process.env.ICECAST_ADMIN_USER || readTag('admin-user') || 'admin'
  const pass = process.env.ICECAST_ADMIN_PASSWORD || readTag('admin-password')
  if (!pass || pass === 'changeme') return null
  return { user, pass }
}

export { createAdminClient }

export async function disconnectMount(mount: string) {
  const key = normalizeMount(mount)
  if (!key) return
  const creds = icecastAdminCredentials()
  if (!creds) return
  const base = process.env.ICECAST_INTERNAL_URL || 'http://icecast:8000'
  const url = `${base}/admin/killsource?mount=${encodeURIComponent(key)}`
  try {
    await fetch(url, {
      headers: { Authorization: `Basic ${Buffer.from(`${creds.user}:${creds.pass}`).toString('base64')}` },
      cache: 'no-store',
    })
  } catch {
    // Icecast may already be idle. The password check still blocks the next connection.
  }
}

export function webhookSecretMatches(given: string | null): boolean {
  const expected = process.env.ICECAST_AUTH_SECRET || ''
  if (!expected) {
    return process.env.NODE_ENV !== 'production'
  }
  if (!given) return false
  return timingSafeEqualString(expected, given)
}
