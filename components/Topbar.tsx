'use client'

import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { useEffect, useSyncExternalStore } from 'react'

const THEMES = ['dark', 'neon', 'cyber'] as const

function subscribe(onStoreChange: () => void) {
  window.addEventListener('storage', onStoreChange)
  window.addEventListener('streamz-theme', onStoreChange)
  return () => {
    window.removeEventListener('storage', onStoreChange)
    window.removeEventListener('streamz-theme', onStoreChange)
  }
}

function getTheme() {
  return localStorage.getItem('streamz-theme') || 'dark'
}

function getServerTheme() {
  return 'dark'
}

export default function Topbar({ userEmail }: { userEmail?: string }) {
  const router = useRouter()
  const supabase = createClient()
  const theme = useSyncExternalStore(subscribe, getTheme, getServerTheme)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  const toggleTheme = () => {
    const nextTheme = THEMES[(THEMES.indexOf(theme as typeof THEMES[number]) + 1) % THEMES.length]
    localStorage.setItem('streamz-theme', nextTheme)
    document.documentElement.setAttribute('data-theme', nextTheme)
    window.dispatchEvent(new Event('streamz-theme'))
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const themeLabel = theme.charAt(0).toUpperCase() + theme.slice(1)

  return (
    <div className="header-actions">
      <button onClick={toggleTheme} className="header-btn header-btn-line" type="button">
        <span className="theme-dot" />
        {themeLabel}
      </button>
      {!userEmail ? (
        <>
          <a href="/login" className="header-btn">Log in</a>
          <a href="/register" className="header-btn header-btn-solid">Sign up</a>
        </>
      ) : (
        <>
          <span className="user-email">{userEmail}</span>
          <button onClick={handleSignOut} className="header-btn" type="button">Log out</button>
        </>
      )}
    </div>
  )
}
