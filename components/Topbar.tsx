'use client'

import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { useEffect, useSyncExternalStore } from 'react'

const THEMES = ['dark', 'light', 'mono'] as const
type ThemeName = typeof THEMES[number]

function normalizeTheme(value: string | null): ThemeName {
  if (value === 'light' || value === 'mono' || value === 'dark') return value
  return 'dark'
}

function subscribe(onStoreChange: () => void) {
  window.addEventListener('storage', onStoreChange)
  window.addEventListener('streamz-theme', onStoreChange)
  return () => {
    window.removeEventListener('storage', onStoreChange)
    window.removeEventListener('streamz-theme', onStoreChange)
  }
}

function getTheme() {
  return normalizeTheme(localStorage.getItem('streamz-theme'))
}

function getServerTheme() {
  return 'dark'
}

export default function Topbar({ userEmail }: { userEmail?: string }) {
  const router = useRouter()
  const supabase = createClient()
  const theme = normalizeTheme(useSyncExternalStore(subscribe, getTheme, getServerTheme))

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  const toggleTheme = () => {
    const nextTheme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]
    localStorage.setItem('streamz-theme', nextTheme)
    document.documentElement.setAttribute('data-theme', nextTheme)
    window.dispatchEvent(new Event('streamz-theme'))
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <div className="header-actions">
      <button onClick={toggleTheme} className="header-btn header-btn-line" type="button">
        {theme}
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
