# Streaming Guide

Streamz uses Icecast 2. DJs create a station in the dashboard, copy the mount and station password, then connect OBS, BUTT, Mixxx, or IceS.

## Icecast

| Setting | Value |
|---------|-------|
| Port | `8000` |
| Auth | URL webhook `/api/icecast/auth?secret=...` |
| Passwords | Injected at container start from env |
| Recording | Sync daemon `curl` into `./recordings` when the DJ enables recording |

`icecast.xml` in git is a template. It does not contain real passwords.

## How to stream

1. Log in and open `/dashboard`.
2. Create a station. It starts offline.
3. Copy server, mount, username `source`, and the station password.
4. Start the encoder.
5. The sync daemon marks the station live within about 10 seconds.
6. **Disconnect encoder** kicks the current Icecast source. **Broadcast off** stores a persistent permission that `/api/icecast/auth` rejects until the DJ turns broadcast back on.

## Listening

Listeners use `/live/<mount>` on the site host when a reverse proxy or Next rewrite is in place, or `NEXT_PUBLIC_ICECAST_URL/<mount>`.

## Troubleshooting

| Problem | Solution |
|---------|----------|
| Source refused | Check station password, webhook secret, and Icecast logs |
| Station stays offline | Confirm the encoder is connected; wait for the sync poll |
| No recordings | Confirm `record_stream`, the shared volume, and `RECORDINGS_DIR` |
| AutoDJ fails after deploy | Keep the legacy source-password flag on until encoders are updated |
