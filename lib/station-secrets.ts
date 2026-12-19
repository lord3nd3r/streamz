import crypto from 'crypto'
import fs from 'fs'
import { createAdminClient } from '@/lib/supabase/admin'
import { readStoreFromDisk, withStore } from '@/lib/secrets-store'

type Store = Record<string, string>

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
  withStore((store: Store) => { store[key] = password })
  return password
}

function readStore(): Store {
  return readStoreFromDisk() as Store
}

export function stationPassword(mount: string): string | null {
  const key = normalizeMount(mount)
  try {
    return readStore()[key] || null
  } catch (err) {
    console.error('Failed to read station secrets store', err)
    throw err
  }
}

export function removeStationPassword(mount: string) {
  const key = normalizeMount(mount)
  withStore((store: Store) => { delete store[key] })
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

export type DisconnectResult = { ok: true } | { ok: false; error: string }

export async function disconnectMount(mount: string): Promise<DisconnectResult> {
  const key = normalizeMount(mount)
  if (!key) return { ok: false, error: 'Missing mount' }
  const creds = icecastAdminCredentials()
  if (!creds) return { ok: false, error: 'Icecast admin credentials are not configured' }
  const base = process.env.ICECAST_INTERNAL_URL || 'http://icecast:8000'
  const url = `${base}/admin/killsource?mount=${encodeURIComponent(key)}`
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Basic ${Buffer.from(`${creds.user}:${creds.pass}`).toString('base64')}` },
      cache: 'no-store',
    })
    if (!response.ok) {
      return { ok: false, error: `Icecast disconnect failed (${response.status})` }
    }
    return { ok: true }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Icecast disconnect failed'
    return { ok: false, error: message }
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
