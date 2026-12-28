import { Avatar, Button, Hint, HoldToSee, Panel, PlayerGrid, Title, Waiting, type PhoneProps } from '@urcade/ui'
import { useState } from 'react'
import type { Role } from './game.ts'
import type game from './game.ts'
import { NOBODY } from './nobody.ts'
import { words } from './text.ts'

type Props = PhoneProps<ReturnType<typeof game.view>>

const icons: Record<Role, string> = { wolf: '🐺', seer: '🔮', doctor: '🩺', villager: '🧑‍🌾' }

export default function Phone(p: Props) {
  switch (p.phase) {
    case 'deal': return <Deal {...p} />
    case 'night': return <Night key={p.phaseNo} {...p} />
    case 'morning': return <Morning {...p} />
    case 'talk': return <Talk {...p} />
    case 'vote': return <Vote key={p.phaseNo} {...p} />
    case 'verdict': return <Verdict {...p} />
    case 'story': return <Story {...p} />
    default: return null
  }
}

const hasMoved = (p: Props) => p.me !== null && p.moved.includes(p.me)
const namesOf = (p: Props, ids: readonly string[]) => ids.map((id) => p.person(id).name)

/** The same picture for everybody. What's yours shows only under your finger. */
function Card(p: Props & { extra?: string[] }) {
  const t = words[p.lang]
  const { role, pack } = p.view
  if (!role) return null
  return (
    <HoldToSee label={t.yourCard} cover={<span className="flex flex-col items-center gap-2 text-cream/70"><span aria-hidden className="text-4xl">🂠</span>{t.hold}</span>}>
      <span className="flex flex-col items-center gap-1.5">
        <span className="font-display text-xl font-semibold">{icons[role]} {t.role[role]}</span>
        <span className="text-sm text-cream/75">{t.does[role]}</span>
        {role === 'wolf' && <span className="text-sm">{t.pack(namesOf(p, pack))}</span>}
        {p.extra?.map((line) => <span key={line} className="text-sm font-semibold">{line}</span>)}
      </span>
    </HoldToSee>
  )
}

const known = (p: Props) => p.view.known.map((k) => (k.wolf ? words[p.lang].isWolf : words[p.lang].notWolf)(p.person(k.who).name))

function Deal(p: Props) {
  const t = words[p.lang]
  return (
    <>
      <Title>{t.yourCard}</Title>
      <Card {...p} />
      {p.may && !hasMoved(p) ? <Button onClick={() => p.act('ready', {})}>{t.seen}</Button> : <Waiting people={p.people} moved={p.moved} label={t.waiting} />}
    </>
  )
}

function Night(p: Props) {
  const t = words[p.lang]
  const { view } = p
  const alive = p.people.filter((x) => view.alive.includes(x.id))
  const [chosen, setChosen] = useState<string | null>(view.pick)
  if (!view.living) return <><Title small={t.night(view.night)}>{t.asleep}</Title><Dead {...p} /></>
  // Every phone shows the same people the same way, also those this role can't choose:
  // a tile that's greyed out would tell the neighbour something.
  return (
    <>
      <Title small={t.night(view.night)}>{t.choose}</Title>
      <HoldToSee label={t.yourCard} cover={<span className="text-cream/70">{t.hold}</span>}>
        <span className="flex flex-col items-center gap-1">
          <span className="font-semibold">{icons[view.role!]} {t.task[view.role!]}</span>
          {view.role === 'wolf' && <span className="text-sm">{t.pack(namesOf(p, view.pack.filter((id) => view.alive.includes(id))))}</span>}
          {Object.entries(view.packPicks).filter(([id]) => id !== p.me).map(([id, target]) => (
            <span key={id} className="text-sm">{t.packPick(p.person(id).name, p.person(target).name)}</span>
          ))}
          {view.night === 1 && <span className="text-xs text-cream/60">{t.firstNight}</span>}
        </span>
      </HoldToSee>
      <PlayerGrid
        people={alive.map((x) => ({ ...x, here: 'yes' }))}
        chosen={view.pick ?? chosen}
        onChoose={(target) => {
          setChosen(target)
          p.act('choose', { target })
        }}
      />
    </>
  )
}

function News(p: Props & { small: string }) {
  const { news } = p.view
  if (!news) return null
  const lines = words[p.lang].news[news.kind]
  return <Title small={p.small}>{lines[news.wording % lines.length]!(namesOf(p, news.who))}</Title>
}

function Roles(p: Props & { ids: readonly string[] }) {
  const t = words[p.lang]
  return p.ids.filter((id) => p.view.roles[id]).map((id) => (
    <Hint key={id}>{icons[p.view.roles[id]!]} {p.person(id).name}: {t.was(t.role[p.view.roles[id]!])}</Hint>
  ))
}

