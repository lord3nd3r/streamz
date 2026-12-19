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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
      {error && <p style={{ color: '#f0a8a0' }}>{error}</p>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px' }}>
        {[
          { label: 'Total Registered', value: initialStats.totalUsers },
          { label: 'Active Streams', value: initialStats.activeStreams },
          { label: 'Total Listeners', value: initialStats.totalListeners },
          { label: 'Seen recently', value: onlineNow }
        ].map(stat => (
          <div key={stat.label} style={{
            background: 'var(--surface)',
            padding: '24px',
            borderRadius: '16px',
            border: '1px solid var(--border-color)',
            textAlign: 'center'
          }}>
            <div style={{ fontSize: '1.5rem', fontWeight: 560, color: 'var(--foreground)' }}>{stat.value}</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{stat.label}</div>
          </div>
        ))}
      </div>

      <div className="dash-section">
        <div className="dash-section-title">User Management</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', color: 'var(--foreground)' }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '16px', fontSize: '0.8rem', color: 'var(--muted)' }}>USER</th>
                <th style={{ padding: '16px', fontSize: '0.8rem', color: 'var(--muted)' }}>LAST SEEN</th>
                <th style={{ padding: '16px', fontSize: '0.8rem', color: 'var(--muted)' }}>STATUS</th>
                <th style={{ padding: '16px', fontSize: '0.8rem', color: 'var(--muted)', textAlign: 'right' }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {users.map(user => (
                <tr key={user.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <td style={{ padding: '16px' }}>
                    <div style={{ fontWeight: 700 }}>{user.username || 'Anonymous'}</div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--muted)' }}>{user.id}</div>
                  </td>
                  <td style={{ padding: '16px', fontSize: '0.85rem' }}>
                    {user.last_seen ? new Date(user.last_seen).toLocaleString() : 'Never'}
                  </td>
                  <td style={{ padding: '16px' }}>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {user.is_admin && <span style={{ background: 'var(--accent)', color: '#fff', fontSize: '0.6rem', padding: '2px 6px', borderRadius: '4px', fontWeight: 800 }}>ADMIN</span>}
                      {user.is_banned && <span style={{ background: '#ef4444', color: '#fff', fontSize: '0.6rem', padding: '2px 6px', borderRadius: '4px', fontWeight: 800 }}>BANNED</span>}
                    </div>
                  </td>
                  <td style={{ padding: '16px', textAlign: 'right' }}>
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
                          style={{
                            background: user.is_admin ? 'rgba(255,255,255,0.1)' : 'var(--accent)',
                            border: 'none', color: '#fff', padding: '6px 12px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer'
                          }}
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
                          style={{
                            background: user.is_banned ? '#10b981' : '#ef4444',
                            border: 'none', color: '#fff', padding: '6px 12px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer'
                          }}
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
