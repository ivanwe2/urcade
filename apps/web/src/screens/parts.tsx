import type { PhoneView } from '@urcade/engine'
import type { Person } from '@urcade/ui'
import { Button, Hint } from '@urcade/ui'
import { create } from 'qrcode'
import { useMemo, useState, type ReactNode } from 'react'
import { copy, setLang, useLang } from '../browser.ts'
import { texts } from '../text.ts'

export const useTexts = () => texts[useLang()]

export function Page(p: { children: ReactNode; top?: ReactNode; center?: boolean }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      {p.top}
      <main className={`flex flex-1 flex-col gap-5 ${p.center ? 'justify-center' : 'pt-4'}`}>{p.children}</main>
    </div>
  )
}

export function LangSwitch() {
  const lang = useLang()
  return (
    <button type="button" onClick={() => setLang(lang === 'bg' ? 'en' : 'bg')} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-cream/70" lang={lang === 'bg' ? 'en' : 'bg'}>
      {lang === 'bg' ? 'English' : 'Български'}
    </button>
  )
}

/** Drawn as one path, so it needs no inline styles and stays sharp. */
export function Qr(p: { text: string; label: string }) {
  const { size, path } = useMemo(() => {
    const { modules } = create(p.text, { errorCorrectionLevel: 'M' })
    let d = ''
    for (let y = 0; y < modules.size; y++) for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) d += `M${x} ${y}h1v1h-1z`
    return { size: modules.size, path: d }
  }, [p.text])
  return (
    <svg viewBox={`-3 -3 ${size + 6} ${size + 6}`} role="img" aria-label={p.label} shapeRendering="crispEdges" className="mx-auto w-full max-w-64 rounded-3xl bg-cream">
      <path d={path} fill="#14110f" />
    </svg>
  )
}

export function CopyLink(p: { url: string; label?: string }) {
  const t = useTexts()
  const [done, setDone] = useState(false)
  return (
    <Button
      small
      kind="quiet"
      onClick={async () => {
        setDone(await copy(p.url))
        setTimeout(() => setDone(false), 2000)
      }}
    >
      {done ? t.copied : (p.label ?? t.copyLink)}
    </Button>
  )
}

/** The phone's own share menu, where it has one. That's how a link gets into a group chat in two taps. */
export function Invite(p: { url: string }) {
  const t = useTexts()
  const canShare = typeof navigator.share === 'function'
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {canShare && (
        <Button small onClick={() => void navigator.share({ title: 'Urcade', text: t.shareText, url: p.url }).catch(() => {})}>
          {t.send}
        </Button>
      )}
      <CopyLink url={p.url} />
    </div>
  )
}

/** Everyone in the room by seat, also those who are gone. */
export function personOf(view: PhoneView): (id: string) => Person {
  return (id) => {
    const p = view.people.find((x) => x.id === id)
    return p ? { id: p.id, name: p.name, avatar: p.avatar, here: p.here, agent: p.agent } : { id, name: '?', avatar: '', here: 'gone' }
  }
}

/** The address other phones can use. This page's own one is no good when it's only this computer. */
export function joinUrl(address: string | null, code: string): { url: string; onlyHere: boolean } {
  const base = address ?? location.origin
  return { url: `${base}/r/${code}`, onlyHere: isHere(base) }
}

/** An address of this very computer, which on a phone would mean the phone. */
export const isHere = (url: string) => /^https?:\/\/(localhost|127\.|\[::1\])/.test(url)

/** A code to scan. As long as it would lead other phones nowhere, there is none. */
export function Scan(p: { url: string; label: string; waiting: boolean }) {
  const t = useTexts()
  if (!isHere(p.url)) return <Qr text={p.url} label={p.label} />
  return (
    <div role="status" className="rounded-3xl bg-white/6 px-5 py-8 text-center">
      <Hint>{p.waiting ? `${t.addressSoon} ${t.qrSoon}` : t.onlyHere}</Hint>
    </div>
  )
}

export function Row(p: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <span className="min-w-0 truncate font-medium">{p.label}</span>
      {p.children}
    </div>
  )
}

/** The switch is small, the area around it that takes a tap isn't. */
export function Toggle(p: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={p.on} aria-label={p.label} onClick={() => p.onChange(!p.on)} className={`relative h-8 w-14 shrink-0 after:absolute after:-inset-2 after:content-[''] rounded-full transition ${p.on ? 'bg-ember' : 'bg-white/15'}`}>
      <span className={`absolute top-1 left-1 size-6 rounded-full bg-cream transition ${p.on ? 'translate-x-6' : ''}`} />
    </button>
  )
}
