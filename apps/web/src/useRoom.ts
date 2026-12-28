import { useEffect, useState, useSyncExternalStore } from 'react'
import { api, type Hello } from './api.ts'
import { Connection, type RoomState } from './net/connection.ts'

export function useRoom(code: string): { room: Connection; state: RoomState; hello: Hello | null } {
  const [hello, setHello] = useState<Hello | null>(null)
  const [room] = useState(
    () =>
      new Connection(code, {
        hello: async () => {
          const answer = await api.hello()
          setHello(answer)
          return answer
        },
        open: () => new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`) as never,
        now: () => performance.now(),
        setTimeout: (f, ms) => setTimeout(f, ms),
        clearTimeout: (id) => clearTimeout(id as number),
        reload: () => location.reload(),
        newId: () => Array.from(crypto.getRandomValues(new Uint32Array(3)), (n) => n.toString(36)).join(''),
      }),
  )
  const state = useSyncExternalStore(room.subscribe, room.snapshot)

  useEffect(() => {
    room.start()
    const wake = () => document.visibilityState === 'visible' && room.wake()
    // `pageshow` is for iPhones that bring the page back from their cache.
    const shown = (e: PageTransitionEvent) => e.persisted && room.wake()
    document.addEventListener('visibilitychange', wake)
    addEventListener('pageshow', shown)
    addEventListener('online', wake)
    return () => {
      document.removeEventListener('visibilitychange', wake)
      removeEventListener('pageshow', shown)
      removeEventListener('online', wake)
      room.stop()
    }
  }, [room])

  return { room, state, hello }
}

/** Seconds left in this phase, counted by the hub's clock and not the phone's. */
export function useSecondsLeft(state: RoomState): number | null {
  const play = state.view?.play
  const [, tick] = useState(0)
  useEffect(() => {
    if (!play?.ticking) return
    const timer = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(timer)
  }, [play])
  if (!play) return null
  const passed = play.ticking ? performance.now() - state.viewAt : 0
  return Math.max(0, Math.ceil((play.left - passed) / 1000))
}
