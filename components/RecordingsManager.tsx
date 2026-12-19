'use client'

import { useState, useEffect } from 'react'

interface Recording {
  id: string | null
  name: string
  size: string
  modified: string
  url: string
  status?: string
  published?: boolean
  mixId?: string | null
}

export default function RecordingsManager() {
  const [recordings, setRecordings] = useState<Recording[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    fetch('/api/recordings')
      .then(async (res) => {
        const data = await res.json() as { recordings?: Recording[]; error?: string }
        if (!res.ok) throw new Error(data.error || 'Failed to load recordings')
        return data
      })
      .then((data) => {
        setRecordings(data.recordings || [])
        setError(null)
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false))
  }, [reloadKey])

  const deleteRecording = async (name: string) => {
    if (!confirm(`Delete ${name}? This removes the master file.`)) return
    try {
      const res = await fetch(`/api/recordings/${encodeURIComponent(name)}`, { method: 'DELETE' })
      if (res.ok) {
        setRecordings(prev => prev.filter(r => r.name !== name))
      } else {
        const data = await res.json() as { error?: string }
        alert(data.error || 'Could not delete recording')
      }
    } catch {
      alert('Network error while deleting')
    }
  }

  const publishRecording = async (recording: Recording) => {
    const title = prompt('Enter a title for this Mix:')
    if (!title) return

    const res = await fetch('/api/mixes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: recording.name, recording_id: recording.id, title }),
    })
    const data = await res.json() as { error?: string }
    if (!res.ok) alert(data.error || 'Could not publish mix')
    else {
      alert('Mix published successfully. It will now appear in the Archive.')
      setReloadKey((value) => value + 1)
    }
  }

  const unpublishRecording = async (recording: Recording) => {
    if (!confirm(`Unpublish ${recording.name}? The master recording will stay in your archive.`)) return
    const res = await fetch('/api/mixes', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mix_id: recording.mixId, recording_id: recording.id, filename: recording.name }),
    })
    const data = await res.json() as { error?: string }
    if (!res.ok) alert(data.error || 'Could not unpublish mix')
    else setReloadKey((value) => value + 1)
  }

  if (loading) return <p style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>Loading recordings...</p>
  if (error) return <p style={{ color: '#f87171', fontSize: '0.875rem' }}>{error}</p>

  return (
    <div>
      <p style={{ color: 'var(--muted)', fontSize: '0.8125rem', marginBottom: '12px' }}>
        {recordings.length} recording{recordings.length !== 1 ? 's' : ''}
      </p>
      {recordings.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>No recordings yet. Stream to create some.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '380px', overflowY: 'auto' }}>
          {recordings.map((r) => (
            <div key={r.name} className="recording-row">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, color: 'var(--foreground)', fontSize: '0.875rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</div>
                <div style={{ fontSize: '0.6875rem', color: 'var(--muted)' }}>
                  {r.size} • {r.modified} • {r.status === 'recording' ? 'Capturing' : 'Complete'}
                  {r.published ? ' • Published' : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexShrink: 0 }}>
                {r.published ? (
                  <button
                    onClick={() => unpublishRecording(r)}
                    className="btn-go-live btn-go-live-off"
                    style={{ padding: '6px 12px', fontSize: '0.75rem' }}
                  >
                    Unpublish
                  </button>
                ) : (
                  <button
                    onClick={() => publishRecording(r)}
                    className="btn-go-live btn-go-live-off"
                    style={{ padding: '6px 12px', fontSize: '0.75rem' }}
                    disabled={r.status === 'recording'}
                  >
                    Publish
                  </button>
                )}
                <a href={r.url} className="text-btn">Download</a>
                <button
                  onClick={() => deleteRecording(r.name)}
                  className="danger-btn"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
