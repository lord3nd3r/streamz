'use client'

import { useAudio } from '@/context/AudioContext'
import { useEffect, useRef } from 'react'

const BAR_COUNT = 8

export default function LevelMeter() {
  const { analyser, isPlaying } = useAudio()
  const barsRef = useRef<Array<HTMLSpanElement | null>>([])

  useEffect(() => {
    if (!analyser || !isPlaying) {
      barsRef.current.forEach((bar) => {
        if (bar) bar.style.height = '6px'
      })
      return
    }

    const data = new Uint8Array(analyser.frequencyBinCount)
    let frame = 0

    const tick = () => {
      analyser.getByteFrequencyData(data)
      const step = Math.max(1, Math.floor(data.length / BAR_COUNT))
      for (let i = 0; i < BAR_COUNT; i++) {
        const value = data[i * step] || 0
        const height = 6 + Math.round((value / 255) * 16)
        const bar = barsRef.current[i]
        if (bar) bar.style.height = `${height}px`
      }
      frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [analyser, isPlaying])

  return (
    <div className={isPlaying ? 'level-meter is-playing' : 'level-meter'} aria-hidden="true">
      {Array.from({ length: BAR_COUNT }, (_, index) => (
        <span
          key={index}
          ref={(node) => { barsRef.current[index] = node }}
        />
      ))}
    </div>
  )
}
