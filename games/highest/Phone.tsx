import { Hint, Title, Waiting, type PhoneProps } from '@urcade/ui'
import type game from './game.ts'

const words = {
  en: { pick: 'Pick a number', round: (a: number, b: number) => `Round ${a} of ${b}`, waiting: 'Still waiting for', nobody: 'Nobody gets a point', wins: (n: string) => `${n} gets a point` },
  bg: { pick: 'Избери число', round: (a: number, b: number) => `Рунд ${a} от ${b}`, waiting: 'Чакаме още', nobody: 'Никой не взима точка', wins: (n: string) => `Точка за ${n}` },
}

export default function Phone({ view, phase, may, moved, me, people, person, lang, act }: PhoneProps<ReturnType<typeof game.view>>) {
  const t = words[lang]
  if (phase === 'reveal') return <Title small={t.round(view.round, view.rounds)}>{view.winner ? t.wins(person(view.winner).name) : t.nobody}</Title>
  const done = me !== null && moved.includes(me)
  return (
    <>
      <Title small={t.round(view.round, view.rounds)}>{t.pick}</Title>
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" disabled={!may || done} aria-pressed={view.mine === n} onClick={() => act('pick', { n })} className={`grid aspect-square place-items-center rounded-2xl font-display text-2xl font-semibold transition active:scale-90 ${view.mine === n ? 'bg-ember text-night' : 'bg-white/8 disabled:opacity-40'}`}>
            {n}
          </button>
        ))}
      </div>
      {done ? <Waiting people={people} moved={moved} label={t.waiting} /> : <Hint>1–10</Hint>}
    </>
  )
}
