'use client'

import { useState } from 'react'
import type { Profile } from '@/types/supabase'
import type { AdminActionResult } from './actions'

interface AdminClientProps {
  initialStats: {
    totalUsers: number
    activeStreams: number
    totalListeners: number
  }
  initialUsers: Profile[]
  toggleAdminAction: (formData: FormData) => Promise<AdminActionResult>
  toggleBanAction: (formData: FormData) => Promise<AdminActionResult>
}

export default function AdminClient({ initialStats, initialUsers, toggleAdminAction, toggleBanAction }: AdminClientProps) {
  const [users, setUsers] = useState(initialUsers)
  const [error, setError] = useState<string | null>(null)
  const onlineNow = users.filter((u) => Boolean(u.last_seen)).length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginTop: 24 }}>
      {error && <p style={{ color: 'var(--live)' }}>{error}</p>}

      <div className="stat-grid">
        {[
          { label: 'Total Registered', value: initialStats.totalUsers },
          { label: 'Active Streams', value: initialStats.activeStreams },
          { label: 'Total Listeners', value: initialStats.totalListeners },
          { label: 'Seen recently', value: onlineNow }
        ].map(stat => (
          <div key={stat.label} className="stat-card">
            <strong>{stat.value}</strong>
            <span>{stat.label}</span>
          </div>
        ))}
      </div>

      <div className="dash-section">
        <div className="dash-section-title">User Management</div>
        <div style={{ overflowX: 'auto' }}>
          <table className="admin-table">
            <thead>
              <tr>
                <th>USER</th>
                <th>LAST SEEN</th>
                <th>STATUS</th>
                <th style={{ textAlign: 'right' }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {users.map(user => (
                <tr key={user.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{user.username || 'Anonymous'}</div>
                    <div className="mono" style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>{user.id}</div>
                  </td>
                  <td style={{ fontSize: '0.85rem' }}>
                    {user.last_seen ? new Date(user.last_seen).toLocaleString() : 'Never'}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {user.is_admin && <span className="badge badge-admin">ADMIN</span>}
                      {user.is_banned && <span className="badge badge-banned">BANNED</span>}
                    </div>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '8px' }}>
                      <form action={async (formData) => {
                        setError(null)
                        const result = await toggleAdminAction(formData)
                        if (result.error) {
                          setError(result.error)
                          return
                        }
                        setUsers(prev => prev.map(u => u.id === user.id ? { ...u, is_admin: !user.is_admin } : u))
                      }}>
                        <input type="hidden" name="user_id" value={user.id} />
                        <input type="hidden" name="current_status" value={user.is_admin.toString()} />
                        <button
                          type="submit"
                          className="btn-go-live btn-go-live-off"
                          style={{ padding: '6px 12px', fontSize: '0.75rem' }}
                        >
                          {user.is_admin ? 'Demote' : 'Make Admin'}
                        </button>
                      </form>
                      <form action={async (formData) => {
                        setError(null)
                        const result = await toggleBanAction(formData)
                        if (result.error) {
                          setError(result.error)
                          return
                        }
                        setUsers(prev => prev.map(u => u.id === user.id ? { ...u, is_banned: !user.is_banned } : u))
                      }}>
                        <input type="hidden" name="user_id" value={user.id} />
                        <input type="hidden" name="current_status" value={user.is_banned.toString()} />
                        <button
                          type="submit"
                          className={user.is_banned ? 'btn-go-live btn-go-live-off' : 'danger-btn'}
                        >
                          {user.is_banned ? 'Unban' : 'Ban'}
                        </button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
