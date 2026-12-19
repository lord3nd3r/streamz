import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Sidebar from '@/components/Sidebar'
import Topbar from '@/components/Topbar'
import { revalidatePath } from 'next/cache'
import { getAuthedProfile } from '@/lib/auth'
import ActionForm from '@/components/ActionForm'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

export default async function ProfilePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select().eq('id', user.id).single()
  if (profile?.is_banned) redirect('/login?banned=1')

  async function updateProfile(formData: FormData) {
    'use server'
    const auth = await getAuthedProfile()
    if (!auth.ok) return { error: auth.error }

    const username = String(formData.get('username') || '').trim()
    const email = String(formData.get('email') || '').trim()

    if (username) {
      if (!/^[a-zA-Z0-9 _-]{2,32}$/.test(username)) {
        return { error: 'DJ name must be 2-32 letters, numbers, spaces, _ or -' }
      }
      const { error } = await auth.supabase.from('profiles').update({ username }).eq('id', auth.user.id)
      if (error) return { error: 'Could not update DJ name' }
    }

    if (email && email !== auth.user.email) {
      const { error } = await auth.supabase.auth.updateUser({ email })
      if (error) return { error: 'Could not update email' }
    }

    revalidatePath('/profile')
    return {}
  }

  return (
    <>
      <Sidebar active="profile" signedIn isAdmin={Boolean(profile?.is_admin)} />
      <div className="main-content">
        <Topbar userEmail={user.email} />

        <div className="page" style={{ maxWidth: 720 }}>
          <header className="masthead">
            <div>
              <h1>Profile</h1>
              <p className="lead">Public DJ name and account email.</p>
            </div>
          </header>

          <div className="dash-section" style={{ marginTop: 24 }}>
            <ActionForm action={updateProfile} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div>
                <label className="form-label">Email Address</label>
                <input
                  name="email"
                  type="email"
                  defaultValue={user.email}
                  className="form-input"
                  placeholder="your@email.com"
                />
                <p style={{ fontSize: '0.7rem', color: 'var(--muted)', marginTop: '6px' }}>
                  Note: Changing your email will require re-verification.
                </p>
              </div>

              <div>
                <label className="form-label">DJ Name (Public)</label>
                <input
                  name="username"
                  type="text"
                  defaultValue={profile?.username || ''}
                  className="form-input"
                  placeholder="DJ Awesome"
                />
              </div>

              {profile?.role && (
                <div>
                  <label className="form-label">Account Role</label>
                  <div className="mono" style={{ color: 'var(--foreground)', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.9rem' }}>
                    {profile.role}
                  </div>
                </div>
              )}

              <button type="submit" className="form-btn form-btn-blue" style={{ marginTop: '10px' }}>
                Save Changes
              </button>
            </ActionForm>
          </div>
        </div>
      </div>
    </>
  )
}
