'use client'

import { createClient } from '@/lib/supabase/client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

export default function Register() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { username } },
    })
    setLoading(false)
    if (error) {
      setError(error.message)
    } else if (!data.session) {
      setCheckEmail(true)
    } else {
      router.push('/dashboard')
      router.refresh()
    }
  }

  if (checkEmail) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div style={{ marginBottom: '8px' }}>
            <Link href="/" className="wordmark">Streamz</Link>
          </div>
          <h1 className="auth-title">Check your email</h1>
          <p style={{ color: 'var(--muted)', lineHeight: 1.5 }}>
            We sent a confirmation link to <strong>{email}</strong>. Open it to finish creating your account, then log in.
          </p>
          <p style={{ marginTop: '24px', fontSize: '0.8125rem', color: 'var(--muted)' }}>
            Already confirmed?{' '}
            <a href="/login" className="form-link">Log in</a>
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div style={{ marginBottom: '8px' }}>
          <Link href="/" className="wordmark">Streamz</Link>
        </div>
        <h1 className="auth-title">Register</h1>
        {error && <div className="form-error">{error}</div>}
        <form onSubmit={handleSignUp} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div>
            <label htmlFor="username" className="form-label">DJ Name</label>
            <input id="username" type="text" value={username} onChange={(e) => setUsername(e.target.value)} className="form-input" placeholder="DJ Awesome" required />
          </div>
          <div>
            <label htmlFor="email" className="form-label">Email</label>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="form-input" placeholder="you@example.com" required />
          </div>
          <div>
            <label htmlFor="password" className="form-label">Password</label>
            <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="form-input" placeholder="••••••••" required />
          </div>
          <button type="submit" disabled={loading} className="form-btn form-btn-green">
            {loading ? 'Creating account…' : 'Start Streaming'}
          </button>
        </form>
        <p style={{ marginTop: '24px', fontSize: '0.8125rem', color: 'var(--muted)' }}>
          Already have an account?{' '}
          <a href="/login" className="form-link">Log in</a>
        </p>
      </div>
    </div>
  )
}
