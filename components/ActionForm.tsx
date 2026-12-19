'use client'

import { useState } from 'react'
import type { ActionResult } from '@/app/dashboard/actions'

export default function ActionForm({
  action,
  children,
  className,
  style,
}: {
  action: (formData: FormData) => Promise<ActionResult | void>
  children: React.ReactNode
  className?: string
  style?: React.CSSProperties
}) {
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      className={className}
      style={style}
      action={async (formData) => {
        setError(null)
        const result = await action(formData)
        if (result && 'error' in result && result.error) setError(result.error)
        else if (result && 'warning' in result && result.warning) setError(result.warning)
      }}
    >
      {children}
      {error && <p style={{ color: '#f0a8a0', fontSize: '0.75rem', margin: '6px 0 0' }}>{error}</p>}
    </form>
  )
}
