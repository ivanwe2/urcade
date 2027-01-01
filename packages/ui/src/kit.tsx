import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { emojiOf, hueOf } from './avatars.ts'
import type { Person } from './props.ts'

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')

export function Button(p: {
  children: ReactNode
  onClick?: () => void
  kind?: 'main' | 'quiet' | 'danger'
  disabled?: boolean
  type?: 'button' | 'submit'
  small?: boolean
}) {
  return (
    <button
      type={p.type ?? 'button'}
      disabled={p.disabled}
      onClick={p.onClick}
      className={cx(
        'rounded-2xl font-semibold transition active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100',
        p.small ? 'min-h-11 px-4 text-base' : 'min-h-14 w-full px-6 text-lg',
        (p.kind ?? 'main') === 'main' && 'bg-ember text-night shadow-[0_6px_24px_-8px_var(--color-ember)]',
        p.kind === 'quiet' && 'bg-white/8 text-cream',
        p.kind === 'danger' && 'bg-rose-500/15 text-rose-200',
      )}
    >
      {p.children}
    </button>
  )
}

export function Panel(p: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-3xl bg-white/6 p-5 ring-1 ring-white/8', p.className)}>{p.children}</div>
}

/** The one thing to read on this screen. */
export function Title(p: { children: ReactNode; small?: string }) {
  return (
    <header className="text-center">
      {p.small && <p className="mb-1 text-sm font-medium tracking-wide text-ember">{p.small}</p>}
      <h1 className="font-display text-2xl leading-tight font-semibold text-balance break-words">{p.children}</h1>
    </header>
  )
}

export function Hint(p: { children: ReactNode }) {
  return <p className="text-center text-base text-balance text-cream/70">{p.children}</p>
}

export function Avatar(p: { person: Pick<Person, 'id' | 'avatar'>; size?: 'sm' | 'md' | 'lg'; dim?: boolean }) {
  const size = { sm: 'size-9 text-xl', md: 'size-14 text-3xl', lg: 'size-20 text-5xl' }[p.size ?? 'md']
  return (
    <span
      aria-hidden
      className={cx('grid shrink-0 place-items-center rounded-full leading-none transition', size, p.dim && 'opacity-35 grayscale')}
      style={{ backgroundColor: `oklch(0.42 0.11 ${hueOf(p.person.id)})`, boxShadow: `inset 0 0 0 2px oklch(0.72 0.14 ${hueOf(p.person.id)})` }}
    >
      {emojiOf(p.person.avatar)}
    </span>
  )
}

/** An AI sits here. Said out loud by screen readers too. */
export function Robot() {
  return <span role="img" aria-label="AI"> 🤖</span>
}

/** The AI host speaks. */
export function HostSays(p: { children: ReactNode; lang?: string }) {
  return (
    <motion.aside initial={{ opacity: 0, y: -10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }} className="flex items-start gap-3" aria-live="polite">
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-ember/20 text-2xl ring-1 ring-ember/40">🎙️</span>
      <p lang={p.lang} className="min-w-0 flex-1 rounded-3xl rounded-tl-md bg-ember/12 px-4 py-3 text-lg leading-snug text-pretty break-words ring-1 ring-ember/25">{p.children}</p>
    </motion.aside>
  )
}

export type GridPerson = Person & { note?: ReactNode; disabled?: boolean; dim?: boolean }

/** People to look at, or to choose from. */
export function PlayerGrid(p: { people: readonly GridPerson[]; chosen?: string | null; onChoose?: (id: string) => void; label?: string }) {
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4" aria-label={p.label}>
      <AnimatePresence>
        {p.people.map((person) => {
          const chosen = p.chosen === person.id
          const inside = (
            <>
              <Avatar person={person} dim={person.dim ?? person.here === 'gone'} />
              <span className={cx('w-full truncate text-sm font-medium', person.dim && 'text-cream/45')}>{person.name}{person.agent && <Robot />}</span>
              {person.note && <span className="text-xs text-cream/60">{person.note}</span>}
            </>
          )
          const box = cx(
            'flex min-h-28 w-full flex-col items-center justify-center gap-1.5 rounded-2xl p-2 text-center transition',
            chosen ? 'bg-ember/20 ring-2 ring-ember' : 'bg-white/5 ring-1 ring-white/8',
          )
          return (
            <motion.li key={person.id} layout initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ type: 'spring', stiffness: 420, damping: 26 }}>
              {p.onChoose ? (
                <button type="button" aria-pressed={chosen} disabled={person.disabled} onClick={() => p.onChoose?.(person.id)} className={cx(box, 'active:scale-95 disabled:opacity-35 disabled:active:scale-100')}>
                  {inside}
                </button>
              ) : (
                <div className={box}>{inside}</div>
              )}
            </motion.li>
          )
        })}
      </AnimatePresence>
    </ul>
  )
}

