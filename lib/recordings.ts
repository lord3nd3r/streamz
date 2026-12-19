import path from 'path'

export function recordingsDir(): string {
  return process.env.RECORDINGS_DIR || path.join(process.cwd(), 'recordings')
}

export function safeRecordingName(name: string): string | null {
  const decoded = decodeURIComponent(name)
  const safeName = path.basename(decoded)
  if (!safeName || safeName !== decoded || !safeName.endsWith('.mp3')) return null
  if (safeName.includes('..')) return null
  return safeName
}

export function recordingPrefixForMount(mount: string): string {
  return `${mount.replace(/\//g, '_')}_`
}

export function filenameMatchesMount(filename: string, mount: string): boolean {
  return filename.startsWith(recordingPrefixForMount(mount))
}

export function filenameMatchesAnyMount(filename: string, mounts: string[]): boolean {
  return mounts.some((mount) => filenameMatchesMount(filename, mount))
}
