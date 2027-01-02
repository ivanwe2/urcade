import { Avatar, Button, Choices, Hint, NumberPad, Panel, Title, type Choice, type Person, type PhoneProps } from '@urcade/ui'
import { motion } from 'motion/react'
import { useState, type ReactNode } from 'react'
import type game from './game.ts'
import { photoUrl } from './photos.ts'
import { teams as names, topicNames, words } from './text.ts'

type Props = PhoneProps<ReturnType<typeof game.view>>

/** The questions are in Bulgarian, whatever the room speaks. */
const QUESTIONS = 'bg'

export default function Phone(p: Props) {
  switch (p.phase) {
    case 'teams':
      return <Pick {...p} />
    case 'stage':
      return <Stage {...p} />
    case 'topic':
      return <Topic {...p} />
    case 'ask':
      return <Ask {...p} />
    case 'guess':
      return <Guess key={p.phaseNo} {...p} />
    case 'bet':
      return <Bet {...p} />
    default:
      return p.view.level === null ? <NumberReveal {...p} /> : <Reveal {...p} />
  }
}

const number = (n: number) => new Intl.NumberFormat('bg').format(n)
const colours = ['bg-sky-400/10 ring-sky-300/40', 'bg-rose-400/10 ring-rose-300/40', 'bg-emerald-400/10 ring-emerald-300/40', 'bg-violet-400/10 ring-violet-300/40']

