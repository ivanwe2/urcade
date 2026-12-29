import { defineGame, refuse, seedFrom, z, type Game } from '@urcade/sdk'
import { createRoom, nextAlarm, phoneView, step, type HostCommand, type Room, type RoomEvent, type StepResult } from '../src/index.ts'

/** A room with a clock you turn by hand. */
export class Table {
  room: Room
  now = 1_000_000
  last!: StepResult
  readonly games: Record<string, Game>

  constructor(games: Record<string, Game>, seed = 1) {
    this.games = games
    this.room = createRoom({ code: 'ABCDE', lang: 'en', seed: seedFrom(seed), now: this.now })
  }

  send(event: RoomEvent): StepResult {
    const frozen = JSON.stringify(this.room)
    this.last = step(this.room, event, this.now, this.games)
    if (JSON.stringify(this.room) !== frozen) throw new Error('step changed the room it was given')
    // Through JSON every time, the way the hub saves it.
    this.room = JSON.parse(JSON.stringify(this.last.room))
    return this.last
  }

  join(...devices: string[]): this {
    for (const d of devices) {
      const r = this.send({ type: 'join', device: d, name: d, avatar: 'fox' })
      if (r.refused) throw new Error(`${d}: ${r.refused}`)
    }
    return this
  }

  host(command: HostCommand, device = this.room.seats.find((s) => s.id === this.room.host)!.device!): StepResult {
    return this.send({ type: 'host', device, command })
  }

  start(game: string, options?: Record<string, string>): this {
    this.host({ do: 'choose', game, options: options ?? {} })
    const r = this.host({ do: 'start' })
    if (r.refused || r.error) throw r.error ?? new Error(r.refused)
    return this
  }

  private moves = 0
  move(device: string, move: string, input: unknown, o: { id?: string; phaseNo?: number } = {}): StepResult {
    return this.send({
      type: 'move', device, move, input,
      id: o.id ?? `m${this.moves++}`,
      phaseNo: o.phaseNo ?? this.room.running?.phaseNo ?? 0,
    })
  }

  /** Lets time pass, with every alarm on the way. */
  wait(seconds: number): this {
    const until = this.now + seconds * 1000
    for (let i = 0; i < 10_000; i++) {
      const at = nextAlarm(this.room, this.now)
      if (at === null || at > until) {
        this.now = until
        return this
      }
      if (at < this.now) throw new Error('an alarm in the past')
      this.now = at
      this.send({ type: 'alarm' })
    }
    throw new Error('alarms without end')
  }

  view(device: string | null) {
    return phoneView(this.room, device, this.now, this.games)
  }

  get phase() {
    return this.room.running?.phase
  }
}

type Note = { notes: Record<string, string>; heard: string[]; reply: string | null; left: string[] }

/** A game for trying out the engine. */
export const notes = defineGame({
  id: 'notes',
  name: { en: 'Notes', bg: 'Бележки' },
  players: [2, 4],
  options: { length: { name: { en: 'Length', bg: 'Дължина' }, values: { short: { en: 'Short', bg: 'Къса' }, long: { en: 'Long', bg: 'Дълга' } }, default: 'short' } },
  setup: (): Note => ({ notes: {}, heard: [], reply: null, left: [] }),
  start: 'write',
  phases: {
    write: {
      seconds: 30,
      minSeconds: 5,
      start(_state, ctx) {
        ctx.ask('word', { system: 'Say a word', input: {}, seconds: 10, fallback: { word: 'spare' } })
      },
      moves: {
        note: {
          input: z.object({ text: z.string().max(20) }),
          run(state, { player, input }) {
            state.notes[player] = input.text
            if (input.text === 'rude') refuse('rude')
            if (input.text === 'bug') throw new Error('bug')
          },
        },
        draft: {
          input: z.object({ text: z.string() }),
          change: true,
          run(state, { player, input }) {
            state.notes[player] = input.text
          },
        },
      },
      end(state, ctx) {
        for (const id of Object.keys(state.notes)) ctx.score(id, state.notes[id]!.length, 'length')
        return 'read'
      },
    },
    read: {
      seconds: 10,
      scoreboard: true,
      end: (_state, ctx) => ctx.finish(),
      skip: () => 'write',
    },
  },
  asks: {
    word: {
      shape: z.object({ word: z.string() }),
      check: (_state, data) => data.word !== 'bad',
      run(state, { data, live }) {
        state.reply = `${data.word}${live ? '' : ' (spare)'}`
      },
    },
  },
  left: (state, player) => void state.left.push(`-${player}`),
  back: (state, player) => void state.left.push(`+${player}`),
  view: (state, { player }) => ({ mine: player ? state.notes[player] : null, reply: state.reply }),
  twin: null,
  guide: { play: '', moves: {} }, bot: () => null,
})
