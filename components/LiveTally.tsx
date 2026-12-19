'use client'

import { createClient } from '@/lib/supabase/client'
import { useEffect, useMemo, useState } from 'react'

export default function LiveTally({ initialCount = 0 }: { initialCount?: number }) {
  const supabase = useMemo(() => createClient(), [])
  const [count, setCount] = useState(initialCount)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      const { data, error } = await supabase
        .from('live_streams')
        .select('id')
        .eq('is_live', true)
      if (!cancelled && !error) setCount(data?.length || 0)
    }

    void load()
    const timer = setInterval(() => { void load() }, 15000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [supabase])

  const live = count > 0

  return (
    <span className={live ? 'live-tally is-live' : 'live-tally'}>
      <span className="live-tally-dot" />
      {live ? `${count} LIVE` : 'OFF AIR'}
    </span>
  )
}
