'use client'

import React, { createContext, useContext, useState, useRef, useEffect, useCallback } from 'react'
import {
  assignSrcAndPlay,
  configureAudioElement,
  getAudioContextConstructor,
  isLikelyCorsOrMediaError,
  liveSrc,
  playbackKind,
  shouldAttachMediaElementSource,
  type PlaybackKind,
} from '@/lib/audio-playback'

export type { PlaybackKind }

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
  const volumeRef = useRef(volume)
  const retryCountRef = useRef(0)
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const scheduleRetryRef = useRef<() => void>(() => {})
  const bindAudioRef = useRef<(audio: HTMLAudioElement) => void>(() => {})
  const stallTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reconnectingRef = useRef(false)
  const nativeFallbackUsedRef = useRef(false)
  const attachAnalyserRef = useRef(false)

  useEffect(() => { activeStreamRef.current = activeStream }, [activeStream])
  useEffect(() => { isPlayingRef.current = isPlaying }, [isPlaying])
  useEffect(() => { volumeRef.current = volume }, [volume])

  const cancelRetry = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current)
      retryTimerRef.current = null
    }
  }, [])

  const markPlaying = useCallback((playing: boolean) => {
    isPlayingRef.current = playing
    setIsPlaying(playing)
  }, [])

  const startPlayback = useCallback((
    audio: HTMLAudioElement,
    src?: string,
    options?: { keepPlayingOnFail?: boolean },
  ) => {
    const playPromise = src === undefined ? audio.play() : assignSrcAndPlay(audio, src)
    playPromise.then(() => {
      reconnectingRef.current = false
      retryCountRef.current = 0
      markPlaying(true)
    }).catch((error: unknown) => {
      reconnectingRef.current = false
      console.warn('Audio playback failed', error)

      const stream = activeStreamRef.current
      const canFallback = attachAnalyserRef.current
        && !nativeFallbackUsedRef.current
        && isLikelyCorsOrMediaError(error, audio)

      if (canFallback && stream) {
        nativeFallbackUsedRef.current = true
        attachAnalyserRef.current = false
        sourceRef.current?.disconnect()
        sourceRef.current = null
        if (audioContextRef.current) {
          void audioContextRef.current.close()
          audioContextRef.current = null
        }
        setAnalyser(null)

        audio.pause()
        audio.src = ''

        const nativeAudio = new Audio()
        configureAudioElement(nativeAudio, { attachAnalyser: false })
        nativeAudio.volume = volumeRef.current
        bindAudioRef.current(nativeAudio)
        audioRef.current = nativeAudio

        const kind = playbackKind(stream)
        const fallbackSrc = kind === 'live' ? liveSrc(stream.mount) : stream.mount
        assignSrcAndPlay(nativeAudio, fallbackSrc).then(() => {
          markPlaying(true)
        }).catch((fallbackError: unknown) => {
          console.warn('Native audio fallback failed', fallbackError)
          if (!options?.keepPlayingOnFail) markPlaying(false)
        })
        return
      }

      if (!options?.keepPlayingOnFail) markPlaying(false)
    })
    return playPromise
  }, [markPlaying])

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
      reconnectingRef.current = true
      startPlayback(audioRef.current, liveSrc(activeStreamRef.current.mount), { keepPlayingOnFail: true }).catch(() => {
        scheduleRetryRef.current()
      })
    }, delay)
  }, [cancelRetry, startPlayback])

  useEffect(() => {
    scheduleRetryRef.current = scheduleRetry
  }, [scheduleRetry])

  const clearStallTimer = useCallback(() => {
    if (stallTimerRef.current) {
      clearTimeout(stallTimerRef.current)
      stallTimerRef.current = null
    }
  }, [])

  const bindAudio = useCallback((audio: HTMLAudioElement) => {
    audio.onplaying = () => {
      retryCountRef.current = 0
      reconnectingRef.current = false
      clearStallTimer()
      markPlaying(true)
    }

    audio.onpause = () => {
      if (reconnectingRef.current) return
      markPlaying(false)
    }

    audio.onerror = () => {
      if (playbackKind(activeStreamRef.current) === 'live' && isPlayingRef.current) {
        reconnectingRef.current = true
        scheduleRetryRef.current()
      } else {
        markPlaying(false)
      }
    }

    audio.onended = () => {
      cancelRetry()
      retryCountRef.current = 0
      reconnectingRef.current = false
      markPlaying(false)
    }

    audio.onwaiting = () => {
      if (playbackKind(activeStreamRef.current) !== 'live') return
      clearStallTimer()
      stallTimerRef.current = setTimeout(() => {
        if (audioRef.current && isPlayingRef.current && activeStreamRef.current && playbackKind(activeStreamRef.current) === 'live') {
          reconnectingRef.current = true
          startPlayback(audioRef.current, liveSrc(activeStreamRef.current.mount), { keepPlayingOnFail: true }).catch(() => scheduleRetryRef.current())
        }
      }, 20000)
    }
  }, [cancelRetry, clearStallTimer, markPlaying, startPlayback])

  useEffect(() => {
    bindAudioRef.current = bindAudio
  }, [bindAudio])

  useEffect(() => {
    attachAnalyserRef.current = shouldAttachMediaElementSource()
    const audio = new Audio()
    configureAudioElement(audio, { attachAnalyser: attachAnalyserRef.current })
    audio.volume = volumeRef.current
    bindAudioRef.current(audio)
    audioRef.current = audio

    return () => {
      cancelRetry()
      clearStallTimer()
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.src = ''
        audioRef.current.onplaying = null
        audioRef.current.onpause = null
        audioRef.current.onerror = null
        audioRef.current.onended = null
        audioRef.current.onwaiting = null
      }
      sourceRef.current?.disconnect()
      if (audioContextRef.current) {
        void audioContextRef.current.close()
        audioContextRef.current = null
      }
    }
  }, [cancelRetry, clearStallTimer])

  useEffect(() => {
    if (audioRef.current) bindAudio(audioRef.current)
  }, [bindAudio])

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume
    }
  }, [volume])

  const setupAudioContext = useCallback(() => {
    if (!attachAnalyserRef.current || !audioRef.current) return

    if (!audioContextRef.current) {
      const Ctor = getAudioContextConstructor()
      if (!Ctor) {
        attachAnalyserRef.current = false
        configureAudioElement(audioRef.current, { attachAnalyser: false })
        return
      }

      try {
        const ctx = new Ctor()
        const ans = ctx.createAnalyser()
        ans.fftSize = 256

        const source = ctx.createMediaElementSource(audioRef.current)
        source.connect(ans)
        ans.connect(ctx.destination)

        audioContextRef.current = ctx
        sourceRef.current = source
        setAnalyser(ans)
      } catch (error) {
        console.warn('Web Audio analyser unavailable; using native audio playback', error)
        attachAnalyserRef.current = false
        setAnalyser(null)
        if (audioContextRef.current) {
          void audioContextRef.current.close()
          audioContextRef.current = null
        }
        // Recreate a native element so a half-attached graph cannot silence playback.
        const previous = audioRef.current
        previous.pause()
        previous.src = ''
        const nativeAudio = new Audio()
        configureAudioElement(nativeAudio, { attachAnalyser: false })
        nativeAudio.volume = volumeRef.current
        bindAudioRef.current(nativeAudio)
        audioRef.current = nativeAudio
        return
      }
    }

    if (audioContextRef.current?.state === 'suspended') {
      void audioContextRef.current.resume()
    }
  }, [])

  const playStream = useCallback((stream: PlayableStream) => {
    if (!audioRef.current) return
    nativeFallbackUsedRef.current = false
    setupAudioContext()

    if (activeStreamRef.current?.id === stream.id && isPlayingRef.current) return

    retryCountRef.current = 0
    cancelRetry()

    const kind = playbackKind(stream)
    const sameArchive = kind === 'archive' && activeStreamRef.current?.id === stream.id && audioRef.current.src
    setActiveStream(stream)
    activeStreamRef.current = stream

    if (sameArchive) {
      startPlayback(audioRef.current)
      return
    }

    const src = kind === 'live' ? liveSrc(stream.mount) : stream.mount
    startPlayback(audioRef.current, src)
  }, [setupAudioContext, cancelRetry, startPlayback])

  const togglePlay = useCallback(() => {
    if (!audioRef.current || !activeStreamRef.current) return
    setupAudioContext()

    if (isPlayingRef.current) {
      cancelRetry()
      audioRef.current.pause()
      markPlaying(false)
      return
    }

    const stream = activeStreamRef.current
    if (playbackKind(stream) === 'archive') {
      if (audioRef.current.ended) audioRef.current.currentTime = 0
      startPlayback(audioRef.current)
      return
    }

    startPlayback(audioRef.current, liveSrc(stream.mount))
  }, [setupAudioContext, cancelRetry, startPlayback, markPlaying])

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
