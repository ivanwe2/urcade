import type { PhoneView } from '@urcade/engine'
import { Button, Hint, PlayerGrid, Sheet } from '@urcade/ui'
import { useState } from 'react'
import type { Connection, RoomState } from '../net/connection.ts'
import { joinUrl, Qr, useTexts } from './parts.tsx'

/** What the host can do besides playing. */
export function HostMenu(p: { room: Connection; view: PhoneView; open: boolean; person: string | null; onPerson: (id: string | null) => void; onClose: () => void }) {
  const t = useTexts()
  const [sure, setSure] = useState<string | null>(null)
  const { view, room } = p
  const person = view.people.find((x) => x.id === p.person)
  const close = () => {
    setSure(null)
    p.onPerson(null)
    p.onClose()
  }
  const between = view.status === 'lobby' || view.status === 'results'
  const act = (command: Parameters<Connection['host']>[0]) => {
    room.host(command)
    close()
  }

  return (
    <Sheet open={p.open || person !== undefined} onClose={close} title={person?.name ?? t.menu} close={t.close}>
      {person ? (
        <div className="flex flex-col gap-3">
          <Button kind="quiet" onClick={() => { room.askHandover(person.id); close() }}>{t.handover}</Button>
          {person.id !== view.you && (
            <Button kind="danger" onClick={() => (sure === 'remove' ? act({ do: 'remove', seat: person.id }) : setSure('remove'))}>
              {sure === 'remove' ? t.removeSure(person.name) : t.remove}
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {view.status === 'playing' && <Button onClick={() => act({ do: 'pause' })}>{t.pause}</Button>}
          {view.status === 'paused' && <Button onClick={() => act({ do: 'resume' })}>{t.resume}</Button>}
          {view.status === 'playing' && <Button kind="quiet" onClick={() => act({ do: 'skip', no: view.play?.phaseNo })}>{t.skip}</Button>}
          {!between && (
            <Button kind="danger" onClick={() => (sure === 'end' ? act({ do: 'end' }) : setSure('end'))}>
              {sure === 'end' ? t.endGameSure : t.endGame}
            </Button>
          )}
          <Button kind="quiet" onClick={() => act({ do: 'lock', on: !view.locked })}>{view.locked ? t.unlock : t.lock}</Button>
          {between && (
            <div className="flex items-center justify-between gap-3 py-1">
              <span className="text-cream/70">{t.roomLang}</span>
              <span className="flex gap-1.5">
                {(['bg', 'en'] as const).map((l) => (
                  <button key={l} type="button" aria-pressed={view.lang === l} onClick={() => room.host({ do: 'lang', lang: l })} className={`min-h-11 rounded-xl px-4 font-medium ${view.lang === l ? 'bg-ember text-night' : 'bg-white/8'}`}>
                    {l === 'bg' ? 'Български' : 'English'}
                  </button>
                ))}
              </span>
            </div>
          )}
          <Hint>{t.seatMenu}</Hint>
          <PlayerGrid people={view.people.filter((x) => x.here !== 'gone' || view.play).map((x) => ({ ...x, dim: x.here !== 'yes' }))} onChoose={p.onPerson} />
        </div>
      )}
    </Sheet>
  )
}

/** The one-time code for a new phone, big enough to scan across a table. */
export function Handover(p: { room: Connection; view: PhoneView; state: RoomState }) {
  const t = useTexts()
  const h = p.state.handover
  const name = p.view.people.find((x) => x.id === h?.seat)?.name ?? ''
  return (
    <Sheet open={h !== null} onClose={() => p.room.closeHandover()} title={t.handover} close={t.close}>
      {h && (
        <div className="flex flex-col gap-4">
          <Hint>{t.handoverHint(name)}</Hint>
          {/* After the #, so the code never reaches a server log. */}
          <Qr text={`${joinUrl(p.state.address, p.view.code).url}#seat=${h.code}`} label={t.handover} />
          <p className="text-center font-display text-2xl tracking-[0.2em]">{h.code}</p>
        </div>
      )}
    </Sheet>
  )
}
