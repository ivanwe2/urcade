import type { PhoneView } from '@urcade/engine'
import { Avatar } from '@urcade/ui'
import { screens } from '../../../../games/screens.ts'
import type { GameInfo } from '../api.ts'
import { useLang } from '../browser.ts'
import type { Connection } from '../net/connection.ts'
import { useTexts } from './parts.tsx'

/** The games there are, with the faces of those who'd like each one. The host picks, everyone else wishes. */
export function GameCards(p: { games: readonly GameInfo[]; view: PhoneView; room: Connection; onPick: (game: string) => void; short?: boolean }) {
  const t = useTexts()
  const lang = useLang()
  const { view } = p
  const isHost = view.you !== null && view.you === view.host
  const people = view.people.filter((x) => x.here !== 'gone')
  const mine = view.people.find((x) => x.id === view.you)?.wish ?? null

  return (
    <div className="flex flex-col gap-3">
      {p.games.map((g) => {
        const on = isHost ? !p.short && view.chosen?.game === g.id : mine === g.id
        const fans = people.filter((x) => x.wish === g.id)
        const fits = people.length >= g.players[0] && people.length <= g.players[1]
        return (
          <button
            key={g.id}
            type="button"
            aria-pressed={on}
            onClick={() => (isHost ? !on && p.onPick(g.id) : p.room.wish(on ? null : g.id))}
            className={`rounded-3xl p-4 text-left transition active:scale-[0.98] ${on ? 'bg-ember/20 ring-2 ring-ember' : 'bg-white/6 ring-1 ring-white/8'}`}
          >
            <span className="block font-display text-lg font-semibold">{g.name[lang]}</span>
            {!p.short && <span className="block text-sm text-cream/75">{screens[g.id]?.text.about[lang]}</span>}
            <span className={`mt-1 block text-xs ${fits ? 'text-cream/50' : 'text-ember'}`}>{t.needPeople(...g.players)}</span>
            {fans.length > 0 && (
              <span role="img" aria-label={t.wishedBy(fans.map((x) => x.name).join(', '))} className="mt-3 flex flex-wrap gap-1.5">
                {fans.map((x) => <Avatar key={x.id} person={x} size="sm" />)}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
