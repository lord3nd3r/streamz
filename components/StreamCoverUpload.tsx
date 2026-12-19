'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import CoverArt from '@/components/CoverArt'
import { updateStreamCover } from '@/app/dashboard/actions'

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
const MAX_BYTES = 2 * 1024 * 1024

export default function StreamCoverUpload({
  userId,
  streamId,
  streamName,
  coverUrl,
  avatarUrl,
}: {
  userId: string
  streamId: string
  streamName: string
  coverUrl: string | null
  avatarUrl: string | null
}) {
  const [uploading, setUploading] = useState(false)
  const [currentCover, setCurrentCover] = useState<string | null>(coverUrl)
  const [manualUrl, setManualUrl] = useState(coverUrl || '')
  const [error, setError] = useState<string | null>(null)
  const supabase = createClient()

  const saveCover = async (publicUrl: string) => {
    const formData = new FormData()
    formData.set('stream_id', streamId)
    formData.set('cover_url', publicUrl)
    const result = await updateStreamCover(formData)
    if (result.error) throw new Error(result.error)
    setCurrentCover(publicUrl)
    setManualUrl(publicUrl)
  }

  const uploadCover = async (event: React.ChangeEvent<HTMLInputElement>) => {
    try {
      setUploading(true)
      setError(null)

      if (!event.target.files || event.target.files.length === 0) {
        throw new Error('You must select an image to upload.')
      }

      const file = event.target.files[0]
      if (!ALLOWED_TYPES.has(file.type)) {
        throw new Error('Use a JPEG, PNG, WebP, or GIF image.')
      }
      if (file.size > MAX_BYTES) {
        throw new Error('Image must be 2 MB or smaller.')
      }

      const fileExt = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      const filePath = `${userId}/${crypto.randomUUID()}.${fileExt}`

      const { error: uploadError } = await supabase.storage
        .from('covers')
        .upload(filePath, file)

      if (uploadError) throw uploadError

      const { data: { publicUrl } } = supabase.storage.from('covers').getPublicUrl(filePath)
      await saveCover(publicUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
      event.target.value = ''
    }
  }

  const applyManualUrl = async () => {
    try {
      setUploading(true)
      setError(null)
      const nextUrl = manualUrl.trim()
      if (!nextUrl) throw new Error('Enter a cover image URL.')
      await saveCover(nextUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not set cover')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ position: 'relative', width: 72, height: 72, overflow: 'hidden', border: '1px solid var(--border-color)', background: 'var(--background)' }}>
          <CoverArt seed={streamName} coverUrl={currentCover} avatarUrl={avatarUrl} sizes="72px" />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minWidth: 0 }}>
          <label className="btn-go-live btn-go-live-off" style={{ cursor: uploading ? 'wait' : 'pointer', display: 'inline-block', width: 'fit-content' }}>
            {uploading ? 'Saving...' : 'Upload channel cover'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={uploadCover}
              disabled={uploading}
              style={{ display: 'none' }}
            />
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="url"
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
              className="form-input"
              placeholder="Or paste a covers URL"
              style={{ flex: 1 }}
            />
            <button type="button" className="btn-go-live btn-go-live-off" onClick={() => { void applyManualUrl() }} disabled={uploading}>
              Set
            </button>
          </div>
        </div>
      </div>
      {error && <p style={{ color: 'var(--live)', fontSize: '0.75rem', margin: 0 }}>{error}</p>}
    </div>
  )
}
