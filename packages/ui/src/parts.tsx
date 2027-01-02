import { DRAWING_LIMITS, type Drawing as Lines } from '@urcade/sdk'
import { motion } from 'motion/react'
import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Avatar, Button, PlayerGrid, Robot, type GridPerson } from './kit.tsx'
import type { Person } from './props.ts'

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')

export type Choice = {
  id: string
  label: ReactNode
  /** Small print under the label. */
  note?: ReactNode
  disabled?: boolean
  /** After the reveal. */
  mark?: 'right' | 'wrong'
  /** How many chose it, from 0 to 1. Drawn as a bar behind the label. */
  share?: number
}

/** A list to choose one from: answers, options, statements. Without `onChoose` it only shows them. */
export function Choices(p: { choices: readonly Choice[]; chosen?: string | null; onChoose?: (id: string) => void; label?: string; columns?: 1 | 2; lang?: string }) {
  return (
    <ul aria-label={p.label} lang={p.lang} className={cx('grid gap-2', p.columns === 2 && 'grid-cols-2')}>
      {p.choices.map((c) => {
        const chosen = p.chosen === c.id
        const box = cx(
          'relative flex min-h-14 w-full items-center gap-3 overflow-hidden rounded-2xl py-3 text-left transition',
          // Two next to each other are as high as the higher one.
          p.columns === 2 ? 'h-full px-3 text-base leading-snug' : 'px-4 text-lg',
          c.mark === 'right' ? 'bg-emerald-400/10 ring-2 ring-emerald-400' : chosen ? 'bg-ember/20 ring-2 ring-ember' : 'bg-white/6 ring-1 ring-white/8',
          c.mark === 'wrong' && 'opacity-55',
        )
        const inside = (
          <>
            {c.share !== undefined && <motion.span aria-hidden initial={{ scaleX: 0 }} animate={{ scaleX: c.share }} transition={{ duration: 0.6, ease: 'easeOut' }} className="absolute inset-0 origin-left bg-ember/15" />}
            <span className="relative min-w-0 flex-1 break-words">
              {c.label}
              {c.note && <span className="block text-sm text-cream/60">{c.note}</span>}
            </span>
            {c.mark && <span aria-hidden className="relative">{c.mark === 'right' ? '✅' : '❌'}</span>}
          </>
        )
        return (
          <li key={c.id}>
            {p.onChoose ? (
              <button type="button" aria-pressed={chosen} disabled={c.disabled} onClick={() => p.onChoose?.(c.id)} className={cx(box, 'active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100')}>
                {inside}
              </button>
            ) : (
              <div className={box}>{inside}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Big keys for a number, so no keyboard covers half of the screen. */
export function NumberPad(p: { label: string; max: number; send: string; back: string; onSend: (n: number) => void; unit?: string }) {
  const [digits, setDigits] = useState('')
  const add = (d: string) => setDigits((now) => (Number(now + d) <= p.max ? String(Number(now + d)) : now))
  const key = 'grid min-h-14 place-items-center rounded-2xl bg-white/8 font-display text-2xl font-semibold transition active:scale-95 active:bg-white/15'
  return (
    <div role="group" aria-label={p.label} className="flex flex-col gap-3">
      <p aria-live="polite" className="min-h-16 rounded-2xl bg-white/5 px-4 py-3 text-center font-display text-4xl font-semibold tabular-nums ring-1 ring-white/8">
        {digits || <span className="text-cream/25">0</span>}
        {p.unit && <span className="ml-2 text-xl text-cream/50">{p.unit}</span>}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" className={key} onClick={() => add(d)}>{d}</button>
        ))}
        <span />
        <button type="button" className={key} onClick={() => add('0')}>0</button>
        <button type="button" aria-label={p.back} className={key} onClick={() => setDigits((now) => now.slice(0, -1))}>⌫</button>
      </div>
      <Button disabled={digits === ''} onClick={() => p.onSend(Number(digits))}>{p.send}</Button>
    </div>
  )
}

/** Puts things in order by tapping them: first, second, third. Tapping again takes one back. */
export function Ranking(p: { items: readonly { id: string; label: ReactNode }[]; send: string; onSend: (ids: string[]) => void; label?: string; lang?: string }) {
  const [order, setOrder] = useState<string[]>([])
  return (
    <div className="flex flex-col gap-3">
      <ul aria-label={p.label} lang={p.lang} className="grid gap-2">
        {p.items.map(({ id, label }) => {
          const place = order.indexOf(id)
          return (
            <li key={id}>
              <button
                type="button"
                aria-pressed={place >= 0}
                onClick={() => setOrder((now) => (place >= 0 ? now.filter((x) => x !== id) : [...now, id]))}
                className={cx('flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-lg transition active:scale-[0.98]', place >= 0 ? 'bg-ember/20 ring-2 ring-ember' : 'bg-white/6 ring-1 ring-white/8')}
              >
                <span className={cx('grid size-9 shrink-0 place-items-center rounded-full font-display font-semibold tabular-nums', place >= 0 ? 'bg-ember text-night' : 'bg-white/8 text-cream/30')}>{place >= 0 ? place + 1 : ''}</span>
                <span className="min-w-0 flex-1 break-words">{label}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <Button disabled={order.length < p.items.length} onClick={() => p.onSend(order)}>{p.send}</Button>
    </div>
  )
}

export type Team = { id: string; name: ReactNode; people: readonly Person[]; /** Points, or whatever counts. */ note?: ReactNode; mine?: boolean }

const teamColours = ['bg-sky-400/10 ring-sky-300/40', 'bg-rose-400/10 ring-rose-300/40', 'bg-emerald-400/10 ring-emerald-300/40', 'bg-violet-400/10 ring-violet-300/40']

/** Who plays with whom. Your own team has a thicker edge. */
export function Teams(p: { teams: readonly Team[] }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {p.teams.map((team, i) => (
        <section key={team.id} className={cx('flex min-w-0 flex-col gap-2 rounded-3xl p-3', teamColours[i % teamColours.length], team.mine ? 'ring-3' : 'ring-1')}>
          <h2 className="flex items-baseline justify-between gap-2 font-display font-semibold">
            <span className="min-w-0 truncate">{team.name}</span>
            {team.note !== undefined && <span className="tabular-nums">{team.note}</span>}
          </h2>
          <ul className="flex flex-col gap-1.5">
            {team.people.map((x) => (
              <li key={x.id} className="flex items-center gap-2">
                <Avatar person={x} size="sm" dim={x.here === 'gone'} />
                <span className="min-w-0 truncate text-sm font-medium">{x.name}{x.agent && <Robot />}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** Two against each other, and whose turn it is. */
export function Versus(p: { left: Person; right: Person; turn?: string | null; notes?: Readonly<Record<string, ReactNode>> }) {
  const side = (x: Person) => (
    <div className={cx('flex min-w-0 flex-1 flex-col items-center gap-2 rounded-3xl p-4 text-center transition', p.turn === x.id ? 'bg-ember/20 ring-2 ring-ember' : 'bg-white/5 ring-1 ring-white/8')}>
      <Avatar person={x} size="lg" dim={p.turn !== undefined && p.turn !== null && p.turn !== x.id} />
      <span className="w-full truncate font-semibold">{x.name}{x.agent && <Robot />}</span>
      {p.notes?.[x.id] !== undefined && <span className="font-display text-2xl font-semibold tabular-nums">{p.notes[x.id]}</span>}
    </div>
  )
  return (
    <div className="flex items-center gap-2">
      {side(p.left)}
      <span aria-hidden className="font-display text-xl text-cream/40">⚔️</span>
      {side(p.right)}
    </div>
  )
}

export type Card = { id: string; face: ReactNode; /** Small text under the face. */ name?: ReactNode; disabled?: boolean }

/** A hand of cards. More than one may be chosen, if the game wants that. */
export function Cards(p: { cards: readonly Card[]; chosen?: readonly string[]; onChoose?: (id: string) => void; label?: string }) {
  return (
    <ul aria-label={p.label} className="flex flex-wrap justify-center gap-2">
      {p.cards.map((c) => {
        const chosen = p.chosen?.includes(c.id) ?? false
        return (
          <motion.li key={c.id} layout initial={{ opacity: 0, y: 30, rotate: -6 }} animate={{ opacity: 1, y: chosen ? -10 : 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 26 }} className="w-[29%] max-w-28">
            <button
              type="button"
              aria-pressed={chosen}
              disabled={c.disabled || !p.onChoose}
              onClick={() => p.onChoose?.(c.id)}
              className={cx('flex aspect-[5/7] w-full flex-col items-center justify-center gap-1 rounded-2xl bg-cream p-2 text-center text-night shadow-lg transition active:scale-95', chosen && 'ring-4 ring-ember', c.disabled && 'opacity-40')}
            >
              <span className="font-display text-3xl leading-none font-semibold">{c.face}</span>
              {c.name && <span className="line-clamp-2 w-full text-xs font-medium break-words">{c.name}</span>}
            </button>
          </motion.li>
        )
      })}
    </ul>
  )
}

const points = (line: readonly number[]) => {
  const out: string[] = []
  for (let i = 0; i + 1 < line.length; i += 2) out.push(`${line[i]},${line[i + 1]}`)
  // A dot is a line to the same place.
  return (out.length === 1 ? [out[0], out[0]] : out).join(' ')
}

/** Shows a drawing. */
export function Drawing(p: { lines: Lines; label: string }) {
  return (
    <svg viewBox="-4 -4 263 263" role="img" aria-label={p.label} className="aspect-square w-full rounded-3xl bg-cream text-night">
      {p.lines.map((line, i) => (
        <polyline key={i} points={points(line)} fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  )
}

/** A square to draw on with a finger. Fits in one move by itself. */
export function DrawPad(p: { label: string; send: string; undo: string; onSend: (lines: Lines) => void }) {
  const [lines, setLines] = useState<Lines>([])
  const drawing = useRef(false)
  const used = lines.reduce((n, line) => n + line.length, 0)
  const at = (e: PointerEvent<HTMLElement>): [number, number] => {
    const box = e.currentTarget.getBoundingClientRect()
    const on = (v: number) => Math.min(255, Math.max(0, Math.round(v * 255)))
    return [on((e.clientX - box.left) / box.width), on((e.clientY - box.top) / box.height)]
  }
  const move = (e: PointerEvent<HTMLElement>) => {
    if (!drawing.current || used >= DRAWING_LIMITS.numbers) return
    const [x, y] = at(e)
    setLines((now) => {
      const last = now.at(-1)!
      // Small steps cost space and can't be seen.
      if (Math.hypot(x - last.at(-2)!, y - last.at(-1)!) < 3) return now
      return [...now.slice(0, -1), [...last, x, y]]
    })
  }
  const stop = () => {
    drawing.current = false
  }
  return (
    <div className="flex flex-col gap-3">
      <div
        onPointerDown={(e) => {
          if (lines.length >= DRAWING_LIMITS.lines || used >= DRAWING_LIMITS.numbers - 2) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drawing.current = true
          setLines((now) => [...now, at(e)])
        }}
        onPointerMove={move}
        onPointerUp={stop}
        onPointerCancel={stop}
        className="touch-none select-none [-webkit-touch-callout:none]"
      >
        <Drawing lines={lines} label={p.label} />
      </div>
      <div className="flex gap-2">
        <Button kind="quiet" disabled={lines.length === 0} onClick={() => setLines((now) => now.slice(0, -1))}>{p.undo}</Button>
        <Button disabled={lines.length === 0} onClick={() => p.onSend(lines)}>{p.send}</Button>
      </div>
    </div>
  )
}

/** Choose one person, then confirm. For choices that can't be taken back. */
export function PickPerson(p: { people: readonly GridPerson[]; send: string; onSend: (id: string) => void; label?: string }) {
  const [chosen, setChosen] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-3">
      <PlayerGrid people={p.people} chosen={chosen} onChoose={setChosen} {...(p.label ? { label: p.label } : {})} />
      <Button disabled={chosen === null} onClick={() => chosen !== null && p.onSend(chosen)}>{p.send}</Button>
    </div>
  )
}
