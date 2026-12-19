# Deployment Guide

## Development

```bash
cp .env.local.example .env.local
# fill in Supabase keys and Icecast secrets
npm install
# apply supabase/migrations/20261219_audit_hardening.sql
# apply supabase/migrations/20261219_stream_cover_url.sql
# apply supabase/migrations/20261219_review_fixes.sql
docker compose up -d icecast sync
npm run dev
```

## Production with Docker Compose

Create a `.env` file with:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
NEXT_PUBLIC_SITE_URL=https://streamz.example.com
ICECAST_SOURCE_PASSWORD=strong-source-password
ICECAST_ADMIN_PASSWORD=strong-admin-password
ICECAST_ADMIN_USER=admin
ICECAST_AUTH_SECRET=long-random-secret
ICECAST_ALLOW_LEGACY_SOURCE_PASSWORD=true
```

Then:

```bash
docker compose up -d --build
```

Compose no longer starts Postgres. The app uses hosted Supabase.

Icecast renders `icecast.xml` at start from env. The process exits if a required secret is missing or set to `changeme`.

## Reverse proxy

Keep nginx `proxy_buffering off` for `/live/`. Restrict Icecast `/admin/` to trusted IPs. If the browser talks to Icecast directly, set `NEXT_PUBLIC_ICECAST_URL`.

## Volumes

| Path | Purpose |
|------|---------|
| `./data` | Station secrets |
| `./recordings` | MP3 recordings shared by Icecast, sync, and Next.js |

## Health checks

Compose defines healthchecks for Next.js, Icecast, and sync.

## Production Rollout Notes (boston)

1. Apply `supabase/migrations/20261219_audit_hardening.sql`, `supabase/migrations/20261219_stream_cover_url.sql`, and `supabase/migrations/20261219_review_fixes.sql`.
2. Set `ICECAST_SOURCE_PASSWORD`, `ICECAST_ADMIN_PASSWORD`, and `ICECAST_AUTH_SECRET`. Keep `ICECAST_ALLOW_LEGACY_SOURCE_PASSWORD=true` for the first cutover.
3. Do not rotate existing `station-secrets.json` passwords.
4. Restarting Icecast drops the three live AutoDJ sources. Recreate the Icecast container after the `icecast.xml` dump-file removal so the new config is rendered. Reconnect encoders and confirm mounts still authenticate. Existing dump files on the recordings volume are left in place.
5. Mount `./recordings` into Next.js at `/data/recordings`.
6. After streams are stable, issue unique station passwords for any mount still using the global source password, then disable the legacy flag.
