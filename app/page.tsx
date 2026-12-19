import { createClient } from '@/lib/supabase/server'
import HomeClient from '@/components/HomeClient'
import JsonLd from '@/components/JsonLd'
import { isUiPreview, PREVIEW_STREAMS } from '@/lib/ui-preview'
import { siteOrigin } from '@/lib/seo'
import { getNavState } from '@/lib/nav'

export const dynamic = 'force-dynamic'
export const revalidate = 0

function homeJsonLd() {
  const origin = siteOrigin()
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Streamz',
      url: origin,
      description:
        'Tune into live DJ sets, discover deep house, techno, trance, and breakbeats. Listen ad-free on Streamz.',
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Streamz',
      url: origin,
      logo: `${origin}/art/1.png`,
    },
  ]
}

export default async function Page() {
  const jsonLd = <JsonLd data={homeJsonLd()} />

  if (isUiPreview()) {
    return (
      <>
        {jsonLd}
        <HomeClient liveStreams={PREVIEW_STREAMS} signedIn={false} isAdmin={false} />
      </>
    )
  }

  const supabase = await createClient()
  const nav = await getNavState()
  const { data: liveStreams } = await supabase
    .from('live_streams')
    .select('*, profiles ( username, avatar_url )')
    .eq('is_live', true)
    .order('listeners_count', { ascending: false, nullsFirst: false })
    .order('name', { ascending: true })

  return (
    <>
      {jsonLd}
      <HomeClient
        liveStreams={liveStreams || []}
        userEmail={nav.userEmail}
        signedIn={nav.signedIn}
        isAdmin={nav.isAdmin}
      />
    </>
  )
}