/** A text field that stays above the keyboard, with a counter. */
export function TextAnswer(p: {
  label: string
  max: number
  send?: string
  start?: string
  placeholder?: string
  /** Sends on Enter. Without it the field only reports what's in it. */
  onSend?: (text: string) => void
  onChange?: (text: string) => void
  optional?: boolean
  /** Who can be tagged with @. Their faces are under the field, and a tap puts the name in. */
  people?: readonly Person[]
}) {
  const [text, setText] = useState(p.start ?? '')
  const field = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const change = (typed: string) => {
    const next = [...typed.replace(/\n/g, ' ')].slice(0, p.max).join('')
    setText(next)
    p.onChange?.(next.trim())
  }
  const left = p.max - [...text].length
  const empty = text.trim() === ''
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (!empty || p.optional) p.onSend?.(text.trim())
      }}
    >
      <label htmlFor={id} className="text-sm font-medium text-cream/70">
        {p.label}
      </label>
      <div className="relative">
        <textarea
          id={id}
          rows={2}
          value={text}
          placeholder={p.placeholder}
          enterKeyHint={p.onSend ? 'send' : 'done'}
          autoComplete="off"
          ref={field}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            if (p.onSend) e.currentTarget.form?.requestSubmit()
            else e.currentTarget.blur()
          }}
          // 16 px or more, or iPhones zoom in.
          className="w-full resize-none rounded-2xl bg-white/8 p-4 pr-14 text-lg text-cream ring-1 ring-white/10 outline-none placeholder:text-cream/35 focus:ring-2 focus:ring-ember"
        />
        <span className={cx('absolute right-4 bottom-4 text-sm tabular-nums', left <= 10 ? 'text-ember' : 'text-cream/40')}>{left}</span>
      </div>
      {p.people && (
        <TagRow
          text={text}
          max={p.max}
          people={p.people}
          onTag={(next) => {
            change(next)
            field.current?.focus()
          }}
        />
      )}
      {p.onSend && (
        <Button type="submit" disabled={empty && !p.optional}>
          {p.send}
        </Button>
      )}
    </form>
  )
}

