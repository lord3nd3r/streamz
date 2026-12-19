import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Sidebar from '@/components/Sidebar'
import Topbar from '@/components/Topbar'
import RecordingsManager from '@/components/RecordingsManager'
import AvatarUpload from '@/components/AvatarUpload'
import StreamCoverUpload from '@/components/StreamCoverUpload'
import ActionForm from '@/components/ActionForm'
import type { LiveStream } from '@/types/supabase'
import { stationPassword } from '@/lib/station-secrets'
import { STREAM_GENRES } from '@/lib/slug'
import {
  createStream,
  deleteStream,
  ensureStreamPassword,
  toggleRecording,
  toggleStream,
  updateGenre,
} from './actions'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

export default async function Dashboard() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
  if (profile?.is_banned) redirect('/login?banned=1')

  const { data: streams } = await supabase.from('live_streams').select('*').eq('dj_id', user.id)

  const icecastHost = process.env.ICECAST_HOST || 'localhost'
  const icecastPort = process.env.ICECAST_PORT || '8000'
  const stationPasswords: Record<string, string | null> = {}
  for (const stream of streams || []) {
    stationPasswords[stream.mount] = stationPassword(stream.mount)
  }

  return (
    <>
      <Sidebar active="dashboard" />
      <div className="main-content">
        <Topbar userEmail={user.email} />

        <div className="page" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

          <header className="masthead">
            <div>
              <h1>Studio</h1>
              <p className="lead">Welcome back, {profile?.username || 'DJ'}. Manage mounts, covers, and recordings.</p>
            </div>
          </header>

          <div className="dash-section">
            <div className="dash-section-title">DJ Profile</div>
            <AvatarUpload userId={user.id} initialUrl={profile?.avatar_url || null} />
          </div>

          <div className="dash-section">
            <div className="dash-section-title">Start New Stream</div>
            <ActionForm action={createStream} style={{ display: 'flex', gap: '12px', maxWidth: '600px' }}>
              <input name="name" type="text" required placeholder="My Live Set" className="form-input" style={{ flex: 1 }} />
              <select name="genre" className="form-input" style={{ width: '150px' }}>
                {STREAM_GENRES.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
              <button type="submit" className="btn-go-live btn-go-live-off" style={{ whiteSpace: 'nowrap' }}>
                Create station
              </button>
            </ActionForm>
          </div>

          <div className="dash-section">
            <div className="dash-section-title">Your Streams</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {streams && streams.length > 0 ? streams.map((stream: LiveStream) => (
                <div key={stream.id} className="stream-row" style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, color: 'var(--foreground)', marginBottom: '2px' }}>{stream.name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                      {stream.mount} · {stream.listeners_count || 0} listeners
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <ActionForm action={updateGenre} style={{ display: 'flex', gap: '8px' }}>
                      <input type="hidden" name="stream_id" value={stream.id} />
                      <select
                        name="genre"
                        defaultValue={stream.genre || 'Other'}
                        className="form-input"
                        style={{ padding: '6px 12px', height: 'auto', fontSize: '0.8rem' }}
                      >
                        {STREAM_GENRES.map(g => <option key={g} value={g}>{g}</option>)}
                      </select>
                      <button type="submit" className="btn-go-live btn-go-live-off" style={{ padding: '6px 12px', fontSize: '0.8rem' }}>
                        Update
                      </button>
                    </ActionForm>

                    <ActionForm action={toggleRecording}>
                      <input type="hidden" name="stream_id" value={stream.id} />
                      <input type="hidden" name="record_stream" value={stream.record_stream.toString()} />
                      <button
                        type="submit"
                        className={`btn-go-live ${stream.record_stream ? 'btn-go-live-on' : 'btn-go-live-off'}`}
                        style={{ padding: '6px 12px', fontSize: '0.8rem', minWidth: '100px' }}
                      >
                        {stream.record_stream ? 'Recording On' : 'Record Off'}
                      </button>
                    </ActionForm>
                    <ActionForm action={toggleStream}>
                      <input type="hidden" name="stream_id" value={stream.id} />
                      <input type="hidden" name="is_live" value={stream.is_live.toString()} />
                      <button type="submit" className={`btn-go-live ${stream.is_live ? 'btn-go-live-on' : 'btn-go-live-off'}`}>
                        {stream.is_live ? 'Go Offline' : 'Go Live'}
                      </button>
                    </ActionForm>
                    <ActionForm action={deleteStream}>
                      <input type="hidden" name="stream_id" value={stream.id} />
                      <button
                        type="submit"
                        title="Delete Stream"
                        className="danger-btn"
                      >
                        Delete
                      </button>
                    </ActionForm>
                  </div>
                  </div>
                  <StreamCoverUpload
                    userId={user.id}
                    streamId={stream.id}
                    streamName={stream.name}
                    coverUrl={stream.cover_url || null}
                    avatarUrl={profile?.avatar_url || null}
                  />
                  <div className="creds">
                    <span>Server</span><code>{icecastHost}:{icecastPort}</code>
                    <span>Mount</span><code>{stream.mount}</code>
                    <span>Username</span><code>source</code>
                    <span>Password</span>
                    {stationPasswords[stream.mount] ? (
                      <code>{stationPasswords[stream.mount]}</code>
                    ) : (
                      <ActionForm action={ensureStreamPassword}>
                        <input type="hidden" name="stream_id" value={stream.id} />
                        <button type="submit" className="btn-go-live btn-go-live-off" style={{ padding: '4px 10px', fontSize: '0.75rem' }}>
                          Issue station password
                        </button>
                      </ActionForm>
                    )}
                  </div>
                </div>
              )) : (
                <p style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>No streams yet. Create one above.</p>
              )}
            </div>
          </div>

          <div className="dash-section">
            <div className="dash-section-title">Recordings</div>
            <RecordingsManager />
          </div>

          <div className="config-panel">
            <div style={{ fontWeight: 600, marginBottom: '12px' }}>Streaming</div>
            <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--muted)', lineHeight: 1.5 }}>
              Each station has its own source password, listed on the station above. In OBS, Mixxx, or BUTT use server {icecastHost}, port {icecastPort}, username source, and that station&apos;s mount and password. Audio is MP3 or AAC.
            </p>
          </div>

        </div>
      </div>
    </>
  )
}
