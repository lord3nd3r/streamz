export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export function slugifyUsername(username: string | null | undefined): string {
  return slugify(username || '') || 'dj'
}

export function escapeIlike(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
}

export const STREAM_GENRES = [
  'Progressive',
  'Deep House',
  'Techno',
  'Trance',
  'Breakbeats',
  'Drum & Bass',
  'Dubstep',
  'Hardstyle',
  'Psytrance',
  'Other',
] as const

export function isAllowedGenre(genre: string): boolean {
  return (STREAM_GENRES as readonly string[]).includes(genre)
}
