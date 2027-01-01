import { Avatar, Button, Hint, OneByOne, Panel, Tagged, TextAnswer, Title, Waiting, type PhoneProps } from '@urcade/ui'
import { motion } from 'motion/react'
import { useState } from 'react'
import type game from './game.ts'
import { text, words } from './text.ts'

type Props = PhoneProps<ReturnType<typeof game.view>>

export default function Phone(p: Props) {
  // A new key for every phase, so nothing typed or chosen is left from the last one.
  switch (p.phase) {
    case 'prepare': return <Prepare key={p.phaseNo} {...p} />
    case 'mix': return <Mix {...p} />
    case 'write': return <Write key={p.phaseNo} {...p} />
    case 'vote': return <Vote key={p.phaseNo} {...p} />
    case 'reveal': return <Reveal key={p.phaseNo} {...p} />
    case 'toofew': return <Title small={words[p.lang].round(p.view.round, p.view.rounds)}>{words[p.lang].tooFew}</Title>
    default: return null
  }
}

/** Who can be tagged. */
const here = (p: Props) => p.people.filter((x) => x.here !== 'gone')
const hasMoved = (p: Props) => p.me !== null && p.moved.includes(p.me)

function Prepare(p: Props) {
  const t = words[p.lang]
  const [question, setQuestion] = useState('')
  const [topic, setTopic] = useState('')
  if (!p.may || hasMoved(p)) {
    return (
      <>
        <Title>{hasMoved(p) ? t.sent : t.writeQuestion}</Title>
        {p.view.draft?.question && <Panel><p className="text-center text-lg"><Tagged people={p.people}>{p.view.draft.question}</Tagged></p></Panel>}
        <Waiting people={p.people} moved={p.moved} label={t.waiting} />
      </>
    )
  }
  return (
    <>
      <Title>{t.writeQuestion}</Title>
      <Hint>{t.writeHint}</Hint>
      <TextAnswer label={t.question} max={120} placeholder={t.questionExample} people={here(p)} onChange={setQuestion} />
      <TextAnswer label={t.topic} max={60} placeholder={t.topicExample} onChange={setTopic} />
      <Button kind={question ? 'main' : 'quiet'} onClick={() => p.act('question', { question, topic })}>{question || topic ? t.send : t.skip}</Button>
    </>
  )
}

function Mix(p: Props) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6">
      <motion.span aria-hidden animate={{ rotate: [0, -8, 8, 0], y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 1.6 }} className="text-7xl">🤖</motion.span>
      <Title>{words[p.lang].mixing}</Title>
      <ul className="flex flex-col gap-2 text-center text-cream/80">
        {text.rules[p.lang].map((line) => <li key={line}>{line}</li>)}
      </ul>
    </div>
  )
}

function Question(p: Props) {
  const t = words[p.lang]
  const { question, round, rounds } = p.view
  const who = question!.by ? t.askedBy(p.person(question!.by).name) : question!.fromBot ? t.fromBot : t.fromPerson
  return (
    <div lang={p.roomLang}>
      <Title small={`${t.round(round, rounds)} · ${who}`}><Tagged people={p.people}>{question!.text}</Tagged></Title>
    </div>
  )
}

function Write(p: Props) {
  const t = words[p.lang]
  return (
    <>
      <Question {...p} />
      {p.may && !p.view.mine ? (
        <>
          <TextAnswer label={t.yourAnswer} max={80} send={t.send} people={here(p)} onSend={(text) => p.act('answer', { text })} />
          <Hint>{t.hint}</Hint>
        </>
      ) : (
        <>
          {p.view.mine && <Panel><p className="text-center text-lg"><Tagged people={p.people}>{p.view.mine}</Tagged></p></Panel>}
          <Waiting people={p.people} moved={p.moved} label={t.waiting} />
        </>
      )}
    </>
  )
}

function Vote(p: Props) {
  const t = words[p.lang]
  const [bot, setBot] = useState<number | null>(null)
  const voted = p.view.vote
  const voting = p.may && !voted
  const chosen = voted?.bot ?? bot
  return (
    <>
      <Question {...p} />
      <p className="text-center font-semibold text-ember" aria-live="polite">{voted ? t.voted : !voting ? '' : bot === null ? t.whichBot : t.whichBest}</p>
      <ul className="flex flex-col gap-2" lang={p.roomLang}>
        {p.view.answers.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              disabled={!voting || a.mine}
              onClick={() => (bot === null ? setBot(a.id) : p.act('vote', { bot, favourite: a.id }))}
              className={`flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-lg transition active:scale-[0.98] ${chosen === a.id ? 'bg-ember/20 ring-2 ring-ember' : 'bg-white/8'} ${a.mine ? 'opacity-50' : ''}`}
            >
              <span className="min-w-0 flex-1 break-words"><Tagged people={p.people}>{a.text}</Tagged></span>
              {a.mine && <span className="text-sm text-cream/60">{t.yours}</span>}
              {chosen === a.id && <span aria-hidden>🤖</span>}
              {voted && voted.favourite === a.id && <span aria-hidden>❤️</span>}
            </button>
          </li>
        ))}
      </ul>
      {voting && bot !== null && (
        <div className="grid grid-cols-2 gap-2">
          <Button kind="quiet" onClick={() => setBot(null)}>{t.back}</Button>
          <Button kind="quiet" onClick={() => p.act('vote', { bot, favourite: null })}>{t.noFavourite}</Button>
        </div>
      )}
      {!voting && <Waiting people={p.people} moved={p.moved} label={t.waiting} />}
    </>
  )
}

function Reveal(p: Props) {
  const t = words[p.lang]
  const { reveal, answers } = p.view
  if (!reveal) return null
  const votes = Object.entries(reveal.votes)
  // The bot's answer turns over last.
  const order = [...answers.filter((a) => a.id !== reveal.bot), ...answers.filter((a) => a.id === reveal.bot)]
  return (
    <>
      <Question {...p} />
      <OneByOne every={1.4}>
        {order.map((a) => {
          const isBot = a.id === reveal.bot
          const author = reveal.authors[a.id]
          const suspectedBy = votes.filter(([, v]) => v.bot === a.id).map(([id]) => id)
          const lovedBy = votes.filter(([, v]) => v.favourite === a.id).length
          return (
            <div key={a.id} className={`rounded-2xl p-4 ${isBot ? 'bg-ember text-night' : 'bg-white/8'}`}>
              <p className="text-lg break-words" lang={p.roomLang}><Tagged people={p.people}>{a.text}</Tagged></p>
              <div className="mt-2 flex items-center gap-2 text-sm">
                {isBot ? <span aria-hidden className="text-xl">🤖</span> : <Avatar person={p.person(author!)} size="sm" />}
                <span className="min-w-0 flex-1 truncate font-semibold">{isBot ? t.theBot : p.person(author!).name}</span>
                {lovedBy > 0 && <span>❤️ {lovedBy}</span>}
                {suspectedBy.length > 0 && (
                  <span className="flex items-center">
                    <span aria-hidden className="mr-1">🔎</span>
                    {suspectedBy.slice(0, 5).map((id, i) => <span key={id} className={i ? '-ml-2' : ''}><Avatar person={p.person(id)} size="sm" /></span>)}
                    {suspectedBy.length > 5 && <span className="ml-1">+{suspectedBy.length - 5}</span>}
                  </span>
                )}
              </div>
              {isBot && <p className="mt-2 text-sm font-medium">{t.caught(suspectedBy.length)}</p>}
            </div>
          )
        })}
      </OneByOne>
    </>
  )
}