/** Every team with its points, always in the same place. */
function Bar(p: Props) {
  const t = words[p.lang]
  return (
    <ul className="grid auto-cols-fr grid-flow-col gap-1.5">
      {p.view.teams.map((team, i) => {
        const gained = p.view.outcome?.[i]?.gained ?? 0
        return (
          <li key={i} aria-label={`${names[i]!.name[p.lang]}: ${team.points}`} className={`flex flex-col items-center rounded-2xl px-1 py-1.5 ${colours[i]} ${p.view.mine === i ? 'ring-3' : 'ring-1'}`}>
            <span className="flex items-baseline gap-1.5">
              <span aria-hidden>{names[i]!.icon}</span>
              <span className="font-display text-lg font-semibold tabular-nums">{team.points}</span>
              {gained !== 0 && (
                <motion.span initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className={`text-sm font-semibold tabular-nums ${gained > 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {gained > 0 ? `+${gained}` : gained}
                </motion.span>
              )}
            </span>
            {team.stake !== null && <span className="text-xs text-cream/60">{t.staked(team.stake)}</span>}
          </li>
        )
      })}
    </ul>
  )
}

/** Who chose something. Always as wide, so nothing moves under a finger when a vote comes in. */
function Faces(p: { people: readonly Person[]; left?: boolean }) {
  return (
    <span className={`flex h-9 w-20 shrink-0 items-center ${p.left ? '' : 'justify-end'}`} aria-label={p.people.map((x) => x.name).join(', ') || undefined}>
      {p.people.slice(0, 3).map((x, i) => (
        <motion.span key={x.id} initial={{ scale: 0 }} animate={{ scale: 1 }} className={i > 0 ? '-ml-5' : ''}>
          <Avatar person={x} size="sm" />
        </motion.span>
      ))}
      {p.people.length > 3 && <span className="ml-0.5 text-sm font-semibold tabular-nums">+{p.people.length - 3}</span>}
    </span>
  )
}

/** Choices with the votes of those whose votes this phone may show. */
function Ballot(p: Props & { move: string; list: readonly { label: ReactNode; note?: ReactNode }[]; questionLang?: string; label: string; columns?: 1 | 2 }) {
  const choices = p.list.map((o, n): Choice => ({
    id: String(n),
    label: (
      <span className={`flex ${p.columns === 2 ? 'flex-col' : 'items-center gap-2'}`}>
        <span className="min-w-0 flex-1 break-words">
          {o.label}
          {o.note && <span className="block text-sm text-cream/60">{o.note}</span>}
        </span>
        <Faces left={p.columns === 2} people={Object.keys(p.view.votes).filter((id) => p.view.votes[id] === n).map(p.person)} />
      </span>
    ),
  }))
  const mine = p.me === null ? undefined : p.view.votes[p.me]
  return (
    <Choices
      label={p.label}
      choices={choices}
      {...(p.columns ? { columns: p.columns } : {})}
      chosen={mine === undefined ? null : String(mine)}
      {...(p.questionLang ? { lang: p.questionLang } : {})}
      {...(p.may ? { onChoose: (id: string) => p.act(p.move, { n: Number(id) }) } : {})}
    />
  )
}

/** What the team would say right now. Its line is always there, so nothing jumps. */
function Ours(p: Props & { say: (n: number) => ReactNode }) {
  const t = words[p.lang]
  const { mine, leading, votes } = p.view
  if (mine === null) return <Hint>{t.watching}</Hint>
  const captain = p.view.teams[mine]!.captain === p.me
  return (
    <div className="flex flex-col gap-1 text-center" aria-live="polite">
      <p className="text-lg">
        <span className="text-cream/60">{t.ours}: </span>
        <span className="font-semibold">{leading !== null ? p.say(leading) : Object.keys(votes).length > 1 ? t.tie : t.nothing}</span>
      </p>
      {captain && <p className="text-sm text-balance text-ember">{t.youAreCaptain}</p>}
    </div>
  )
}

/** A bit smaller than a title: some are long, and the answers have to fit under it. */
function Asked(p: { small: string; children: string }) {
  return (
    <header className="text-center">
      <p className="mb-1 text-sm font-medium tracking-wide text-ember">{p.small}</p>
      <h1 lang={QUESTIONS} className="font-display text-xl leading-snug font-semibold text-balance break-words">{p.children}</h1>
    </header>
  )
}

/** A piece of a photo. With the answer we move away from it, until the whole photo is there. */
function Photo(p: Props) {
  const t = words[p.lang]
  const { photo } = p.view
  const [loaded, setLoaded] = useState(false)
  if (!photo) return null
  const box = 'absolute inset-0 size-full object-cover'
  return (
    <div className="relative mx-auto aspect-4/3 h-[min(30dvh,16rem)] max-w-full overflow-hidden rounded-3xl bg-white/6 ring-1 ring-white/10">
      <img src={photoUrl(photo.piece)} alt={'whole' in photo ? '' : t.piece} draggable={false} className={box} />
      {'whole' in photo && (
        <motion.img
          src={photoUrl(photo.whole)}
          alt={t.whole}
          draggable={false}
          onLoad={() => setLoaded(true)}
          className={box}
          style={{ transformOrigin: `${(photo.at.x / (1 - photo.at.size)) * 100}% ${(photo.at.y / (1 - photo.at.size)) * 100}%` }}
          initial={{ scale: 1 / photo.at.size, opacity: 0 }}
          animate={loaded ? { scale: 1, opacity: 1 } : {}}
          transition={{ scale: { delay: 0.3, duration: 1.8, ease: [0.5, 0, 0.2, 1] }, opacity: { duration: 0.2 } }}
        />
      )}
    </div>
  )
}

const where = (p: Props) => {
  const t = words[p.lang]
  const topic = p.view.topic && topicNames[p.view.topic]
  return [p.view.of > 1 && `${p.view.no}/${p.view.of}`, topic && `${topic.icon} ${topic[p.lang]}`, p.view.level && t.worth(p.view.level)].filter(Boolean).join(' · ')
}

/** A team with its people. To pick it, or only to look at. */
function TeamCard(p: Props & { team: number; top?: ReactNode; below?: ReactNode }) {
  const { people, captain } = p.view.teams[p.team]!
  return (
    <>
      <span className="text-4xl" aria-hidden>{names[p.team]!.icon}</span>
      <span className="font-display text-lg leading-tight font-semibold">{names[p.team]!.name[p.lang]}</span>
      {p.top}
      <ul className="flex w-full flex-col gap-1.5">
        {people.map((id) => (
          <li key={id} className="flex items-center gap-2">
            <Avatar person={p.person(id)} size="sm" dim={p.person(id).here === 'gone'} />
            <span className="min-w-0 truncate text-sm font-medium">{p.person(id).name}</span>
            {id === captain && <span className="shrink-0" role="img" aria-label={words[p.lang].captain}>👑</span>}
          </li>
        ))}
      </ul>
      {p.below}
    </>
  )
}

const cardBox = (team: number, mine: boolean) =>
  `flex min-h-44 min-w-0 flex-col items-center gap-2 rounded-3xl p-3 text-center transition ${colours[team]} ${mine ? 'ring-3' : 'ring-1'}`

function Pick(p: Props) {
  const t = words[p.lang]
  const shuffled = p.options.mix === 'shuffle'
  return (
    <>
      <Title>{shuffled ? t.shuffled : t.pick}</Title>
      {!shuffled && <Hint>{t.pickHint}</Hint>}
      <div className="grid grid-cols-2 gap-2">
        {p.view.teams.map((team, i) => {
          const mine = p.view.mine === i
          const inside = <TeamCard {...p} team={i} below={team.full && !mine && <span className="text-sm text-cream/60">{t.full}</span>} />
          return p.may ? (
            <button key={i} type="button" aria-pressed={mine} disabled={team.full && !mine} onClick={() => p.act('join', { team: i })} className={`${cardBox(i, mine)} active:scale-[0.98] disabled:opacity-60`}>{inside}</button>
          ) : (
            <section key={i} className={cardBox(i, mine)}>{inside}</section>
          )
        })}
      </div>
    </>
  )
}

function Stage(p: Props) {
  const t = words[p.lang]
  const { title, hint } = t.stages[p.view.kind]
  return (
    <>
      <Title small={t.stage(p.view.stage)}>{title}</Title>
      <Hint>{hint}</Hint>
      <div className="grid grid-cols-2 gap-2">
        {p.view.teams.map((team, i) => (
          <section key={i} className={cardBox(i, p.view.mine === i)}>
            <TeamCard {...p} team={i} top={p.view.stage > 1 && <span className="font-display text-3xl leading-none font-semibold text-ember tabular-nums">{team.points}</span>} />
          </section>
        ))}
      </div>
      <p className="text-center text-sm text-cream/60">👑 {t.captain}</p>
    </>
  )
}

function Topic(p: Props) {
  const t = words[p.lang]
  return (
    <>
      <Title small={t.stage(p.view.stage)}>{t.topicTitle}</Title>
      <Ballot {...p} move="topic" label={t.topicTitle} list={p.view.offered.map((id) => ({ label: `${topicNames[id].icon} ${topicNames[id][p.lang]}` }))} />
      <Hint>{t.topicHint}</Hint>
    </>
  )
}

function Ask(p: Props) {
  const { question } = p.view
  if (!question) return null
  return (
    <>
      <Bar {...p} />
      <Asked small={where(p)}>{question.ask}</Asked>
      <Photo key={p.view.photo?.piece} {...p} />
      <Ballot {...p} move="answer" label={question.ask} questionLang={QUESTIONS} {...(p.view.photo ? { columns: 2 } : {})} list={question.options.map((label) => ({ label }))} />
      <Ours {...p} say={(n) => <span lang={QUESTIONS}>{question.options[n]}</span>} />
    </>
  )
}

function Guess(p: Props) {
  const t = words[p.lang]
  const { question, votes, leading, mine } = p.view
  const [editing, setEditing] = useState(false)
  if (!question) return null
  const own = p.me === null ? undefined : votes[p.me]
  const typing = p.may && (own === undefined || editing)
  const guesses = Object.entries(votes).sort(([, a], [, b]) => a - b)
  return (
    <>
      <Bar {...p} />
      <Asked small={t.question(p.view.no, p.view.of)}>{question.ask}</Asked>
      {typing && (
        <NumberPad
          label={t.guessLabel}
          max={9_999_999}
          send={t.guessSend}
          back={t.back}
          {...(question.unit ? { unit: question.unit } : {})}
          onSend={(n) => {
            p.act('guess', { n })
            setEditing(false)
          }}
        />
      )}
      {guesses.length > 0 && (
        <Panel className="flex flex-col gap-2">
          {guesses.map(([id, n]) => (
            <div key={id} className="flex items-center gap-3">
              <Avatar person={p.person(id)} size="sm" />
              <span className="min-w-0 flex-1 truncate">{p.person(id).name}</span>
              <span className="font-display text-lg font-semibold tabular-nums">{number(n)}</span>
            </div>
          ))}
          {leading !== null && (
            <div className="flex items-baseline gap-3 border-t border-white/10 pt-2">
              <span className="flex-1 text-cream/60">{t.middle}</span>
              <span className="font-display text-xl font-semibold text-ember tabular-nums">{number(leading)}</span>
            </div>
          )}
        </Panel>
      )}
      {mine === null ? <Hint>{t.watching}</Hint> : typing ? <Hint>{t.guessHint}</Hint> : <Button kind="quiet" onClick={() => setEditing(true)}>{t.guessChange}</Button>}
    </>
  )
}

function Bet(p: Props) {
  const t = words[p.lang]
  const { bets } = p.view
  return (
    <>
      <Bar {...p} />
      <Title small={where(p)}>{t.betTitle}</Title>
      <Hint>{t.betHint}</Hint>
      {bets && <Ballot {...p} move="bet" label={t.betTitle} list={bets.map((n, i) => ({ label: t.bets[i], note: n > 0 ? t.worth(n) : undefined }))} />}
      <Ours {...p} say={(n) => t.bets[n]} />
    </>
  )
}

/** The note and whoever knew better. The same after every kind of question. */
function After(p: Props) {
  const t = words[p.lang]
  const { note, votes, right, outcome, level } = p.view
  const better =
    level === null || !outcome ? [] : p.view.teams.flatMap((team, i) => (outcome[i]!.right ? [] : team.people.filter((id) => votes[id] === right)))
  return (
    <>
      {note && <p lang={QUESTIONS} className="text-center text-lg text-balance text-cream/85">{note}</p>}
      {better.length > 0 && (
        <Panel className="flex items-center gap-3">
          <span className="flex shrink-0 items-center">
            {better.slice(0, 3).map((id, i) => <span key={id} className={i > 0 ? '-ml-4' : ''}><Avatar person={p.person(id)} size="sm" /></span>)}
          </span>
          <p className="min-w-0 break-words">{t.knewBetter(better.map((id) => p.person(id).name).join(', '))}</p>
        </Panel>
      )}
    </>
  )
}

function Reveal(p: Props) {
  const { question, right, outcome } = p.view
  if (!question || !outcome) return null
  return (
    <>
      <Bar {...p} />
      <Asked small={where(p)}>{question.ask}</Asked>
      <Photo key={p.view.photo?.piece} {...p} />
      <Choices
        lang={QUESTIONS}
        {...(p.view.photo ? { columns: 2 } : {})}
        choices={question.options.map((label, n): Choice => {
          const said = outcome.flatMap((o, team) => (o.said === n ? [team] : []))
          return {
            id: String(n),
            label: (
              <span className={p.view.photo ? 'flex flex-col' : 'flex items-center gap-2'}>
                <span className="min-w-0 flex-1 break-words">{label}</span>
                <span className={p.view.photo ? 'text-base' : 'text-xl'} aria-label={said.map((team) => names[team]!.name[p.lang]).join(', ') || undefined}>{said.map((team) => names[team]!.icon).join(' ')}</span>
              </span>
            ),
            ...(n === right ? { mark: 'right' as const } : said.length > 0 ? { mark: 'wrong' as const } : {}),
          }
        })}
      />
      <After {...p} />
    </>
  )
}

function NumberReveal(p: Props) {
  const t = words[p.lang]
  const { question, right, outcome } = p.view
  if (!question || right === undefined || !outcome) return null
  const off = (n: number | null) => (n === null ? Infinity : Math.abs(n - right))
  const order = outcome.map((o, team) => ({ ...o, team })).sort((a, b) => off(a.said) - off(b.said))
  return (
    <>
      <Bar {...p} />
      <Asked small={t.question(p.view.no, p.view.of)}>{question.ask}</Asked>
      <p lang={QUESTIONS} aria-label={t.answer} className="text-center">
        <span className="font-display text-6xl font-bold text-ember tabular-nums">{number(right)}</span>
        {question.unit && <span className="block text-lg text-cream/70">{question.unit}</span>}
      </p>
      <ol className="flex flex-col gap-2">
        {order.map(({ team, said, gained }) => (
          <li key={team} className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${colours[team]} ${p.view.mine === team ? 'ring-3' : 'ring-1'}`}>
            <span className="text-2xl" aria-hidden>{names[team]!.icon}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{names[team]!.name[p.lang]}</span>
            <span className={`font-display tabular-nums ${said === null ? 'text-sm text-cream/60' : 'text-lg font-semibold'}`}>{said === null ? t.noAnswer : number(said)}</span>
            {gained > 0 && <span className="font-semibold text-emerald-300 tabular-nums">+{gained}</span>}
          </li>
        ))}
      </ol>
      <After {...p} />
    </>
  )
}
