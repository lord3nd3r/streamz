export function secretsPath(): string
export function readStoreFromDisk(): Record<string, string>
export function withStore<T>(mutate: (store: Record<string, string>) => T): T
export function isEnoent(err: unknown): boolean
export const LOCK_STALE_MS: number
