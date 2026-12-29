import type { Cue } from '@urcade/sdk'

/**
 * Short sounds, made in the browser. No files to load, and nothing to license.
 * A phone makes sound only after somebody has touched the page, so `unlock` runs on the first tap.
 */
let context: AudioContext | null = null

export function unlock(): void {
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume()
  } catch {
    // This browser has no sound. The game works without it.
  }
}

type Note = { at: number; freq: number; to?: number; long: number; loud?: number; shape?: OscillatorType }

const bell = (at: number, freq: number, long = 0.5): Note[] => [
  { at, freq, long, loud: 0.5, shape: 'sine' },
  { at, freq: freq * 2.01, long: long * 0.6, loud: 0.18, shape: 'sine' },
]

const cues: Record<Cue | 'tick' | 'late' | 'joined', Note[]> = {
  start: [...bell(0, 392), ...bell(0.12, 523), ...bell(0.24, 659, 0.8)],
  write: bell(0, 587, 0.6),
  vote: [...bell(0, 440, 0.3), ...bell(0.16, 440, 0.6)],
  reveal: [{ at: 0, freq: 180, to: 520, long: 0.5, loud: 0.25, shape: 'triangle' }, ...bell(0.5, 784, 0.9)],
  scores: [...bell(0, 523, 0.3), ...bell(0.1, 659, 0.3), ...bell(0.2, 784, 0.3), ...bell(0.3, 1047, 0.9)],
  night: [{ at: 0, freq: 330, to: 110, long: 1.8, loud: 0.4, shape: 'sine' }, { at: 0.1, freq: 247, to: 82, long: 2, loud: 0.3, shape: 'triangle' }],
  morning: [...bell(0, 523, 0.5), ...bell(0.25, 659, 0.5), ...bell(0.5, 988, 1.2)],
  talk: bell(0, 494, 0.7),
  verdict: [{ at: 0, freq: 98, long: 0.9, loud: 0.6, shape: 'triangle' }, { at: 0.35, freq: 73, long: 1.2, loud: 0.6, shape: 'triangle' }],
  end: [...bell(0, 392, 0.3), ...bell(0.15, 523, 0.3), ...bell(0.3, 659, 0.3), ...bell(0.45, 784, 0.3), ...bell(0.6, 1047, 1.5)],
  tick: [{ at: 0, freq: 1200, long: 0.05, loud: 0.15, shape: 'square' }],
  late: bell(0, 330, 0.3),
  joined: [...bell(0, 784, 0.2), ...bell(0.08, 1047, 0.4)],
}

export function play(cue: keyof typeof cues, volume = 0.6): void {
  if (!context || context.state !== 'running') return
  const out = context.createGain()
  out.gain.value = volume
  out.connect(context.destination)
  for (const { at, freq, to, long, loud = 0.5, shape = 'sine' } of cues[cue]) {
    const start = context.currentTime + at + 0.01
    const tone = context.createOscillator()
    const level = context.createGain()
    tone.type = shape
    tone.frequency.setValueAtTime(freq, start)
    if (to) tone.frequency.exponentialRampToValueAtTime(to, start + long)
    level.gain.setValueAtTime(0.0001, start)
    level.gain.exponentialRampToValueAtTime(loud, start + 0.015)
    level.gain.exponentialRampToValueAtTime(0.0001, start + long)
    tone.connect(level).connect(out)
    tone.start(start)
    tone.stop(start + long + 0.05)
  }
}

/** Android phones can buzz. iPhones can't, from a page. */
export function buzz(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // Not allowed here.
  }
}
