'use client'

import React, { createContext, useContext, useState, useRef, useEffect, useCallback } from 'react'

export type PlaybackKind = 'live' | 'archive'

export type PlayableStream = {
  id: string
  name: string
  mount: string
  kind?: PlaybackKind
  cover_url?: string | null
  profiles?: { username: string | null; avatar_url: string | null } | null
}

interface AudioContextType {
  activeStream: PlayableStream | null
  isPlaying: boolean
  volume: number
  analyser: AnalyserNode | null
  playStream: (stream: PlayableStream) => void
  togglePlay: () => void
  updateVolume: (val: number) => void
}

const AudioCtx = createContext<AudioContextType | undefined>(undefined)

function playbackKind(stream: PlayableStream | null): PlaybackKind {
  if (!stream) return 'live'
  if (stream.kind) return stream.kind
  return stream.mount.startsWith('/api/recordings/') ? 'archive' : 'live'
}

function liveSrc(mount: string) {
  return `${mount}${mount.includes('?') ? '&' : '?'}t=${Date.now()}`
}

export function AudioProvider({ children }: { children: React.ReactNode }) {
  const [activeStream, setActiveStream] = useState<PlayableStream | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [volume, setVolume] = useState(0.8)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null)

  const activeStreamRef = useRef(activeStream)
  const isPlayingRef = useRef(isPlaying)
  const retryCountRef = useRef(0)
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const scheduleRetryRef = useRef<() => void>(() => {})

  useEffect(() => { activeStreamRef.current = activeStream }, [activeStream])
  useEffect(() => { isPlayingRef.current = isPlaying }, [isPlaying])

  const cancelRetry = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current)
      retryTimerRef.current = null
    }
  }, [])

  const scheduleRetry = useCallback(() => {
    const stream = activeStreamRef.current
    const playing = isPlayingRef.current
    if (!stream || !playing || playbackKind(stream) !== 'live') return

    retryCountRef.current++
    const attempt = retryCountRef.current
    const delay = Math.min(1000 * Math.pow(2, attempt - 1), 15000)

    cancelRetry()
    retryTimerRef.current = setTimeout(() => {
      if (!audioRef.current || !activeStreamRef.current || !isPlayingRef.current) return
      if (playbackKind(activeStreamRef.current) !== 'live') return
      audioRef.current.src = liveSrc(activeStreamRef.current.mount)
      audioRef.current.load()
      audioRef.current.play().then(() => {
        retryCountRef.current = 0
      }).catch(() => {
        scheduleRetryRef.current()
      })
    }, delay)
  }, [cancelRetry])

  useEffect(() => {
    scheduleRetryRef.current = scheduleRetry
  }, [scheduleRetry])

  useEffect(() => {
    const audio = new Audio()
    audio.crossOrigin = 'anonymous'
    audio.preload = 'auto'
    audioRef.current = audio

    audio.onerror = () => {
      if (playbackKind(activeStreamRef.current) === 'live') {
        scheduleRetryRef.current()
      } else {
        setIsPlaying(false)
      }
    }

    audio.onended = () => {
      cancelRetry()
      retryCountRef.current = 0
      setIsPlaying(false)
    }

    let stallTimer: ReturnType<typeof setTimeout> | null = null

    audio.onwaiting = () => {
      if (playbackKind(activeStreamRef.current) !== 'live') return
      if (stallTimer) clearTimeout(stallTimer)
      stallTimer = setTimeout(() => {
        if (audioRef.current && isPlayingRef.current && activeStreamRef.current && playbackKind(activeStreamRef.current) === 'live') {
          audioRef.current.src = liveSrc(activeStreamRef.current.mount)
          audioRef.current.load()
          audioRef.current.play().catch(() => scheduleRetryRef.current())
        }
      }, 20000)
    }

    audio.onplaying = () => {
      retryCountRef.current = 0
      if (stallTimer) clearTimeout(stallTimer)
    }

    return () => {
      cancelRetry()
      if (stallTimer) clearTimeout(stallTimer)
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.src = ''
      }
      sourceRef.current?.disconnect()
      if (audioContextRef.current) {
        void audioContextRef.current.close()
        audioContextRef.current = null
      }
    }
  }, [cancelRetry])

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume
    }
  }, [volume])

  const setupAudioContext = useCallback(() => {
    if (!audioContextRef.current && audioRef.current) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const ctx = new Ctor()
      const ans = ctx.createAnalyser()
      ans.fftSize = 256

      const source = ctx.createMediaElementSource(audioRef.current)
      source.connect(ans)
      ans.connect(ctx.destination)

      audioContextRef.current = ctx
      sourceRef.current = source
      setAnalyser(ans)
    }

    if (audioContextRef.current?.state === 'suspended') {
      void audioContextRef.current.resume()
    }
  }, [])

  const playStream = useCallback((stream: PlayableStream) => {
    if (!audioRef.current) return
    setupAudioContext()

    if (activeStreamRef.current?.id === stream.id && isPlayingRef.current) return

    retryCountRef.current = 0
    cancelRetry()

    const kind = playbackKind(stream)
    const sameArchive = kind === 'archive' && activeStreamRef.current?.id === stream.id && audioRef.current.src
    setActiveStream(stream)

    if (sameArchive) {
      audioRef.current.play().then(() => {
        setIsPlaying(true)
      }).catch(() => {
        setIsPlaying(false)
      })
      return
    }

    audioRef.current.src = kind === 'live' ? liveSrc(stream.mount) : stream.mount
    audioRef.current.load()
    audioRef.current.play().then(() => {
      setIsPlaying(true)
    }).catch(() => {
      setIsPlaying(false)
    })
  }, [setupAudioContext, cancelRetry])

  const togglePlay = useCallback(() => {
    if (!audioRef.current || !activeStreamRef.current) return
    setupAudioContext()

    if (isPlayingRef.current) {
      cancelRetry()
      audioRef.current.pause()
      setIsPlaying(false)
      return
    }

    const stream = activeStreamRef.current
    if (playbackKind(stream) === 'archive') {
      if (audioRef.current.ended) audioRef.current.currentTime = 0
      audioRef.current.play().then(() => {
        setIsPlaying(true)
      }).catch(() => {
        setIsPlaying(false)
      })
      return
    }

    audioRef.current.src = liveSrc(stream.mount)
    audioRef.current.load()
    audioRef.current.play().then(() => {
      setIsPlaying(true)
    }).catch(() => {
      setIsPlaying(false)
    })
  }, [setupAudioContext, cancelRetry])

  const updateVolume = useCallback((val: number) => {
    setVolume(val)
  }, [])

  return (
    <AudioCtx.Provider value={{ activeStream, isPlaying, volume, analyser, playStream, togglePlay, updateVolume }}>
      {children}
    </AudioCtx.Provider>
  )
}

export function useAudio() {
  const context = useContext(AudioCtx)
  if (context === undefined) {
    throw new Error('useAudio must be used within an AudioProvider')
  }
  return context
}