function Morning(p: Props) {
  const t = words[p.lang]
  const { view } = p
  const line = view.checked
    ? (view.checked.wolf ? t.isWolf : t.notWolf)(p.person(view.checked.who).name)
    : t.nothing[((view.news?.wording ?? 0) + Number(p.me?.slice(1) ?? 0)) % t.nothing.length]!
  return (
    <>
      <News {...p} small={t.morning} />
      <Roles {...p} ids={view.news?.who ?? []} />
      {view.living && (
        <HoldToSee label={t.note} cover={<span className="text-cream/70">{t.note}. {t.hold}</span>}>
          <span className="text-lg font-semibold">{line}</span>
        </HoldToSee>
      )}
    </>
  )
}

function Dead(p: Props) {
  const t = words[p.lang]
  const dead = p.people.filter((x) => !p.view.alive.includes(x.id))
  if (dead.length === 0) return null
  return (
    <section>
      <p className="mb-2 text-center text-sm text-cream/60">{t.dead}</p>
      <PlayerGrid people={dead.map((x) => ({ ...x, dim: true, note: p.view.roles[x.id] && `${icons[p.view.roles[x.id]!]} ${t.role[p.view.roles[x.id]!]}` }))} />
    </section>
  )
}

function Talk(p: Props) {
  const t = words[p.lang]
  const { view } = p
  const here = p.people.filter((x) => view.alive.includes(x.id) && x.here !== 'gone').length
  return (
    <>
      <Title>{t.talk}</Title>
      <Hint>{t.talkHint}</Hint>
      {p.may && <Button kind={hasMoved(p) ? 'quiet' : 'main'} disabled={hasMoved(p)} onClick={() => p.act('ready', {})}>{t.ready}</Button>}
      <Hint>{t.readyCount(p.moved.length, here)}</Hint>
      {p.me && <Card {...p} extra={known(p)} />}
      <PlayerGrid people={p.people.filter((x) => view.alive.includes(x.id))} />
      <Dead {...p} />
    </>
  )
}

function Vote(p: Props) {
  const t = words[p.lang]
  const { view } = p
  const [chosen, setChosen] = useState<string | null>(null)
  const alive = p.people.filter((x) => view.alive.includes(x.id))
  const voting = view.mayVote && !view.vote
  return (
    <>
      <Title>{t.vote}</Title>
      {!view.living && view.hasLastVote && !view.vote && <Hint>{t.lastVote}</Hint>}
      {voting ? (
        <>
          <PlayerGrid people={alive.map((x) => ({ ...x, disabled: x.id === p.me }))} chosen={chosen} onChoose={setChosen} />
          <Button kind="quiet" onClick={() => setChosen(NOBODY)}>{chosen === NOBODY ? `✓ ${t.nobody}` : t.nobody}</Button>
          <div className="sticky bottom-3"><Button disabled={!chosen} onClick={() => chosen && p.act('vote', { target: chosen })}>{t.confirm}</Button></div>
        </>
      ) : (
        <>
          {view.vote && <Hint>{t.voted}: {view.vote === NOBODY ? t.nobody : p.person(view.vote).name}</Hint>}
          <Waiting people={alive} moved={p.moved} label={t.waiting} />
        </>
      )}
    </>
  )
}

function Votes(p: Props & { votes: Readonly<Record<string, string>> }) {
  const t = words[p.lang]
  return (
    <ul className="flex flex-col gap-1.5">
      {Object.entries(p.votes).map(([id, target]) => (
        <li key={id} className="flex items-center gap-2 text-sm">
          <Avatar person={p.person(id)} size="sm" />
          <span className="min-w-0 flex-1 truncate">{p.person(id).name}</span>
          <span aria-hidden className="text-cream/50">→</span>
          <span className="min-w-0 flex-1 truncate text-right font-medium">{target === NOBODY ? t.nobody : p.person(target).name}</span>
        </li>
      ))}
    </ul>
  )
}

function Verdict(p: Props) {
  const t = words[p.lang]
  return (
    <>
      <News {...p} small={t.verdict} />
      <Roles {...p} ids={p.view.news?.who ?? []} />
      {p.view.votes && <Panel><Votes {...p} votes={p.view.votes} /></Panel>}
    </>
  )
}

function Story(p: Props) {
  const t = words[p.lang]
  const { story, roles } = p.view
  const name = (id: string) => p.person(id).name
  return (
    <>
      <Title small={t.story}>{p.view.won === 'wolves' ? '🐺' : '🏡'}</Title>
      <PlayerGrid people={p.people.filter((x) => roles[x.id]).map((x) => ({ ...x, here: 'yes', note: `${icons[roles[x.id]!]} ${t.role[roles[x.id]!]}` }))} />
      {story && (
        <Panel>
          <ol className="flex flex-col gap-2 text-sm">
            {story.nights.map((n, i) => (
              <li key={i} className="flex flex-col gap-1">
                <span><b>{t.storyNight(i + 1)}.</b> {n.died ? t.storyDied(name(n.died)) : n.saved ? t.storySaved(name(n.victim!)) : t.storyQuiet(n.victim && name(n.victim))}</span>
                {story.days[i] && <span><b>{t.storyDay(i + 1)}.</b> {story.days[i].out ? t.storyOut(name(story.days[i].out)) : t.storyNobody}</span>}
              </li>
            ))}
          </ol>
        </Panel>
      )}
    </>
  )
}
