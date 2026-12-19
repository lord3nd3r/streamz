export type ByteRange = { start: number; end: number }

export function parseByteRange(
  header: string | null,
  size: number,
): ByteRange | 'unsatisfiable' | null {
  if (!header) return null
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim())
  if (!match) return 'unsatisfiable'

  const startRaw = match[1]
  const endRaw = match[2]
  if (!startRaw && !endRaw) return 'unsatisfiable'

  if (!startRaw) {
    const suffix = Number(endRaw)
    if (!Number.isFinite(suffix) || suffix <= 0) return 'unsatisfiable'
    if (size === 0) return 'unsatisfiable'
    const start = Math.max(size - suffix, 0)
    return { start, end: size - 1 }
  }

  const start = Number(startRaw)
  const end = endRaw ? Number(endRaw) : size - 1
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) {
    return 'unsatisfiable'
  }
  if (start >= size) return 'unsatisfiable'
  return { start, end: Math.min(end, size - 1) }
}
