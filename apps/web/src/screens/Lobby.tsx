import type { PhoneView } from '@urcade/engine'
import { Button, Hint, Panel, PlayerGrid, Title } from '@urcade/ui'
import { screens } from '../../../../games/screens.ts'
import type { GameInfo } from '../api.ts'
import { useLang } from '../browser.ts'
import type { Connection } from '../net/connection.ts'
import { GameCards } from './GameCards.tsx'
import { Invite, joinUrl, Scan, useTexts } from './parts.tsx'

export function Lobby(p: { room: Connection; view: PhoneView; address: string | null; waiting: boolean; games: readonly GameInfo[]; onPerson: (id: string) => void }) {
  const t = useTexts()
  const lang = useLang()
  const { view } = p
  const isHost = view.you !== null && view.you === view.host
  const host = view.people.find((x) => x.id === view.host)
  const { url, onlyHere } = joinUrl(p.address, view.code)
  const people = view.people.filter((x) => x.here !== 'gone')
  const chosen = p.games.find((g) => g.id === view.chosen?.game)

  // The host's phone gets passed around for others to scan. A guest is in already.
  const invitation = (
    <div className="flex flex-col gap-3">
      <Title small={t.scanToJoin}>
        <span className="tracking-[0.25em]">{view.code}</span>
      </Title>
      <Scan url={url} label={`${t.scanToJoin}: ${url}`} waiting={p.waiting} />
      {!(onlyHere && p.waiting) && <Invite url={url} />}
    </div>
  )

  return (
    <>
      {isHost && invitation}

      {view.broke && <p role="alert" className="rounded-2xl bg-rose-500/15 p-4 text-center">{t.gameBroke}</p>}

      <section aria-label={t.people(people.length)}>
        <p className="mb-2 text-center text-sm text-cream/60">{t.people(people.length)}</p>
        <PlayerGrid people={people.map((x) => ({ ...x, dim: x.here !== 'yes' }))} {...(isHost ? { onChoose: p.onPerson } : {})} />
      </section>

      {isHost ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-center font-display text-lg font-semibold">{t.pickGame}</h2>
          <GameCards games={p.games} view={view} room={p.room} onPick={(game) => p.room.host({ do: 'choose', game })} />
          {chosen && view.chosen && Object.keys(chosen.options).length > 0 && (
            <Panel className="flex flex-col gap-4">
              {Object.entries(chosen.options).map(([id, option]) => (
                <fieldset key={id}>
                  <legend className="mb-1.5 text-sm text-cream/60">{option.name[lang]}</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(option.values).map(([value, label]) => {
                      const on = view.chosen!.options[id] === value
                      return (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={on}
                          onClick={() => p.room.host({ do: 'choose', game: chosen.id, options: { ...view.chosen!.options, [id]: value } })}
                          className={`min-h-11 rounded-xl px-3 text-sm font-medium ${on ? 'bg-ember text-night' : 'bg-white/8'}`}
                        >
                          {label[lang]}
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
              ))}
            </Panel>
          )}
          {chosen && (
            <div className="sticky bottom-0 -mx-4 bg-linear-to-t from-night via-night/90 to-transparent px-4 pt-6 pb-3">
              <Button disabled={people.length < chosen.players[0] || people.length > chosen.players[1]} onClick={() => p.room.host({ do: 'start' })}>
                {people.length < chosen.players[0] || people.length > chosen.players[1] ? t.needPeople(...chosen.players) : t.start}
              </Button>
            </div>
          )}
        </section>
      ) : (
        <section className="flex flex-col gap-5">
          {chosen && (
            <Panel className="flex flex-col gap-3">
              <Title small={t.next}>{chosen.name[lang]}</Title>
              <ul className="flex flex-col gap-2 text-cream/85">
                {screens[chosen.id]?.text.rules[lang].map((line) => <li key={line}>{line}</li>)}
              </ul>
            </Panel>
          )}
          <div>
            <h2 className="text-center font-display text-lg font-semibold">{t.wishTitle}</h2>
            <Hint>{t.wishHint(host?.name ?? '…')}</Hint>
          </div>
          <GameCards games={p.games} view={view} room={p.room} onPick={() => {}} />
        </section>
      )}

      {!isHost && invitation}
    </>
  )
}
