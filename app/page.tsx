import { createClient } from '@/lib/supabase/server'
import HomeClient from '@/components/HomeClient'
import { isUiPreview, PREVIEW_STREAMS } from '@/lib/ui-preview'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export default async function Page() {
  if (isUiPreview()) {
    return <HomeClient liveStreams={PREVIEW_STREAMS} />
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: liveStreams } = await supabase
    .from('live_streams')
    .select('*, profiles ( username, avatar_url )')
    .eq('is_live', true)
    .order('listeners_count', { ascending: false, nullsFirst: false })
    .order('name', { ascending: true })

  return <HomeClient liveStreams={liveStreams || []} userEmail={user?.email} />
}