/** The faces under a text field. While a name is being typed after an @, only those that fit. */
function TagRow(p: { text: string; max: number; people: readonly Person[]; onTag: (text: string) => void }) {
  const at = p.text.lastIndexOf('@')
  const begun = at < 0 ? '' : p.text.slice(at + 1).toLowerCase()
  const fits = at < 0 ? [] : p.people.filter((x) => x.name.toLowerCase().startsWith(begun))
  const before = fits.length ? p.text.slice(0, at) : p.text && !p.text.endsWith(' ') ? `${p.text} ` : p.text
  return (
    <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {(fits.length ? fits : p.people).map((x) => {
        const next = `${before}@${x.name} `
        return (
          <li key={x.id} className="shrink-0">
            <button
              type="button"
              disabled={[...next.trim()].length > p.max}
              // The keyboard stays open.
              onPointerDown={(e) => e.preventDefault()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => p.onTag(next)}
              className="flex min-h-11 items-center gap-2 rounded-full bg-white/8 py-1 pr-3 pl-1 text-sm font-medium active:scale-95 disabled:opacity-35"
            >
              <Avatar person={x} size="sm" />@{x.name}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** A text in which every "@name" of these people stands out. */
export function Tagged(p: { children: string; people: readonly Person[] }) {
  const names = p.people.map((x) => `@${x.name}`).sort((a, b) => b.length - a.length)
  const parts: ReactNode[] = []
  let plain = ''
  for (let i = 0; i < p.children.length; ) {
    const tag = p.children[i] === '@' ? names.find((n) => p.children.startsWith(n, i)) : undefined
    if (tag) {
      parts.push(plain, <span key={i} className="rounded-md bg-white/15 px-1 font-semibold">{tag}</span>)
      plain = ''
      i += tag.length
    } else plain += p.children[i++]
  }
  return <>{parts}{plain}</>
}

/** Shows what's under it only while a finger is on it. */
export function HoldToSee(p: { children: ReactNode; cover: ReactNode; label: string }) {
  const [open, setOpen] = useState(false)
  const hide = () => setOpen(false)
  useEffect(() => {
    addEventListener('blur', hide)
    document.addEventListener('visibilitychange', hide)
    return () => {
      removeEventListener('blur', hide)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [])
  return (
    <button
      type="button"
      aria-label={p.label}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        setOpen(true)
      }}
      onPointerUp={hide}
      onPointerCancel={hide}
      onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && setOpen(true)}
      onKeyUp={hide}
      onContextMenu={(e) => e.preventDefault()}
      className="grid min-h-36 w-full touch-none place-items-center rounded-3xl bg-white/6 p-5 text-center ring-1 ring-white/10 select-none [-webkit-touch-callout:none]"
    >
      {open ? p.children : p.cover}
    </button>
  )
}

/** Shows its children one after the other, and scrolls along. With reduced motion, all at once. */
export function OneByOne(p: { children: ReactNode[]; every?: number; className?: string }) {
  const still = useReducedMotion()
  const list = useRef<HTMLUListElement>(null)
  const every = p.every ?? 1.2
  const count = p.children.length
  useEffect(() => {
    if (still) return
    // The last one is usually the best one, and on a phone it's below the edge.
    // Twice for each: when it starts to unfold, and at its full height.
    const show = (i: number) => list.current?.children[i]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    const timers = Array.from({ length: count }, (_, i) => [50, 550].map((ms) => setTimeout(() => show(i), i * every * 1000 + ms))).flat()
    const stop = () => timers.forEach(clearTimeout)
    // Whoever scrolls wants to look at something else.
    const byHand = ['touchmove', 'wheel'] as const
    for (const e of byHand) addEventListener(e, stop, { passive: true, once: true })
    return () => {
      stop()
      for (const e of byHand) removeEventListener(e, stop)
    }
  }, [still, count, every])
  return (
    <ul ref={list} className={p.className ?? 'flex flex-col gap-2'}>
      {p.children.map((child, i) => (
        <motion.li
          // The list never changes its order while it's shown.
          key={i}
          className="scroll-mt-20 scroll-mb-6"
          initial={still ? false : { opacity: 0, rotateX: -80, y: 10 }}
          animate={{ opacity: 1, rotateX: 0, y: 0 }}
          transition={still ? { duration: 0 } : { delay: i * every, duration: 0.5, ease: 'backOut' }}
        >
          {child}
        </motion.li>
      ))}
    </ul>
  )
}

export type Row = { id: string; points: number; place: number; gained: { points: number; reason: string }[]; up: number }

export function Scoreboard(p: { rows: readonly Row[]; person: (id: string) => Person; me: string | null; reason?: (key: string) => string }) {
  return (
    <ol className="flex flex-col gap-1.5">
      {p.rows.map((row) => {
        const person = p.person(row.id)
        const gained = row.gained.reduce((n, g) => n + g.points, 0)
        const reasons = [...new Set(row.gained.map((g) => p.reason?.(g.reason) ?? ''))].filter(Boolean).join(', ')
        return (
          <motion.li key={row.id} layout transition={{ type: 'spring', stiffness: 300, damping: 30 }} className={cx('flex items-center gap-3 rounded-2xl px-3 py-2', row.id === p.me ? 'bg-ember/15 ring-1 ring-ember/40' : 'bg-white/5')}>
            <span className="w-6 text-center font-display text-lg text-cream/60 tabular-nums">{row.place}</span>
            <Avatar person={person} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{person.name}{person.agent && <Robot />}</span>
              {reasons && <span className="block truncate text-xs text-cream/55">{reasons}</span>}
            </span>
            {row.up !== 0 && <span className={cx('text-sm', row.up > 0 ? 'text-emerald-300' : 'text-cream/40')}>{row.up > 0 ? `▲${row.up}` : `▼${-row.up}`}</span>}
            {gained > 0 && <span className="font-semibold text-ember">+{gained}</span>}
            <span className="w-9 text-right font-display text-lg tabular-nums">{row.points}</span>
          </motion.li>
        )
      })}
    </ol>
  )
}

/** Who is still thinking. */
export function Waiting(p: { people: readonly Person[]; moved: readonly string[]; label: string }) {
  const missing = p.people.filter((x) => x.here !== 'gone' && !p.moved.includes(x.id))
  if (missing.length === 0) return null
  return (
    <div className="flex flex-col items-center gap-2">
      <p className="text-sm text-cream/60">{p.label}</p>
      <div className="flex flex-wrap justify-center gap-1.5">
        {missing.map((x) => (
          <Avatar key={x.id} person={x} size="sm" />
        ))}
      </div>
    </div>
  )
}

/** A sheet from the bottom, for menus. */
export function Sheet(p: { open: boolean; onClose: () => void; title: string; close: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (p.open && !d.open) d.showModal()
    if (!p.open && d.open) d.close()
  }, [p.open])
  return (
    <dialog
      ref={ref}
      onClose={p.onClose}
      onClick={(e) => e.target === ref.current && p.onClose()}
      className="m-0 mt-auto max-h-[85dvh] w-full max-w-full overflow-y-auto rounded-t-3xl bg-[#221c18] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-cream backdrop:bg-black/60 sm:mx-auto sm:mb-auto sm:max-w-md sm:rounded-3xl"
    >
      {p.open && (
        <>
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold">{p.title}</h2>
            <Button small kind="quiet" onClick={p.onClose}>
              {p.close}
            </Button>
          </div>
          {p.children}
        </>
      )}
    </dialog>
  )
}
