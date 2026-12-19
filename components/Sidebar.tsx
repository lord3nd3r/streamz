import Link from 'next/link'
import LiveTally from '@/components/LiveTally'

interface SidebarProps {
  active?: 'home' | 'genres' | 'dashboard' | 'profile' | 'mixes' | 'admin'
  liveCount?: number
  signedIn?: boolean
  isAdmin?: boolean
}

const publicLinks = [
  { href: '/', id: 'home', label: 'On Air' },
  { href: '/genres', id: 'genres', label: 'Genres' },
  { href: '/mixes', id: 'mixes', label: 'Mixes' },
] as const

const memberLinks = [
  { href: '/dashboard', id: 'dashboard', label: 'Dashboard' },
  { href: '/profile', id: 'profile', label: 'Profile' },
] as const

export default function Sidebar({
  active = 'home',
  liveCount = 0,
  signedIn = false,
  isAdmin = false,
}: SidebarProps) {
  const links = [
    ...publicLinks,
    ...(signedIn ? memberLinks : []),
    ...(signedIn && isAdmin ? [{ href: '/admin', id: 'admin' as const, label: 'Admin' }] : []),
  ]

  return (
    <header className="site-header">
      <Link href="/" className="wordmark">Streamz</Link>
      <LiveTally initialCount={liveCount} />
      <nav className="site-nav">
        {links.map((link) => (
          <Link
            key={link.id}
            href={link.href}
            className={`nav-link ${active === link.id ? 'nav-link-active' : ''}`}
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </header>
  )
}
