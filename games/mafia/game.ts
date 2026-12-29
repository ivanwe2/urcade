import { NOBODY } from './nobody.ts'
import { defineGame, refuse, z, type Ctx, type Info, type PlayerId, type Random } from '@urcade/sdk'

export type Role = 'wolf' | 'seer' | 'doctor' | 'villager'
export type Side = 'village' | 'wolves'
export { NOBODY }

export type State = {
  roles: Record<PlayerId, Role>
  alive: PlayerId[]
  night: number
  /** This night's choices. */
  picks: Record<PlayerId, PlayerId>
  /** Whom the doctor protected last night. */
  guarded: PlayerId | null
  nights: { picks: Record<PlayerId, PlayerId>; victim: PlayerId | null; saved: boolean; died: PlayerId | null }[]
  days: { votes: Record<PlayerId, PlayerId | typeof NOBODY>; out: PlayerId | null }[]
  votes: Record<PlayerId, PlayerId | typeof NOBODY>
  /** The dead who still have their last vote. */
  lastVote: PlayerId[]
  /** Who was away at the start of the night. Away at its end too means out. */
  away: PlayerId[]
  /** What the narrator says, with a number to choose the wording by. */
  news: { kind: 'first' | 'quiet' | 'saved' | 'died' | 'out' | 'tie' | 'spared' | 'lost'; who: PlayerId[]; wording: number } | null
  won: Side | null
}

export function wolvesFor(players: number): number {
  return players >= 19 ? 5 : players >= 15 ? 4 : players >= 10 ? 3 : 2
}

/** The most chosen. A tie is null, unless it may be drawn. */
export function mostChosen(choices: readonly string[], draw?: Random): string | null {
  const counts = new Map<string, number>()
  for (const c of choices) counts.set(c, (counts.get(c) ?? 0) + 1)
  const most = Math.max(0, ...counts.values())
  const best = [...counts].filter(([, n]) => n === most).map(([c]) => c)
  if (best.length === 1) return best[0]!
  return best.length > 1 && draw ? draw.pick(best.sort()) : null
}

export function winnerOf(state: Pick<State, 'roles' | 'alive'>): Side | null {
  const wolves = state.alive.filter((id) => state.roles[id] === 'wolf').length
  if (wolves === 0) return 'village'
  return wolves * 2 >= state.alive.length ? 'wolves' : null
}

const isWolf = (state: State, id: PlayerId) => state.roles[id] === 'wolf'

/** Whom this player may choose tonight. */
export function targetsOf(state: State, player: PlayerId): PlayerId[] {
  const role = state.roles[player]
  return state.alive.filter((id) => {
    if (role === 'doctor') return id !== state.guarded
    if (role === 'wolf') return !isWolf(state, id)
    return id !== player
  })
}

/** Out of the game, with the last vote still to use. */
function remove(state: State, ids: readonly PlayerId[], vote: boolean): void {
  state.alive = state.alive.filter((id) => !ids.includes(id))
  if (vote) state.lastVote.push(...ids)
}

function endNight(state: State, ctx: Ctx): void {
  const by = (role: Role) => state.alive.filter((id) => state.roles[id] === role && state.picks[id]).map((id) => state.picks[id]!)
  const victim = mostChosen(by('wolf'), ctx.random)
  const guarded = by('doctor')[0] ?? null
  const first = state.night === 1
  const saved = !first && victim !== null && victim === guarded
  const died = first || saved ? null : victim
  const lost = state.away.filter((id) => state.alive.includes(id) && !ctx.present.includes(id) && id !== died)

  state.nights.push({ picks: state.picks, victim, saved, died })
  // The first night is harmless, so it doesn't use up the doctor's choice.
  state.guarded = first ? null : guarded
  if (died) remove(state, [died], true)
  if (lost.length) remove(state, lost, false)
  const kind = first ? 'first' : died ? 'died' : saved ? 'saved' : lost.length ? 'lost' : 'quiet'
  state.news = { kind, who: died ? [died, ...lost] : lost, wording: ctx.random.int(0, 999) }
  state.won = winnerOf(state)
}

