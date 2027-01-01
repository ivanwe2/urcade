import { endings, talePrompt, tellPrompt } from './narrator.ts'
import { NOBODY } from './nobody.ts'
import { defineGame, inLanguage, refuse, z, type Ctx, type Info, type PlayerId, type Random } from '@urcade/sdk'

export type Role = 'killer' | 'detective' | 'doctor' | 'citizen'
export type Side = 'town' | 'mafia'
export { NOBODY }

/** So many whole nights away in a row, and somebody is out. */
const NIGHTS_AWAY = 2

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
  /** Who was away at the start of the night. */
  away: PlayerId[]
  /** How many whole nights in a row somebody has been away. */
  missed: Record<PlayerId, number>
  /** What the narrator says, with a number to choose the wording by. */
  news: { kind: 'first' | 'quiet' | 'saved' | 'died' | 'out' | 'tie' | 'spared' | 'lost'; who: PlayerId[]; wording: number } | null
  won: Side | null
  /** What the narrator has said, so it doesn't repeat itself. */
  told: string[]
}

export function killersFor(players: number): number {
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
  const killers = state.alive.filter((id) => state.roles[id] === 'killer').length
  if (killers === 0) return 'town'
  return killers * 2 >= state.alive.length ? 'mafia' : null
}

const isKiller = (state: State, id: PlayerId) => state.roles[id] === 'killer'

