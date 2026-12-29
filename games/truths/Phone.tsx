import { Avatar, Button, Choices, Hint, Panel, TextAnswer, Title, Waiting, type PhoneProps } from '@urcade/ui'
import { useState } from 'react'
import type game from './game.ts'
import { words } from './text.ts'

type Props = PhoneProps<ReturnType<typeof game.view>>

export default function Phone(p: Props) {
  switch (p.phase) {
    case 'write':
      return <Write key={p.phaseNo} {...p} />
    case 'guess':
      return <Guess key={p.phaseNo} {...p} />
    case 'reveal':
      return <Reveal {...p} />
    default:
      return null
  }
}

const hasMoved = (p: Props) => p.me !== null && p.moved.includes(p.me)

function Write(p: Props) {
  const t = words[p.lang]
  const [truthOne, setTruthOne] = useState('')
  const [truthTwo, setTruthTwo] = useState('')
  const [lie, setLie] = useState('')
  const ready = truthOne !== '' && truthTwo !== '' && lie !== ''
  if (!p.may || hasMoved(p)) {
    return (
      <>
        <Title>{t.sent}</Title>
        {p.view.mine && (
          <Panel>
            <ul className="flex flex-col gap-2 text-lg break-words">
              <li lang={p.roomLang}>{p.view.mine.truths[0]}</li>
              <li lang={p.roomLang}>{p.view.mine.truths[1]}</li>
              <li lang={p.roomLang}>{p.view.mine.lie}</li>
            </ul>
          </Panel>
        )}
        <Waiting people={p.people} moved={p.moved} label={t.waiting} />
      </>
    )
  }
  return (
    <>
      <Title>{t.writeTitle}</Title>
      <TextAnswer label={t.truthOne} max={90} placeholder={t.truthOneExample} onChange={setTruthOne} />
      <TextAnswer label={t.truthTwo} max={90} placeholder={t.truthTwoExample} onChange={setTruthTwo} />
      <TextAnswer label={t.lie} max={90} placeholder={t.lieExample} onChange={setLie} />
      <Button disabled={!ready} onClick={() => p.act('statements', { truths: [truthOne, truthTwo], lie })}>{t.send}</Button>
    </>
  )
}

function Guess(p: Props) {
  const t = words[p.lang]
  const isAuthor = p.me !== null && p.view.author === p.me
  if (isAuthor) {
    return (
      <>
        <Title small={t.round(p.view.round, p.view.rounds)}>{t.defend}</Title>
        {/* Which one is the lie isn't on the screen: the person next to you is looking. */}
        <Hint>{t.defendHint}</Hint>
        <Choices
          lang={p.roomLang}
          choices={p.view.statements.map((s) => ({ id: String(s.id), label: s.text }))}
        />
      </>
    )
  }
  const author = p.view.author ? p.person(p.view.author) : null
  return (
    <>
      <Title small={t.round(p.view.round, p.view.rounds)}>{t.whichLie}</Title>
      {author && (
        <div className="flex items-center justify-center gap-3">
          <Avatar person={author} />
          <span className="font-semibold">{author.name}</span>
        </div>
      )}
      <Choices
        lang={p.roomLang}
        chosen={p.view.pick === null ? null : String(p.view.pick)}
        choices={p.view.statements.map((s) => ({ id: String(s.id), label: s.text }))}
        onChoose={(id) => p.act('guess', { id: Number(id) })}
      />
      {hasMoved(p) && <Waiting people={p.people} moved={p.moved} label={t.waiting} />}
    </>
  )
}

function Reveal(p: Props) {
  const t = words[p.lang]
  const picks = p.view.picks ?? {}
  const author = p.view.author ? p.person(p.view.author) : null
  return (
    <>
      <Title small={t.round(p.view.round, p.view.rounds)}>{t.revealTitle}</Title>
      {author && (
        <div className="flex items-center justify-center gap-3">
          <Avatar person={author} />
          <span className="font-semibold">{author.name}</span>
        </div>
      )}
      <Choices
        lang={p.roomLang}
        choices={p.view.statements.map((s) => {
          const pickers = Object.entries(picks)
            .filter(([, pick]) => pick === s.id)
            .map(([id]) => p.person(id).name)
          return {
            id: String(s.id),
            label: s.text,
            mark: s.id === p.view.lie ? ('right' as const) : undefined,
            note: pickers.length > 0 ? t.pickedBy(pickers.join(', ')) : t.nobodyPicked,
          }
        })}
      />
    </>
  )
}
