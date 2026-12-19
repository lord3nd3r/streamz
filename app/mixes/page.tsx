import { createClient } from '@/lib/supabase/server'
import Sidebar from '@/components/Sidebar'
import Topbar from '@/components/Topbar'
import MixesClient from './MixesClient'
import type { Metadata } from 'next'

export const revalidate = 0
export const dynamic = 'force-dynamic'

const title = 'Recorded DJ Mixes · Streamz'
const description =
  'Listen to recorded DJ mixes from the Streamz station archive, including full electronic sets saved from live broadcasts.'

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: '/mixes' },
  openGraph: {
    title,
    description,
    url: '/mixes',
    siteName: 'Streamz',
    type: 'website',
    images: ['/art/1.png'],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: ['/art/1.png'],
  },
}

export default async function MixesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: mixes } = await supabase
    .from('published_mixes')
    .select('*, profiles(username, avatar_url)')
    .order('created_at', { ascending: false })

  return (
    <>
      <Sidebar active="mixes" />
      <div className="main-content">
        <Topbar userEmail={user?.email} />

        <div className="page">
          <header className="masthead">
            <div>
              <h1>Mixes</h1>
              <p className="lead">Recorded sets from the station archive.</p>
            </div>
          </header>

          <div style={{ marginTop: 28 }}>
            <MixesClient initialMixes={mixes || []} />
          </div>
        </div>
      </div>
    </>
  )
}
