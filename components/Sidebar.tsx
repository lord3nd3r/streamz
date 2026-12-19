import Link from 'next/link'
import LiveTally from '@/components/LiveTally'

interface SidebarProps {
  active?: 'home' | 'genres' | 'dashboard' | 'profile' | 'mixes' | 'admin'
  liveCount?: number
}

const links = [
  { href: '/', id: 'home', label: 'On Air' },
  { href: '/genres', id: 'genres', label: 'Genres' },
  { href: '/mixes', id: 'mixes', label: 'Mixes' },
  { href: '/dashboard', id: 'dashboard', label: 'Dashboard' },
  { href: '/profile', id: 'profile', label: 'Profile' },
  { href: '/admin', id: 'admin', label: 'Admin' },
] as const

export default function Sidebar({ active = 'home', liveCount = 0 }: SidebarProps) {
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
