# API Reference

Cookie-authenticated routes require a Supabase session. Banned accounts receive `403`.

## Recordings

### List recordings

```
GET /api/recordings
```

Returns `.mp3` files owned by the signed-in DJ (or every file for an admin). Download URLs point at `/api/recordings/:name`.

### Download or delete a recording

```
GET /api/recordings/:name
DELETE /api/recordings/:name
```

`GET` streams the file when it is a published mix, or when the caller owns it. `DELETE` requires ownership or admin. Filenames are constrained with `path.basename()` and a `.mp3` suffix.

## Chat

```
POST /api/chat
POST /api/chat/moderate
```

`POST /api/chat` validates the session, ban state, stream id, and rate limit, then inserts a message with the server-side username and `user_id`.

`POST /api/chat/moderate` accepts `{ stream_id, action, target_username }` where `action` is `ban`, `mod`, `demod`, or `purge`. Mods may purge. Only the stream DJ or an admin may ban or assign mods.

## Mixes

```
POST /api/mixes
```

Publishes a recording the caller owns. Body: `{ filename, title }`.

## Icecast authentication

```
GET|POST /api/icecast/auth
```

Icecast URL auth webhook. Requires `ICECAST_AUTH_SECRET` as `?secret=` or `x-icecast-auth-secret`. Checks that the mount exists, the DJ is not banned, and the source password matches the per-station secret. If the mount has no station secret yet, `ICECAST_ALLOW_LEGACY_SOURCE_PASSWORD=true` allows `ICECAST_SOURCE_PASSWORD`.

The handler always returns HTTP 200 with `icecast-auth-user: 1` or `0`. It does not create station secrets.

## Server actions

Dashboard actions live in `app/dashboard/actions.ts` and return `{ error?: string }`.

- `createStream` — issues a station password and inserts `is_live: false`
- `toggleStream` — flips `is_live`; going offline calls `disconnectMount()`
- `deleteStream` — deletes the row, removes the station password, disconnects Icecast
- `updateGenre` / `toggleRecording` — owner-scoped updates
- `ensureStreamPassword` — issues a password for a legacy mount that does not have one

Admin actions live in `app/admin/actions.ts`, re-check `is_admin`, write through the service-role client, and refuse self-demote, self-ban, and last-admin removal.