function endVote(state: State, ctx: Ctx): void {
  const votes = Object.values(state.votes)
  const top = mostChosen(votes)
  const out = top === NOBODY ? null : top
  state.days.push({ votes: state.votes, out })
  state.lastVote = state.lastVote.filter((id) => !state.votes[id])
  if (out) remove(state, [out], true)
  state.news = {
    kind: out ? 'out' : top === NOBODY || votes.length === 0 ? 'spared' : 'tie',
    who: out ? [out] : [],
    wording: ctx.random.int(0, 999),
  }
  state.won = winnerOf(state)
  // Nobody dies and nobody votes: someone has to end it.
  if (!state.won && state.night >= ctx.players.length * 2) state.won = 'wolves'
}

/** How often a villager's suspicions were right. */
function suspicions(state: State, id: PlayerId): number {
  const mine = state.nights.map((n) => n.picks[id]).filter((t) => t !== undefined)
  return mine.length ? mine.filter((t) => isWolf(state, t)).length / mine.length : 0
}

export function wolvesFoundBy(state: State, seer: PlayerId): number {
  return new Set(state.nights.map((n) => n.picks[seer]).filter((t) => t && isWolf(state, t))).size
}

function rewards(state: State, ctx: Ctx): void {
  const ids = Object.keys(state.roles)
  for (const id of ids) {
    if (isWolf(state, id) === (state.won === 'wolves')) ctx.score(id, 3, 'won')
    if (state.alive.includes(id)) ctx.score(id, 1, 'alive')
    const found = state.roles[id] === 'seer' ? wolvesFoundBy(state, id) : 0
    if (found) ctx.score(id, found, 'found-wolf')
  }
  const against = (id: PlayerId) => state.days.reduce((n, d) => n + Object.values(d.votes).filter((v) => v === id).length, 0)
  const liar = ids.filter((id) => isWolf(state, id) && state.alive.includes(id)).sort((a, b) => against(a) - against(b))[0]
  if (liar) ctx.award(liar, 'liar')
  const eye = ids.filter((id) => state.roles[id] === 'villager').sort((a, b) => suspicions(state, b) - suspicions(state, a))[0]
  if (eye && suspicions(state, eye) > 0) ctx.award(eye, 'eye')
  const first = state.nights.find((n) => n.died)?.died ?? state.days.find((d) => d.out)?.out
  if (first) ctx.award(first, 'first')
}

const present = (ids: readonly PlayerId[], info: Info) => ids.filter((id) => info.present.includes(id))

