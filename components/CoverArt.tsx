import Image from 'next/image'
import { channelCoverUrl, coverSrc } from '@/lib/covers'

export default function CoverArt({
  seed,
  avatarUrl,
  coverUrl,
  alt = '',
  className,
  sizes,
}: {
  seed: string
  avatarUrl?: string | null
  coverUrl?: string | null
  alt?: string
  className?: string
  sizes?: string
}) {
  const src = coverSrc(seed, channelCoverUrl(coverUrl, avatarUrl))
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
