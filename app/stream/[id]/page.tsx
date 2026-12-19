import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import StreamClient from './StreamClient'

export const dynamic = 'force-dynamic'

export default async function StreamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: stream } = await supabase
    .from('live_streams')
    .select('*, profiles ( username, avatar_url )')
    .eq('id', id)
    .maybeSingle()

  if (!stream) notFound()

  return <StreamClient stream={stream} userEmail={user?.email} />
}
