# Database Schema

Streamz uses **Supabase** (hosted Postgres). Apply [`supabase/migrations/20261219_audit_hardening.sql`](../supabase/migrations/20261219_audit_hardening.sql), [`supabase/migrations/20261219_stream_cover_url.sql`](../supabase/migrations/20261219_stream_cover_url.sql), and [`supabase/migrations/20261219_review_fixes.sql`](../supabase/migrations/20261219_review_fixes.sql) before running the app. TypeScript types live in [`types/supabase.ts`](../types/supabase.ts).

## Tables

### `profiles`

| Column | Type | Description |
|--------|------|-------------|
| `id` | `uuid` | Primary key, references `auth.users.id` |
| `username` | `text` | Display name / DJ name |
| `full_name` | `text` | Full name |
| `avatar_url` | `text` | Cover art URL |
| `role` | `text` | `'dj'` or `'listener'` |
| `is_admin` | `boolean` | Site administrator |
| `is_banned` | `boolean` | Site-wide ban |
| `last_seen` | `timestamptz` | Presence heartbeat |
| `updated_at` | `timestamptz` | Last profile update |

Users can update their own `username`, `avatar_url`, and `last_seen`. A trigger copies `is_admin` and `is_banned` from the previous row unless the caller is the service role.

### `live_streams`

| Column | Type | Description |
|--------|------|-------------|
| `id` | `uuid` | Primary key |
| `dj_id` | `uuid` | Owner |
| `name` | `text` | Station name |
| `mount` | `text` | Unique Icecast mount |
| `genre` | `text` | Genre label |
| `is_live` | `boolean` | True while Icecast has a source |
| `listeners_count` | `integer` | Synced from Icecast |
| `record_stream` | `boolean` | Whether the sync daemon records the mount |
| `broadcast_enabled` | `boolean` | Persistent permission checked by Icecast auth. Default true |
| `recording_status` | `text` | `idle`, `recording`, or `stopping` |
| `cover_url` | `text` | Optional per-channel cover. UI falls back to the DJ `avatar_url` when null |
| `created_at` | `timestamptz` | Creation time |

New stations are inserted with `is_live = false`. The sync daemon sets `is_live` from Icecast.

### `chat_messages`, `chat_bans`, `chat_mods`

Chat messages store `user_id` and a server-derived `username`. Bans and mods are keyed by `banned_user_id` / `mod_user_id`. Username columns remain for display and backfill.

### `recordings` and `published_mixes`

`recordings` indexes finalized files written by the sync daemon (`id`, `filename`, `dj_id`, `mount`, `status`). `published_mixes` is the public archive and references `recordings.id` when the migration has been applied.

## Row Level Security

RLS is enabled on every public table in the migration.

- Profiles: public read; users insert/update only their own row; privilege columns are trigger-protected.
- Live streams: public read; DJs insert/update/delete only their own rows.
- Chat messages: public read; authenticated insert must use `auth.uid()` as `user_id`, match the profile username, and pass site-ban and chat-ban checks; delete allowed for the author, stream DJ, stream mod, or admin.
- Chat bans/mods: public read; only the stream DJ or an admin can write.
- Recordings: DJs and admins can read their rows.
- Published mixes: public read; DJs insert only recordings they own; DJs and admins can unpublish.

Cover uploads go to the public `covers` bucket under `{auth.uid()}/...`.

## Auto-Create Profile Trigger

`handle_new_user` inserts a profile from `raw_user_meta_data` with `is_admin = false` and `is_banned = false`.