export default defineGame({
  id: 'mafia',
  name: { en: 'Mafia', bg: 'Мафия' },
  players: [6, 20],
  options: {
    reveal: {
      name: { en: 'Roles of the dead', bg: 'Ролите на мъртвите' },
      values: { now: { en: 'Shown at once', bg: 'Показват се веднага' }, end: { en: 'Only at the end', bg: 'Чак накрая' } },
      default: 'now',
    },
    talk: {
      name: { en: 'Time to talk', bg: 'Време за разговор' },
      values: { '2': { en: '2 minutes', bg: '2 минути' }, '4': { en: '4 minutes', bg: '4 минути' }, '6': { en: '6 minutes', bg: '6 минути' } },
      default: '4',
    },
  },

  setup: (ctx): State => {
    const ids = ctx.players.map((p) => p.id)
    const wolves = wolvesFor(ids.length)
    const cards = ids.map((_, i): Role => (i < wolves ? 'wolf' : i === wolves ? 'seer' : i === wolves + 1 ? 'doctor' : 'villager'))
    const dealt = ctx.random.shuffle(cards)
    return {
      roles: Object.fromEntries(ids.map((id, i) => [id, dealt[i]!])),
      alive: ids,
      night: 0,
      picks: {},
      guarded: null,
      nights: [],
      days: [],
      votes: {},
      lastVote: [],
      away: [],
      news: null,
      won: null,
    }
  },
  start: 'deal',

  phases: {
    deal: {
      seconds: 20,
      cue: 'start',
      minSeconds: 6,
      moves: { ready: { input: z.object({}), run() {}, seenBy: 'all' } },
      end: () => 'night',
    },

    night: {
      seconds: 40,
      cue: 'night',
      // Never sooner, or a quick night would say something about who had to think.
      minSeconds: 20,
      start(state, ctx) {
        state.night++
        state.picks = {}
        state.away = state.alive.filter((id) => !ctx.present.includes(id))
      },
      who: (state) => state.alive,
      moves: {
        choose: {
          input: z.object({ target: z.string() }),
          change: true,
          seenBy: (state, player) => (isWolf(state, player) ? state.alive.filter((id) => isWolf(state, id)) : []),
          run(state, { player, input }) {
            if (!targetsOf(state, player).includes(input.target)) refuse('not-that-one')
            state.picks[player] = input.target
          },
        },
      },
      end(state, ctx) {
        endNight(state, ctx)
        return 'morning'
      },
    },

    morning: {
      seconds: 12,
      cue: 'morning',
      end: (state) => (state.won ? 'story' : 'talk'),
    },

    talk: {
      cue: 'talk',
      seconds: (_state, info) => Number(info.options.talk ?? 4) * 60,
      who: (state) => state.alive,
      moves: { ready: { input: z.object({}), run() {}, seenBy: 'all' } },
      done: (state, info) => info.moved.length > present(state.alive, info).length / 2,
      end: () => 'vote',
    },

    vote: {
      seconds: 30,
      cue: 'vote',
      start(state) {
        state.votes = {}
      },
      who: (state) => [...state.alive, ...state.lastVote],
      moves: {
        vote: {
          input: z.object({ target: z.string() }),
          run(state, { player, input }) {
            if (input.target !== NOBODY && (input.target === player || !state.alive.includes(input.target))) refuse('not-that-one')
            state.votes[player] = input.target
          },
        },
      },
      // Nobody waits for the dead: using the last vote is up to them.
      done: (state, info) => present(state.alive, info).every((id) => info.moved.includes(id)),
      end(state, ctx) {
        endVote(state, ctx)
        return 'verdict'
      },
    },

    verdict: {
      seconds: 12,
      cue: 'verdict',
      end: (state) => (state.won ? 'story' : 'night'),
    },

    story: {
      seconds: 30,
      cue: 'end',
      start: rewards,
      scoreboard: true,
      end(state, ctx) {
        const winners = Object.keys(state.roles).filter((id) => isWolf(state, id) === (state.won === 'wolves'))
        ctx.finish({ winners })
      },
    },
  },

  view(state, { player, phase, options }) {
    const role = player ? state.roles[player]! : null
    const living = player !== null && state.alive.includes(player)
    const story = phase === 'story'
    const shown = (id: PlayerId) => story || (options.reveal !== 'end' && !state.alive.includes(id))
    const night = phase === 'night'
    const lastNight = state.nights.at(-1)
    const checked = player && lastNight?.picks[player]
    return {
      night: state.night,
      role,
      alive: state.alive,
      living,
      /** Roles that are public now. */
      roles: Object.fromEntries(Object.entries(state.roles).filter(([id]) => shown(id))),
      /** The other wolves, for a wolf. */
      pack: player && role === 'wolf' ? Object.keys(state.roles).filter((id) => id !== player && isWolf(state, id)) : [],
      targets: night && living ? targetsOf(state, player) : [],
      pick: (night && player && state.picks[player]) || null,
      packPicks: night && living && role === 'wolf' ? Object.fromEntries(Object.entries(state.picks).filter(([id]) => isWolf(state, id))) : {},
      /** What the seer learned last night. Everyone else gets a line of the same length from the screen. */
      checked: role === 'seer' && phase === 'morning' && checked ? { who: checked, wolf: isWolf(state, checked) } : null,
      /** Everything the seer knows, in the order it was learned. */
      known: role === 'seer' ? state.nights.map((n) => n.picks[player!]).filter((t) => t !== undefined).map((who) => ({ who, wolf: isWolf(state, who) })) : [],
      news: phase === 'morning' || phase === 'verdict' ? state.news : null,
      mayVote: player !== null && phase === 'vote' && (living || state.lastVote.includes(player)),
      hasLastVote: player !== null && state.lastVote.includes(player),
      vote: (phase === 'vote' && player && state.votes[player]) || null,
      votes: phase === 'verdict' ? state.days.at(-1)!.votes : null,
      won: phase === 'story' ? state.won : null,
      story: story ? { nights: state.nights, days: state.days } : null,
    }
  },

  /** The same village as far as this viewer knows, with everybody else's cards dealt again. */
  twin(state, { player, phase, options }, random) {
    if (phase === 'story') return state
    const twin = structuredClone(state)
    const me = player ? state.roles[player] : null
    const mine = state.nights.map((n) => n.picks[player ?? '']).concat(state.picks[player ?? '']) as (PlayerId | undefined)[]
    // What this viewer knows for sure has to stay.
    const fixed = (id: PlayerId) =>
      id === player ||
      (me === 'wolf' && isWolf(state, id)) ||
      (me === 'seer' && mine.includes(id)) ||
      (options.reveal !== 'end' && !state.alive.includes(id))
    const free = Object.keys(state.roles).filter((id) => !fixed(id))
    const cards = random.shuffle(free.map((id) => state.roles[id]!))
    free.forEach((id, i) => {
      twin.roles[id] = cards[i]!
    })
    const other = (picks: Record<PlayerId, PlayerId>, pack: boolean) => {
      for (const id of Object.keys(picks)) {
        if (id !== player && !(pack && me === 'wolf' && isWolf(state, id))) picks[id] = random.pick(Object.keys(state.roles))
      }
    }
    other(twin.picks, true)
    for (const n of twin.nights) {
      other(n.picks, false)
      n.victim = null
      n.saved = !n.saved
    }
    for (const id of Object.keys(twin.votes)) if (phase === 'vote' && id !== player) twin.votes[id] = NOBODY
    if (me !== 'doctor') twin.guarded = random.pick([null, ...state.alive])
    twin.won = state.won && 'village'
    return twin
  },

  guide: {
    play: `Mafia. view.role is your secret role: wolf, seer, doctor or villager. Wolves kill someone every night, the village votes someone out every day. The village wins when no wolves are left, the wolves win when they are half of the living.
Phase "deal": read your role, then "ready".
Phase "night": everyone chooses one person from view.targets. Wolves a victim (view.pack are the other wolves, view.packPicks what they chose), the seer someone to check, the doctor someone to protect, a villager who they suspect.
Phase "morning": view.news says what happened. For the seer, view.checked is the answer.
Phase "talk": people talk in the room, and you can't hear them. Use "ready" when you have made up your mind.
Phase "vote": vote for someone to leave, or "nobody". The dead have one last vote.
Never tell anyone your role in another way.`,
    moves: {
      ready: 'No input.',
      choose: 'target: the id of a person from view.targets, such as "p3". You may change it until the night is over.',
      vote: 'target: the id of a living person, or "nobody".',
    },
  },

  bot(view, { phase, player, random }) {
    if (phase === 'deal' || phase === 'talk') return { move: 'ready', input: {} }
    if (phase === 'night') return view.targets.length ? { move: 'choose', input: { target: random.pick(view.targets) } } : null
    if (phase === 'vote') return { move: 'vote', input: { target: random.pick([NOBODY, ...view.alive.filter((id) => id !== player)]) } }
    return null
  },
})
