import type { PhoneView } from '@urcade/engine'
import { Avatar, Button, HostSays, Panel, Scoreboard, Title } from '@urcade/ui'
import { motion } from 'motion/react'
import { screens } from '../../../../games/screens.ts'
import { useLang } from '../browser.ts'
import type { Connection } from '../net/connection.ts'
import { personOf, useTexts } from './parts.tsx'

export function Results(p: { room: Connection; view: PhoneView }) {
  const t = useTexts()
  const lang = useLang()
  const { view } = p
  const results = view.results!
  const person = personOf(view)
  const text = screens[results.game]?.text
  const isHost = view.you !== null && view.you === view.host
  const top = results.board.filter((r) => r.place <= 3).slice(0, 3)
  const steps = [top[1], top[0], top[2]].filter((r) => r !== undefined)

  return (
    <>
      {results.say && <HostSays lang={view.lang}>{results.say}</HostSays>}
      {results.winners ? (
        <section className="flex flex-col items-center gap-4">
          <Title small={t.winners}>{text?.winners?.(results.view)[lang] ?? t.winners}</Title>
          <div className="flex flex-wrap justify-center gap-3">
            {results.winners.map((id) => (
              <div key={id} className="flex w-20 flex-col items-center gap-1">
                <Avatar person={person(id)} />
                <span className="w-full truncate text-center text-sm">{person(id).name}</span>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="flex items-end justify-center gap-2 pt-4" aria-label={t.results}>
          {steps.map((r) => (
            <motion.div key={r.id} initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: (4 - r.place) * 0.5, type: 'spring', stiffness: 200, damping: 18 }} className="flex w-28 flex-col items-center gap-2">
              <Avatar person={person(r.id)} size={r.place === 1 ? 'lg' : 'md'} />
              <span className="w-full truncate text-center font-semibold">{person(r.id).name}</span>
              <div className={`grid w-full place-items-center rounded-t-2xl font-display text-3xl font-bold ${r.place === 1 ? 'h-28 bg-ember text-night' : r.place === 2 ? 'h-20 bg-white/20' : 'h-14 bg-white/12'}`}>{r.points}</div>
            </motion.div>
          ))}
        </section>
      )}

      {results.awards.length > 0 && (
        <Panel className="flex flex-col gap-3">
          {results.awards.map((a) => (
            <div key={a.award + a.player} className="flex items-center gap-3">
              <Avatar person={person(a.player)} size="sm" />
              <span className="min-w-0">
                <span className="block text-sm text-ember">{text?.awards[a.award]?.[lang] ?? a.award}</span>
                <span className="block truncate font-medium">{person(a.player).name}</span>
              </span>
            </div>
          ))}
        </Panel>
      )}

      <section className="flex flex-col gap-3">
        <Title>{t.results}</Title>
        <Scoreboard rows={results.board.map((r) => ({ ...r, gained: [], up: 0 }))} person={person} me={view.you} />
      </section>
      <section className="flex flex-col gap-3">
        <Title>{t.evening}</Title>
        <Scoreboard
          rows={view.evening.map((e) => ({ ...e, up: 0, gained: results.evening[e.id] ? [{ points: results.evening[e.id]!, reason: '' }] : [] }))}
          person={person}
          me={view.you}
        />
      </section>

      {isHost && (
        <div className="sticky bottom-3 flex flex-col gap-2">
          <Button onClick={() => p.room.host({ do: 'start' })}>{t.again}</Button>
          <Button kind="quiet" onClick={() => p.room.host({ do: 'lobby' })}>{t.otherGame}</Button>
        </div>
      )}
    </>
  )
}
