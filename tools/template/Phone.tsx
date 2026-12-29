import { Choices, Hint, TextAnswer, Title, Waiting, type PhoneProps } from '@urcade/ui'
import type game from './game.ts'
import { words } from './text.ts'

type Props = PhoneProps<ReturnType<typeof game.view>>

/** One screen for each phase. Everything it shows comes from the game's `view`. */
export default function Phone(p: Props) {
  const { view, phase, me, moved, people, person, lang, roomLang, act } = p
  const t = words[lang]
  const done = me !== null && moved.includes(me)
  const round = t.round(view.round, view.rounds)

  if (phase === 'write') {
    return (
      <>
        <Title small={round}>{view.question}</Title>
        {p.may && !done && <TextAnswer key={p.phaseNo} label={t.yourAnswer} max={80} send={t.send} onSend={(text) => act('answer', { text })} />}
        {done && <Hint>{t.sent}: {view.mine}</Hint>}
        <Waiting people={people} moved={moved} label={t.waiting} />
      </>
    )
  }

  if (phase === 'vote') {
    return (
      <>
        <Title small={view.question}>{t.vote}</Title>
        <Choices
          lang={roomLang}
          chosen={view.vote === null ? null : String(view.vote)}
          choices={view.answers.map((a) => ({ id: String(a.id), label: a.text, note: a.mine ? t.yours : undefined, disabled: a.mine || done || !p.may }))}
          onChoose={(id) => act('vote', { id: Number(id) })}
        />
        {done && <Waiting people={people} moved={moved} label={t.waiting} />}
      </>
    )
  }

  const best = [...view.answers].sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0))
  return (
    <>
      <Title small={round}>{view.question}</Title>
      {best.length === 0 && <Hint>{t.nothing}</Hint>}
      <Choices lang={roomLang} choices={best.map((a) => ({ id: String(a.id), label: a.text, note: `${person(a.by!).name} · ${t.votes(a.votes ?? 0)}` }))} />
    </>
  )
}
