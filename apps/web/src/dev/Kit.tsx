import {
  Avatar, Button, Cards, Choices, Drawing, DrawPad, Hint, HoldToSee, HostSays, NumberPad, OneByOne, Panel, PickPerson, PlayerGrid,
  Ranking, Scoreboard, Teams, Tagged, TextAnswer, Title, Versus, Waiting, type Person,
} from '@urcade/ui'
import { useState, type ReactNode } from 'react'

const people: Person[] = [
  { id: 'p1', name: 'Иван', avatar: 'fox', here: 'yes' },
  { id: 'p2', name: 'Мария', avatar: 'panda', here: 'yes' },
  { id: 'p3', name: 'Константин-Ас', avatar: 'owl', here: 'away' },
  { id: 'p4', name: 'Claude', avatar: 'octopus', here: 'yes', agent: true },
  { id: 'p5', name: 'Zoe', avatar: 'cat', here: 'gone' },
]
const person = (id: string) => people.find((p) => p.id === id)!

function Part(p: { name: string; children: ReactNode }) {
  return (
    <section id={p.name} className="flex break-inside-avoid flex-col gap-3 border-t border-white/10 py-5">
      <h2 className="font-mono text-sm text-ember">{`<${p.name}>`}</h2>
      {p.children}
    </section>
  )
}

/** What `@urcade/ui` has. A look at this page is quicker than reading the code. */
export default function Kit() {
  const [last, setLast] = useState('')
  const [choice, setChoice] = useState<string | null>('b')
  const [hand, setHand] = useState<string[]>(['2'])
  const say = (what: string) => (value: unknown) => setLast(`${what}: ${JSON.stringify(value).slice(0, 80)}`)
  return (
    <main className="mx-auto max-w-md p-4 pb-20 text-cream">
      <p className="sticky top-0 z-10 bg-night/90 py-2 text-center text-xs text-cream/60">{last || '@urcade/ui'}</p>
      <Part name="Title"><Title small="Round 2 of 3">The one thing to read</Title></Part>
      <Part name="Hint"><Hint>A quieter line under it</Hint></Part>
      <Part name="Button">
        <Button onClick={() => say('Button')('main')}>main</Button>
        <Button kind="quiet">quiet</Button>
        <Button kind="danger">danger</Button>
        <div className="flex gap-2"><Button small>small</Button><Button small disabled>disabled</Button></div>
      </Part>
      <Part name="HostSays"><HostSays>Everyone found me. Fine, that one was not my best work.</HostSays></Part>
      <Part name="TextAnswer"><TextAnswer label="Your answer" max={80} send="Send" onSend={say('TextAnswer')} /></Part>
      <Part name="TextAnswer with people"><TextAnswer label="Type @ or tap a face" max={80} start="ask " people={people} onChange={say('TextAnswer')} /></Part>
      <Part name="Tagged"><Panel><Tagged people={people}>{`It was @${people[0]!.name}, and everybody knows it`}</Tagged></Panel></Part>
      <Part name="Choices">
        <Choices label="Answers" chosen={choice} onChoose={setChoice} choices={[{ id: 'a', label: 'The first one' }, { id: 'b', label: 'The second one, which is quite a bit longer than that' }, { id: 'c', label: 'Yours', note: 'you wrote this', disabled: true }]} />
        <Choices columns={2} choices={[{ id: 'a', label: '42', mark: 'right', share: 0.7 }, { id: 'b', label: '41', mark: 'wrong', share: 0.3 }]} />
      </Part>
      <Part name="PlayerGrid"><PlayerGrid people={people.map((p, i) => ({ ...p, note: i === 1 ? '3 votes' : undefined }))} chosen="p2" onChoose={say('PlayerGrid')} /></Part>
      <Part name="PickPerson"><PickPerson people={people.slice(0, 3)} send="Accuse" onSend={say('PickPerson')} /></Part>
      <Part name="NumberPad"><NumberPad label="Your guess" max={9999} unit="km" send="Send" back="Delete" onSend={say('NumberPad')} /></Part>
      <Part name="Ranking"><Ranking send="Done" onSend={say('Ranking')} items={[{ id: 'x', label: 'Pizza' }, { id: 'y', label: 'Banitsa' }, { id: 'z', label: 'Sleep' }]} /></Part>
      <Part name="Cards"><Cards chosen={hand} onChoose={(id) => setHand((h) => (h.includes(id) ? h.filter((x) => x !== id) : [...h, id]))} cards={[{ id: '1', face: '♠7' }, { id: '2', face: '🐺', name: 'Wolf' }, { id: '3', face: '⏭', name: 'Skip a turn' }, { id: '4', face: '9', disabled: true }]} /></Part>
      <Part name="Teams"><Teams teams={[{ id: 'a', name: 'North', note: 12, mine: true, people: people.slice(0, 3) }, { id: 'b', name: 'South', note: 9, people: people.slice(3) }]} /></Part>
      <Part name="Versus"><Versus left={person('p1')} right={person('p4')} turn="p4" notes={{ p1: 3, p4: 2 }} /></Part>
      <Part name="DrawPad"><DrawPad label="Your drawing" undo="Undo" send="Send" onSend={say('DrawPad')} /></Part>
      <Part name="Drawing"><Drawing label="A house" lines={[[50, 200, 50, 110, 128, 50, 205, 110, 205, 200, 50, 200], [110, 200, 110, 150, 146, 150, 146, 200], [75, 125]]} /></Part>
      <Part name="HoldToSee"><HoldToSee label="Your card" cover={<Hint>Hold your finger here</Hint>}><Title>🐺 Wolf</Title></HoldToSee></Part>
      <Part name="OneByOne"><OneByOne every={0.3}>{['first', 'then', 'last'].map((x) => <Panel key={x}>{x}</Panel>)}</OneByOne></Part>
      <Part name="Scoreboard"><Scoreboard me="p2" person={person} rows={[{ id: 'p2', points: 7, place: 1, up: 1, gained: [{ points: 2, reason: 'won' }] }, { id: 'p1', points: 6, place: 2, up: -1, gained: [] }]} reason={() => 'won the round'} /></Part>
      <Part name="Waiting"><Waiting people={people} moved={['p1']} label="Still waiting for" /></Part>
      <Part name="Avatar"><div className="flex items-center gap-3"><Avatar person={person('p1')} size="sm" /><Avatar person={person('p2')} /><Avatar person={person('p3')} size="lg" dim /></div></Part>
    </main>
  )
}
