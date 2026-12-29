import { buzz, play, unlock } from '@urcade/ui'
import type { PhoneView } from '@urcade/engine'
import { useEffect, useRef } from 'react'

/**
 * Sound and buzzing for what happens in the room. It follows the phase and nothing else:
 * a phone that sounds different from the others would give its owner away.
 */
export function useCues(view: PhoneView | null, secondsLeft: number | null, sound: boolean): void {
  useEffect(() => {
    const tap = () => unlock()
    addEventListener('pointerdown', tap)
    return () => removeEventListener('pointerdown', tap)
  }, [])

  // Nothing for what was there already when this page opened.
  const known = useRef<{ phase: string; status: string; people: number } | null>(null)
  const phase = view?.play ? `${view.play.game}/${view.play.phaseNo}` : ''
  const status = view?.status ?? ''
  const people = view?.people.length ?? 0
  const cue = view?.play?.cue ?? null

  useEffect(() => {
    if (!status) return
    const before = known.current
    known.current = { phase, status, people }
    if (!before) return
    if (status === 'results' && before.status !== 'results') {
      if (sound) play('end')
      return
    }
    if (phase && phase !== before.phase) {
      if (cue && sound) play(cue)
      if (cue) buzz(40)
      return
    }
    if (status === 'lobby' && people > before.people && sound) play('joined')
  }, [phase, status, people, cue, sound])

  // The last seconds, for everyone alike.
  const hurry = view?.play?.ticking && secondsLeft !== null && secondsLeft > 0 && secondsLeft <= 5 ? secondsLeft : null
  useEffect(() => {
    if (hurry !== null && sound) play('tick')
  }, [hurry, sound])
}
