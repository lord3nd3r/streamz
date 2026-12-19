export function fallbackCoverIndex(seed: string): number {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return (hash % 4) + 1
}

export function fallbackCoverSrc(seed: string): string {
  return `/art/cover-${fallbackCoverIndex(seed)}.svg`
}

export function coverSrc(seed: string, avatarUrl?: string | null): string {
  return avatarUrl || fallbackCoverSrc(seed)
}
