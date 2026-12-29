import { avatarIds, avatars, Avatar, Button, Hint, Panel, Title, type AvatarId } from '@urcade/ui'
import { useState } from 'react'
import type { PhoneView } from '@urcade/engine'
import { read, write } from '../browser.ts'
import type { Connection } from '../net/connection.ts'
import { LangSwitch, Page, useTexts } from './parts.tsx'

const randomAvatar = () => avatarIds[Math.floor(Math.random() * avatarIds.length)]!

/** A name and a character. A phone that has played before only taps once. */
export function Join(p: { room: Connection; view: PhoneView; refused: string | null; claimCode: string | null }) {
  const t = useTexts()
  const known = read('name')
  const saved = read('avatar')
  const [name, setName] = useState(known ?? '')
  const [avatar, setAvatar] = useState<AvatarId>(saved && saved in avatars ? (saved as AvatarId) : randomAvatar)
  const [quick, setQuick] = useState(known !== null)
  const [claiming, setClaiming] = useState(p.claimCode !== null)
  const [code, setCode] = useState(p.claimCode ?? '')
  const running = p.view.status === 'playing' || p.view.status === 'paused'

  const join = () => {
    write('name', name.trim())
    write('avatar', avatar)
    p.room.join(name, avatar)
  }
  const top = (
    <div className="flex items-center justify-between">
      <span className="font-display text-lg tracking-widest text-cream/60">{p.view.code}</span>
      <LangSwitch />
    </div>
  )
  const trouble = p.refused && <p role="alert" className="rounded-2xl bg-rose-500/15 p-4 text-center text-rose-100">{t.refused[p.refused] ?? t.refused.other}</p>

  if (claiming) {
    return (
      <Page center top={top}>
        <Title>{t.codeFromHost}</Title>
        {trouble}
        <input
          aria-label={t.codeFromHost}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8))}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="rounded-2xl bg-white/8 p-4 text-center font-display text-2xl tracking-[0.2em] ring-1 ring-white/10 outline-none focus:ring-2 focus:ring-ember"
        />
        <Button disabled={code.length !== 8} onClick={() => p.room.claim(code)}>{t.useCode}</Button>
        <Button kind="quiet" onClick={() => setClaiming(false)}>{t.close}</Button>
      </Page>
    )
  }

  return (
    <Page center={quick} top={top}>
      {running && <Hint>{t.watching}</Hint>}
      {trouble}
      {quick && known && !p.refused ? (
        <>
          <div className="flex flex-col items-center gap-3">
            <Avatar person={{ id: 'p0', avatar }} size="lg" />
            <Title>{known}</Title>
          </div>
          <Button onClick={join}>{t.sitDownAs(known)}</Button>
          <Button kind="quiet" onClick={() => setQuick(false)}>{t.change}</Button>
        </>
      ) : (
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim()) join()
          }}
        >
          <div className="flex flex-col gap-2">
            <label htmlFor="name" className="text-center font-display text-xl font-semibold">{t.yourName}</label>
            <input
              id="name"
              value={name}
              onChange={(e) => setName([...e.target.value].slice(0, 14).join(''))}
              autoComplete="nickname"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
              className="rounded-2xl bg-white/8 p-4 text-center text-2xl font-semibold ring-1 ring-white/10 outline-none focus:ring-2 focus:ring-ember"
            />
          </div>
          <Panel>
            <p className="mb-3 text-center text-sm text-cream/70">{t.pickAvatar}</p>
            <div className="grid grid-cols-6 gap-1.5">
              {avatarIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-label={id}
                  aria-pressed={avatar === id}
                  onClick={() => setAvatar(id)}
                  className={`grid aspect-square min-h-11 place-items-center rounded-2xl text-3xl transition active:scale-90 ${avatar === id ? 'bg-ember/25 ring-2 ring-ember' : 'bg-white/5'}`}
                >
                  {avatars[id]}
                </button>
              ))}
            </div>
          </Panel>
          <Button type="submit" disabled={!name.trim()}>{t.sitDown}</Button>
        </form>
      )}
      <button type="button" onClick={() => setClaiming(true)} className="min-h-11 text-sm text-cream/50 underline underline-offset-4">{t.haveCode}</button>
    </Page>
  )
}
