import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Sidebar from '@/components/Sidebar'
import Topbar from '@/components/Topbar'
import AdminClient from './AdminClient'
import { toggleAdmin, toggleBan } from './actions'
import type { Profile } from '@/types/supabase'
import type { Metadata } from 'next'

export const revalidate = 0

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

export default async function AdminPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('is_admin, is_banned')
    .eq('id', user.id)
    .single()

  if (profile?.is_banned) redirect('/login?banned=1')
  if (!profile?.is_admin) {
    redirect('/')
  }

  const { count: totalUsers } = await supabase.from('profiles').select('*', { count: 'exact', head: true })
  const { data: activeStreams } = await supabase.from('live_streams').select('listeners_count').eq('is_live', true)
  const { data: users } = await supabase.from('profiles').select('*').order('last_seen', { ascending: false }).limit(50)

  const stats = {
    totalUsers: totalUsers || 0,
    activeStreams: activeStreams?.length || 0,
    totalListeners: activeStreams?.reduce((acc, s) => acc + (s.listeners_count || 0), 0) || 0,
  }

  return (
    <>
      <Sidebar active="admin" signedIn isAdmin />
      <div className="main-content">
        <Topbar userEmail={user.email} />

        <div className="page">
          <header className="masthead">
            <div>
              <h1>Admin</h1>
              <p className="lead">Site stats, accounts, and moderation.</p>
            </div>
          </header>

          <AdminClient
            initialStats={stats}
            initialUsers={(users || []) as Profile[]}
            toggleAdminAction={toggleAdmin}
            toggleBanAction={toggleBan}
          />
        </div>
      </div>
    </>
  )
}
