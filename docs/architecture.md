# Architecture

Streamz is a Next.js 16 App Router app, hosted Supabase, and Icecast.

```
Listener / DJ browser  →  Next.js (proxy, pages, API, server actions)
DJ encoder             →  Icecast :8000
Icecast                →  POST /api/icecast/auth
sync-listeners         →  Icecast status + Supabase live_streams / recordings
Next.js / sync         →  shared recordings volume
```

## Request flow

- Home, genres, genre, mixes, and stream pages load on the server. Home refreshes every 15 seconds.
- `proxy.ts` refreshes the session, blocks banned users, and protects `/dashboard`, `/admin`, and `/profile`.
- Dashboard and admin mutations are server actions that re-check the session and return errors.
- Chat send and moderation go through `/api/chat` and `/api/chat/moderate`.
- Live audio plays from `/live/...` (Next rewrite or reverse proxy) or `NEXT_PUBLIC_ICECAST_URL`. Mixes play from `/api/recordings/:name`.

## Auth and secrets

- Browser and server Supabase clients use the anon key and RLS.
- Service role is limited to Icecast auth, admin writes, recording index updates, moderation writes, and the sync daemon.
- Station passwords live in `STATION_SECRETS_PATH`. Dashboard render only reads them.
- Icecast source auth requires the webhook secret and a matching station password. A legacy global source password is accepted only when `ICECAST_ALLOW_LEGACY_SOURCE_PASSWORD=true` and the mount has no station secret yet.

## Recording

The sync daemon is the only recorder. It starts `curl` against an active mount when `record_stream` is true, writes a `.part` file into `RECORDINGS_DIR`, finalizes after validating MP3 bytes, and then inserts a `recordings` row. Icecast `dump-file` is disabled.

## Security model

1. Session cookies via `@supabase/ssr` and `getUser()`.
2. Ban checks in proxy, API helpers, and server actions.
3. RLS plus a profile privilege trigger.
4. Recordings authorization by owner, admin, or published mix.
5. Icecast defaults are injected at container start; `changeme` is rejected.
