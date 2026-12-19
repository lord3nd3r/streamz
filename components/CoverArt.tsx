import Image from 'next/image'
import { coverSrc } from '@/lib/covers'

export default function CoverArt({
  seed,
  avatarUrl,
  alt = '',
  className,
  sizes,
}: {
  seed: string
  avatarUrl?: string | null
  alt?: string
  className?: string
  sizes?: string
}) {
  const src = coverSrc(seed, avatarUrl)
  const isRemote = src.startsWith('http')

  if (isRemote) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes || '320px'}
        className={className || 'cover-fill'}
        style={{ objectFit: 'cover' }}
      />
    )
  }

  return (
    // Local SVG/PNG fallbacks are served as static files.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={className || 'cover-fill'} />
  )
}