/** Whom this player may choose tonight. */
export function targetsOf(state: State, player: PlayerId): PlayerId[] {
  const role = state.roles[player]
  return state.alive.filter((id) => {
    if (role === 'doctor') return id !== state.guarded
    if (role === 'killer') return !isKiller(state, id)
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
  const victim = mostChosen(by('killer'), ctx.random)
  const guarded = by('doctor')[0] ?? null
  const first = state.night === 1
  const saved = !first && victim !== null && victim === guarded
  const died = first || saved ? null : victim
  // One night away is a trip to the kitchen. Two in a row, and the town goes on without them.
  state.missed = Object.fromEntries(state.away.filter((id) => !ctx.present.includes(id)).map((id) => [id, (state.missed[id] ?? 0) + 1]))
  const lost = Object.keys(state.missed).filter((id) => state.missed[id]! >= NIGHTS_AWAY && state.alive.includes(id) && id !== died)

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
  if (!state.won && state.night >= ctx.players.length * 2) state.won = 'mafia'
}

/** How often a citizen's suspicions were right. */
function suspicions(state: State, id: PlayerId): number {
  const mine = state.nights.map((n) => n.picks[id]).filter((t) => t !== undefined)
  return mine.length ? mine.filter((t) => isKiller(state, t)).length / mine.length : 0
}

export function killersFoundBy(state: State, detective: PlayerId): number {
  return new Set(state.nights.map((n) => n.picks[detective]).filter((t) => t && isKiller(state, t))).size
}

/** Winning takes the right side and staying alive. The dead get nothing, and neither do the losers. */
const hasWon = (state: State, id: PlayerId) => isKiller(state, id) === (state.won === 'mafia') && state.alive.includes(id)

function rewards(state: State, ctx: Ctx): void {
  const ids = Object.keys(state.roles)
  for (const id of ids) {
    if (!hasWon(state, id)) continue
    ctx.score(id, 3, 'won')
    const found = state.roles[id] === 'detective' ? killersFoundBy(state, id) : 0
    if (found) ctx.score(id, found, 'found-killer')
  }
  const against = (id: PlayerId) => state.days.reduce((n, d) => n + Object.values(d.votes).filter((v) => v === id).length, 0)
  const liar = ids.filter((id) => isKiller(state, id) && state.alive.includes(id)).sort((a, b) => against(a) - against(b))[0]
  if (liar) ctx.award(liar, 'liar')
  const eye = ids.filter((id) => state.roles[id] === 'citizen').sort((a, b) => suspicions(state, b) - suspicions(state, a))[0]
  if (eye && suspicions(state, eye) > 0) ctx.award(eye, 'eye')
  const first = state.nights.find((n) => n.died)?.died ?? state.days.find((d) => d.out)?.out
  if (first) ctx.award(first, 'first')
}

const nameOf = (info: Info, id: PlayerId) => info.players.find((p) => p.id === id)?.name ?? ''

const events: Record<NonNullable<State['news']>['kind'], string> = {
  first: 'The first night has passed. Nobody dies on it, but the killers have met.',
  quiet: 'A night in which nobody died.',
  saved: 'A night in which the killers came for somebody and the doctor was there. Nobody knows for whom.',
  died: 'In the morning these people were dead.',
  lost: 'These people had to leave the game and are gone from the town.',
  out: 'The town voted, and this person has to leave.',
  tie: 'The town voted, it was a tie, and nobody has to leave.',
  spared: 'The town voted to send nobody away.',
}

/**
 * Lets the narrator tell what happened. It gets public facts and nothing else: not the names of the living
 * either, so it can't point at anyone even by accident.
 */
function tell(state: State, ctx: Ctx, tag: string, seconds: number): void {
  const { kind, who } = state.news!
  const named = (id: PlayerId) => ({ name: nameOf(ctx, id), ...(ctx.options.reveal === 'end' ? {} : { was: state.roles[id] }) })
  ctx.say(null)
  ctx.ask('tell', {
    system: tellPrompt(ctx.lang),
    input: { event: events[kind], night: state.night, who: who.map(named), stillAlive: state.alive.length, before: state.told.slice(-4) },
    seconds,
    tag,
    // The phones show the fact by themselves, so no story is fine too.
    fallback: { text: '' },
  })
}

function tellAll(state: State, ctx: Ctx, seconds: number): void {
  const n = (id: PlayerId | null | undefined) => (id ? nameOf(ctx, id) : null)
  const picked = (night: State['nights'][number], role: Role) =>
    Object.entries(night.picks).filter(([id]) => state.roles[id] === role).map(([id, target]) => ({ by: n(id), chose: n(target) }))
  ctx.say(null)
  ctx.ask('tale', {
    system: talePrompt(ctx.lang),
    input: {
      winners: state.won === 'mafia' ? 'the mafia' : 'the town',
      roles: Object.entries(state.roles).map(([id, role]) => ({ name: n(id), role, survived: state.alive.includes(id) })),
      nights: state.nights.map((night, i) => ({
        night: i + 1, killersWanted: n(night.victim), died: n(night.died), savedByTheDoctor: night.saved,
        detective: picked(night, 'detective')[0]?.chose ?? null, doctor: picked(night, 'doctor')[0]?.chose ?? null,
      })),
      days: state.days.map((day, i) => ({
        day: i + 1, sentAway: n(day.out),
        votes: Object.entries(day.votes).map(([id, target]) => ({ by: n(id), for: target === NOBODY ? 'nobody' : n(target) })),
      })),
    },
    seconds,
    fallback: { text: ctx.random.pick(endings[ctx.lang][state.won ?? 'town']) },
  })
}

const present = (ids: readonly PlayerId[], info: Info) => ids.filter((id) => info.present.includes(id))

/** Long enough to read the whole story, and the narrator's version of it. */
const STORY_S = 40

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()
const goodText = (text: string, most: number, lang: Info['lang']) => tidy(text).length >= 20 && tidy(text).length <= most && inLanguage(text, lang)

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
    const killers = killersFor(ids.length)
    const cards = ids.map((_, i): Role => (i < killers ? 'killer' : i === killers ? 'detective' : i === killers + 1 ? 'doctor' : 'citizen'))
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
      missed: {},
      news: null,
      won: null,
      told: [],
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
        ctx.say(null)
        state.away = state.alive.filter((id) => !ctx.present.includes(id))
      },
      who: (state) => state.alive,
      moves: {
        choose: {
          input: z.object({ target: z.string() }),
          change: true,
          seenBy: (state, player) => (isKiller(state, player) ? state.alive.filter((id) => isKiller(state, id)) : []),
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
      // The story may still come while people talk, for a model that takes its time.
      start: (state, ctx) => tell(state, ctx, `night ${state.night}`, state.won ? 11 : 60),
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
      start(state, ctx) {
        ctx.say(null)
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
      start: (state, ctx) => tell(state, ctx, `day ${state.night}`, 11),
      end: (state) => (state.won ? 'story' : 'night'),
    },

    story: {
      seconds: STORY_S,
      cue: 'end',
      start(state, ctx) {
        rewards(state, ctx)
        tellAll(state, ctx, STORY_S - 5)
      },
      scoreboard: true,
      end(state, ctx) {
        const winners = Object.keys(state.roles).filter((id) => hasWon(state, id))
        ctx.finish({ winners })
      },
    },
  },

  asks: {
    tell: {
      shape: z.object({ text: z.string() }),
      check: (_state, { text }, { lang }) => goodText(text, 360, lang),
      run(state, { data, live, tag }, ctx) {
        const now = ctx.phase === 'verdict' ? `day ${state.night}` : ctx.phase === 'morning' || ctx.phase === 'talk' ? `night ${state.night}` : null
        if (!live || tag !== now) return // nothing to tell, or about something that's over
        state.told.push(tidy(data.text))
        ctx.say(tidy(data.text))
      },
    },
    tale: {
      shape: z.object({ text: z.string() }),
      check: (_state, { text }, { lang }) => goodText(text, 680, lang),
      run: (_state, { data }, ctx) => ctx.say(tidy(data.text)),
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
      /** How many there are of each role. Everybody knows that from the start. */
      cast: Object.values(state.roles).reduce((n, r) => ({ ...n, [r]: n[r] + 1 }), { killer: 0, detective: 0, doctor: 0, citizen: 0 }),
      /** Roles that are public now. */
      roles: Object.fromEntries(Object.entries(state.roles).filter(([id]) => shown(id))),
      /** The other killers, for a killer. */
      partners: player && role === 'killer' ? Object.keys(state.roles).filter((id) => id !== player && isKiller(state, id)) : [],
      targets: night && living ? targetsOf(state, player) : [],
      pick: (night && player && state.picks[player]) || null,
      partnerPicks: night && living && role === 'killer' ? Object.fromEntries(Object.entries(state.picks).filter(([id]) => isKiller(state, id))) : {},
      /** Whom the doctor can't protect tonight, because they did last night. */
      guarded: night && living && role === 'doctor' ? state.guarded : null,
      /** What the detective learned last night. Everyone else gets a line of the same length from the screen. */
      checked: role === 'detective' && phase === 'morning' && checked ? { who: checked, killer: isKiller(state, checked) } : null,
      /** Everything the detective knows, each person once, in the order it was learned. */
      known: role === 'detective' ? [...new Set(state.nights.map((n) => n.picks[player!]).filter((t) => t !== undefined))].map((who) => ({ who, killer: isKiller(state, who) })) : [],
      news: phase === 'morning' || phase === 'verdict' ? state.news : null,
      mayVote: player !== null && phase === 'vote' && (living || state.lastVote.includes(player)),
      hasLastVote: player !== null && state.lastVote.includes(player),
      vote: (phase === 'vote' && player && state.votes[player]) || null,
      votes: phase === 'verdict' ? state.days.at(-1)!.votes : null,
      won: phase === 'story' ? state.won : null,
      story: story ? { nights: state.nights, days: state.days } : null,
    }
  },

  /** The same town as far as this viewer knows, with everybody else's cards dealt again. */
  twin(state, { player, phase, options }, random) {
    if (phase === 'story') return state
    const twin = structuredClone(state)
    const me = player ? state.roles[player] : null
    const mine = state.nights.map((n) => n.picks[player ?? '']).concat(state.picks[player ?? '']) as (PlayerId | undefined)[]
    // What this viewer knows for sure has to stay.
    const fixed = (id: PlayerId) =>
      id === player ||
      (me === 'killer' && isKiller(state, id)) ||
      (me === 'detective' && mine.includes(id)) ||
      (options.reveal !== 'end' && !state.alive.includes(id))
    const free = Object.keys(state.roles).filter((id) => !fixed(id))
    const cards = random.shuffle(free.map((id) => state.roles[id]!))
    free.forEach((id, i) => {
      twin.roles[id] = cards[i]!
    })
    const other = (picks: Record<PlayerId, PlayerId>, partners: boolean) => {
      for (const id of Object.keys(picks)) {
        if (id !== player && !(partners && me === 'killer' && isKiller(state, id))) picks[id] = random.pick(Object.keys(state.roles))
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
    twin.won = state.won && 'town'
    return twin
  },

  guide: {
    play: `Mafia. view.role is your secret role: killer, detective, doctor or citizen. Killers kill someone every night, the town votes someone out every day. The town wins when no killers are left, the mafia wins when its killers are half of the living. view.cast says how many there are of each role.
Phase "deal": read your role, then "ready".
Phase "night": everyone chooses one person from view.targets. Killers a victim (view.partners are the other killers, view.partnerPicks what they chose), the detective someone to check (view.known is what they know so far), the doctor someone to protect (not view.guarded again), a citizen who they suspect.
Phase "morning": view.news says what happened. For the detective, view.checked is the answer.
Phase "talk": people talk in the room, and you can't hear them. Use "ready" when you have made up your mind.
Phase "vote": vote for someone to leave, or "nobody". The dead have one last vote, and otherwise stay silent.
Only those on the winning side who are still alive get points.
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
