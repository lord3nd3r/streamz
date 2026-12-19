import type { LiveStream } from '@/types/supabase'

export type PreviewStream = LiveStream & {
  profiles: { username: string | null; avatar_url: string | null } | null
}

export function isUiPreview(): boolean {
  return process.env.STREAMZ_UI_PREVIEW === '1'
}

export const PREVIEW_STREAMS: PreviewStream[] = [
  {
    id: 'preview-breakbeats',
    dj_id: 'preview-dj-end3r',
    name: 'Breakbeats',
    mount: '/live/end3r',
    is_live: true,
    listeners_count: 48,
    created_at: '2026-12-19T00:00:00.000Z',
    genre: 'Breakbeats',
    record_stream: false,
    cover_url: null,
    broadcast_enabled: true,
    recording_status: 'idle',
    profiles: { username: 'End3r', avatar_url: null },
  },
  {
    id: 'preview-night-service',
    dj_id: 'preview-dj-mira',
    name: 'Night Service',
    mount: '/live/mira',
    is_live: true,
    listeners_count: 31,
    created_at: '2026-12-19T00:00:00.000Z',
    genre: 'Techno',
    record_stream: false,
    cover_url: null,
    broadcast_enabled: true,
    recording_status: 'idle',
    profiles: { username: 'Mira', avatar_url: null },
  },
  {
    id: 'preview-deep-current',
    dj_id: 'preview-dj-sol',
    name: 'Deep Current',
    mount: '/live/sol',
    is_live: true,
    listeners_count: 19,
    created_at: '2026-12-19T00:00:00.000Z',
    genre: 'Deep House',
    record_stream: false,
    cover_url: null,
    broadcast_enabled: true,
    recording_status: 'idle',
    profiles: { username: 'Sol', avatar_url: null },
  },
]
