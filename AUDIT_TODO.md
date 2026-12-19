# Streamz audit todo

Checklist for the read-only audit of `lord3nd3r/streamz`. Items are checked off as they are fixed and verified.

## Critical

- [x] **C1.** Recordings list/delete have no ownership checks; add authorized download
- [x] **C2.** Protect `profiles.is_admin` / `is_banned` with RLS, trigger, and committed schema
- [x] **C3.** Move chat moderation and mix publish server-side; commit chat/mix RLS
- [x] **C4.** Remove Icecast `changeme` defaults; require env/startup secrets
- [x] **C5.** Upgrade `next` and clear critical `npm audit` advisories

## High

- [x] **H1.** Cover storage policies scoped to `auth.uid()` path prefix
- [x] **H2.** Broaden ban enforcement to proxy matcher, API routes, and server actions
- [x] **H3.** Go Offline calls `disconnectMount()`
- [x] **H4.** Unify recordings volume/path across Compose, sync, and Next.js
- [x] **H5.** Play `/live` and `/recordings` through working same-origin or Icecast URLs
- [x] **H6.** Stop `changeme` fallback and stop writing station secrets during render
- [x] **H7.** Admin actions use `createAdminClient()` and return errors
- [x] **H8.** Remove unused Postgres service from `docker-compose.yml`
- [x] **H9.** Key chat bans/mods by `user_id`
- [x] **H10.** Slugify usernames in mounts; safe offline filtering in `sync-listeners.js`
- [x] **H11.** `createStream` starts with `is_live: false`
- [x] **H12.** Harden `/api/icecast/auth` with a shared secret; do not mint secrets on auth

## Medium

- [x] **M1.** Atomic lock + write/rename in `lib/station-secrets.ts`
- [x] **M2.** Chat rate limit, stream existence check, generic errors
- [x] **M3.** Icecast/app CORS or same-origin proxy so the visualizer can read audio
- [x] **M4.** Visualizer passthrough blit for the on-screen pass
- [x] **M5.** LiveChat presence key and stream-filtered DELETE subscription
- [x] **M6.** `AudioContext` teardown and reconnect retry fixes
- [x] **M7.** Docker healthchecks, non-root runner, Icecast startup config
- [x] **M8.** Commit SQL schema + RLS; update `types/supabase.ts`; type Supabase clients
- [x] **M9.** Server action errors; block self-demote / self-ban / last-admin removal
- [x] **M10.** Server-fetched stream page; fresher home/genre views
- [x] **M11.** Update README and `docs/*.md` to match the code
- [x] **M12.** Avatar upload type/size checks and `{uid}/` storage path

## Low

- [x] **L1.** ESLint clean; typed clients so schema drift is visible
- [x] **L2.** Remove unused `theme-pro.css`, `docker-entrypoint.sh`, unused imports, stale dockerignore
- [x] **L3.** Migrate `middleware.ts` to Next.js 16 `proxy.ts`
- [x] **L4.** Stop hardcoding `streamz.lol` for MP3 links; align genre lists; redirect after auth
- [x] **L5.** Genre route uses decoded params and escaped `ilike`
- [x] **L6.** Pin sync image deps; join the Compose network instead of host networking

## ESLint (pre-fix)

- [x] `no-explicit-any` in admin, chat route, dashboard, mixes, stream, avatar, home, audio
- [x] `react-hooks/purity` `Date.now()` in `app/admin/page.tsx`
- [x] `react-hooks/set-state-in-effect` in login and Topbar
- [x] Visualizer `flashName` used before declaration and hook deps
- [x] Unused `Image` import in `app/mixes/page.tsx`
- [x] `scripts/sync-listeners.js` `require()` lint / unused `_`

## npm audit

- [x] Upgrade `next` off `16.2.4`
- [x] Clear remaining high/critical advisories (`npm audit`)

## Verification

- [x] `npx tsc --noEmit`
- [x] `npm run lint`
- [x] `npm test`
- [x] `npm run build`
- [x] `npm audit` reports 0 vulnerabilities
- [x] Home `.lead` max-width remains `640px` from PR #1

## Production Rollout Notes (boston)

Complete these **before** deploying this branch to boston. Three AutoDJ streams are live; Icecast source auth and encoder passwords must keep working across the cutover.

1. **Apply the SQL migration** in `supabase/migrations/20261219_audit_hardening.sql` in the Supabase SQL editor (or `psql`) against the production project. Confirm `profiles.is_admin` / `is_banned`, chat tables, `published_mixes`, and `recordings` exist afterward. If duplicate usernames exist, dedupe them before the unique index can apply.
2. **Set new environment variables** on the Next.js, Icecast, and sync services:
   - `ICECAST_SOURCE_PASSWORD` — current global Icecast source password (do not leave this as `changeme`)
   - `ICECAST_ADMIN_PASSWORD` — current Icecast admin password
   - `ICECAST_ADMIN_USER` — default `admin`
   - `ICECAST_AUTH_SECRET` — new shared secret; Icecast’s `stream_auth` URL must include `?secret=...`
   - `ICECAST_ALLOW_LEGACY_SOURCE_PASSWORD=true` — keep this on for the first deploy so AutoDJ mounts that still use the global source password continue to authenticate
   - `RECORDINGS_DIR` — directory shared with the sync/Icecast recordings volume
   - `NEXT_PUBLIC_ICECAST_URL` — public Icecast origin if `/live` is not reverse-proxied to the app host; leave empty when nginx already maps `/live/` to Icecast
   - Existing `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
3. **Do not rotate per-station passwords** that already exist in `station-secrets.json`. Live AutoDJ mounts keep their current station password.
4. **Coordinate the three live AutoDJ streams:** restarting Icecast drops sources. Schedule a short reconnect window, confirm each encoder still has the correct mount + password, and watch `/api/icecast/auth` logs after Icecast comes back.
5. **Mount the shared recordings volume** into the Next.js container at `RECORDINGS_DIR` (Compose uses `/data/recordings`). Without that mount the dashboard archive stays empty. Ensure the Next.js `streamz` user can read/write that volume and `/config`.
6. **After streams are stable**, issue unique station passwords from the dashboard for any mount that still relies on the legacy global password, update those encoders, then set `ICECAST_ALLOW_LEGACY_SOURCE_PASSWORD=false`.
7. Rebuild images (`docker compose up -d --build`) so the Next.js upgrade, non-root runner, and Icecast startup renderer are actually running.
8. Existing cover objects stored as `{uid}-random.ext` (not `{uid}/...`) remain publicly readable, but new uploads use the owner-prefixed path. Re-upload covers if you want every object under the new policy path.
