import type { PhoneView } from '@urcade/engine'
import { Button, Hint, Sheet, Title } from '@urcade/ui'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { screens } from '../../../../games/screens.ts'
import { go, inAppBrowser, realBrowserLink, useLang, useSound, useWakeLock } from '../browser.ts'
import type { RoomState } from '../net/connection.ts'
import { useCues } from '../useCues.ts'
import { useRoom, useSecondsLeft } from '../useRoom.ts'
import { Handover, HostMenu, SeatAi } from './HostMenu.tsx'
import { Join } from './Join.tsx'
import { Lobby } from './Lobby.tsx'
import { CopyLink, Invite, joinUrl, Page, Scan, useTexts } from './parts.tsx'
import { Play } from './Play.tsx'
import { Results } from './Results.tsx'

/** A code from the host's QR, `#seat=…`. Read once and taken out of the address. */
function takeClaim(): string | null {
  const code = /^#seat=([A-Z]{8})$/.exec(location.hash)?.[1] ?? null
  if (code) history.replaceState(null, '', location.pathname)
  return code
}

export function Room(p: { code: string }) {
  const t = useTexts()
  const { room, state, hello } = useRoom(p.code)
  const [claim] = useState(takeClaim)
  const [menu, setMenu] = useState(false)
  const [person, setPerson] = useState<string | null>(null)
  const { view, link } = state
  const [inviting, setInviting] = useState(false)
  const isHost = view !== null && view.you !== null && view.you === view.host
  const [sound, setSound] = useSound(isHost)
  useWakeLock(view !== null && view.you !== null)
  useCues(view, useSecondsLeft(state), sound)

  if (link === 'no-room') return <Goodbye title={t.noRoomTitle} hint={t.noRoomHint} />
  if (link === 'closed') return <Goodbye title={t.closedTitle} />
  if (link === 'removed') return <Goodbye title={t.removedTitle} />
  if (link === 'moved') return <Goodbye title={t.movedTitle} />
  if (link === 'replaced') {
    return (
      <Page center>
        <Title>{t.replacedTitle}</Title>
        <Hint>{t.replacedHint}</Hint>
        <Button onClick={() => room.takeOver()}>{t.continueHere}</Button>
      </Page>
    )
  }
  if (!view) return <Page center><Hint>{t.connecting}</Hint></Page>

  if (view.you === null) {
    return (
      <>
        <InApp />
        <Join room={room} view={view} refused={state.refused?.code ?? null} claimCode={claim} />
      </>
    )
  }

  const { url } = joinUrl(state.address, view.code)
  return (
    <>
      <Page top={<TopBar state={state} view={view} onInvite={() => setInviting(true)} sound={sound} onSound={setSound} {...(isHost ? { onMenu: () => setMenu(true) } : {})} />}>
        {view.status === 'lobby' && <Lobby room={room} view={view} address={state.address} waiting={state.waiting} games={hello?.games ?? []} onPerson={setPerson} />}
        {view.play && <Play room={room} view={view} />}
        {view.status === 'results' && <Results room={room} view={view} games={hello?.games ?? []} />}
      </Page>
      {isHost && <HostMenu room={room} view={view} open={menu} person={person} onPerson={setPerson} onClose={() => setMenu(false)} />}
      {isHost && <Handover room={room} view={view} state={state} />}
      {isHost && <SeatAi room={room} state={state} />}
      <Sheet open={inviting} onClose={() => setInviting(false)} title={t.shareTitle} close={t.close}>
        <div className="flex flex-col gap-4">
          <Hint>{t.shareHint}</Hint>
          <Scan url={url} label={`${t.scanToJoin}: ${url}`} waiting={state.waiting} />
          <p className="text-center font-display text-3xl font-semibold tracking-[0.25em]">{view.code}</p>
          <Invite url={url} />
        </div>
      </Sheet>
      <AnimatePresence>
        {view.status === 'paused' && !menu && person === null && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-10 grid place-items-center bg-night/85 p-6 backdrop-blur-sm">
            <div className="flex w-full max-w-sm flex-col gap-4">
              <Title>{t.paused}</Title>
              <Hint>{t.pausedHint}</Hint>
              {isHost && <Button onClick={() => room.host({ do: 'resume' })}>{t.resume}</Button>}
              {isHost && <Button kind="quiet" onClick={() => setMenu(true)}>{t.menu}</Button>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <Toast state={state} game={view.play?.game ?? null} />
    </>
  )
}

function TopBar(p: { state: RoomState; view: PhoneView; sound: boolean; onSound: (on: boolean) => void; onInvite: () => void; onMenu?: () => void }) {
  const t = useTexts()
  const lang = useLang()
  const left = useSecondsLeft(p.state)
  const offline = p.state.link !== 'open'
  const game = p.view.play?.game
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <span className="w-20 font-display text-xl font-semibold tabular-nums" role="timer" aria-live="off">
        {left !== null && (
          <span className={left <= 10 && p.view.play?.ticking ? 'text-ember' : 'text-cream/80'}>
            {left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : left}
          </span>
        )}
      </span>
      <span className="min-w-0 truncate text-center text-sm text-cream/50" aria-live="polite">
        {offline ? <span className="text-ember">{t.connecting}</span> : game ? (gameName(game, lang) ?? '') : ''}
      </span>
      <span className="flex min-w-20 shrink-0 items-center justify-end">
        <button type="button" aria-label={t.sound} aria-pressed={p.sound} onClick={() => p.onSound(!p.sound)} className="grid size-11 shrink-0 place-items-center rounded-xl text-lg">
          <span aria-hidden className={p.sound ? '' : 'opacity-40'}>{p.sound ? '🔔' : '🔕'}</span>
        </button>
        {(p.view.status !== 'lobby' || !p.onMenu) && (
          <button type="button" aria-label={t.share} onClick={p.onInvite} className="grid size-11 shrink-0 place-items-center rounded-xl text-cream/75">
            <svg viewBox="0 0 24 24" aria-hidden className="size-5 fill-current"><path d="M3 3h8v8H3zm2 2v4h4V5zm8-2h8v8h-8zm2 2v4h4V5zM3 13h8v8H3zm2 2v4h4v-4zm8-2h3v3h-3zm5 0h3v3h-3zm-3 3h3v3h-3zm-2 2h2v3h-2zm5 0h3v3h-3z" /></svg>
          </button>
        )}
        {p.onMenu && <button type="button" onClick={p.onMenu} className="min-h-11 rounded-xl px-2 font-medium text-cream/75">{t.menu}</button>}
      </span>
    </div>
  )
}

function gameName(id: string, lang: 'bg' | 'en'): string | undefined {
  return screens[id]?.text.name?.[lang]
}

/** The last refusal, for a moment. */
function Toast(p: { state: RoomState; game: string | null }) {
  const t = useTexts()
  const lang = useLang()
  const [shown, setShown] = useState<RoomState['refused']>(null)
  const { refused } = p.state
  useEffect(() => {
    if (!refused) return
    setShown(refused)
    const timer = setTimeout(() => setShown(null), 3500)
    return () => clearTimeout(timer)
  }, [refused])
  const own = shown && p.game ? screens[p.game]?.text.refused?.[shown.code]?.[lang] : undefined
  return (
    <AnimatePresence>
      {shown && (
        <motion.p key={shown.n} role="alert" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }} className="fixed inset-x-4 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-20 mx-auto max-w-sm rounded-2xl bg-cream p-4 text-center font-medium text-night shadow-2xl">
          {own ?? t.refused[shown.code] ?? t.refused.other}
        </motion.p>
      )}
    </AnimatePresence>
  )
}

function Goodbye(p: { title: string; hint?: string }) {
  const t = useTexts()
  return (
    <Page center>
      <Title>{p.title}</Title>
      {p.hint && <Hint>{p.hint}</Hint>}
      <Button onClick={() => go('/')}>{t.home}</Button>
    </Page>
  )
}

/** A hint for links opened inside a chat app. */
function InApp() {
  const t = useTexts()
  if (!inAppBrowser()) return null
  const link = realBrowserLink(location.href)
  return (
    <div className="flex flex-col items-center gap-3 bg-ember/15 p-4 text-center text-sm">
      <p>{t.inApp}</p>
      {link ? <a href={link} className="grid min-h-11 place-items-center rounded-xl bg-ember px-4 font-semibold text-night">{t.openBrowser}</a> : <CopyLink url={location.href} />}
    </div>
  )
}
