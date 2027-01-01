import { Refused, type Game, type PlayerId } from '@urcade/sdk'
import { cleanName, nameKey } from './names.ts'
import { gameTime, GameError, Play } from './play.ts'
import { EMPTY_MS, GRACE_MS, MAX_AGENTS, MAX_SEATS, type HostCommand, type Room, type RoomEvent, type Seat, type StepResult } from './room.ts'

export type Games = Readonly<Record<string, Game>>

const RECENT_MOVES = 20

/**
 * Everything that can happen to a room goes through here. It never changes the room it was given,
 * reads no clock and sends nothing: the caller saves the new room, then acts on the rest.
 */
export function step(before: Room, event: RoomEvent, now: number, games: Games): StepResult {
  const out: StepResult = { room: copy(before), asks: [], bye: [] }

  if (event.type === 'restart') stopForRestart(out.room, event.aliveAt, now)

  // Time first: a move that comes after the end of a phase is late, even if the alarm is later still.
  inGame(out, games, now, (play) => {
    sweep(out.room, now, play)
    if (out.room.status === 'playing') play?.settle()
  })

  try {
    handle(out, event, now, games)
  } catch (e) {
    if (!(e instanceof Refused)) throw e
    out.refused = e.code
  }

  inGame(out, games, now, (play) => {
    if (out.room.status === 'playing') play?.settle()
  })
  chooseHost(out.room)
  setClock(out.room, now)
  if (out.room.emptySince !== null && now - out.room.emptySince >= EMPTY_MS) out.closed = true
  return out
}

/** When the room needs an `alarm`, in wall time. null for never. */
export function nextAlarm(room: Room, now: number): number | null {
  const times: number[] = []
  for (const s of room.seats) if (!s.gone && s.awaySince !== null) times.push(s.awaySince + GRACE_MS)
  if (room.emptySince !== null) times.push(room.emptySince + EMPTY_MS)
  const { running, clock } = room
  if (running && clock.since !== null) {
    const wall = (t: number) => clock.since! + (t - clock.passed)
    times.push(wall(running.endsAt), ...running.asks.map((a) => wall(a.deadline)))
    // Everyone may be done already, only the shortest time isn't over.
    if (running.earliest > gameTime(room, now)) times.push(wall(running.earliest))
  }
  return times.length ? Math.min(...times) : null
}

/** Runs part of a game. A mistake in its code ends the game, never the room. */
function inGame(out: StepResult, games: Games, now: number, run: (play: Play | null) => void): void {
  const { room } = out
  const game = room.running && games[room.running.id]
  const play = game ? new Play(game, room, now) : null
  try {
    if (room.running && !game) throw new GameError(`there is no game "${room.running.id}"`)
    run(play)
    if (play) collect(out, play)
  } catch (e) {
    if (e instanceof Refused) throw e
    out.error = e instanceof Error ? e : new Error(String(e))
    room.broke = room.running?.id ?? null
    endGame(room)
  }
}

/** What a game wants from the hub. */
function collect(out: StepResult, play: Play): void {
  out.asks.push(...play.asks)
  if (play.used.length > 0) out.used = { game: play.game.id, ids: [...(out.used?.ids ?? []), ...play.used] }
}

function endGame(room: Room): void {
  room.running = null
  room.status = 'lobby'
  for (const s of room.seats) s.watching = false
}

/**
 * Through JSON, exactly like saving and loading. structuredClone would keep two names for one object
 * together, and a game could work until the first restart and not after.
 */
function copy(room: Room): Room {
  return JSON.parse(JSON.stringify(room))
}

const isHere = (s: Seat) => !s.gone && s.device !== null
const isBetween = (room: Room) => room.status === 'lobby' || room.status === 'results'

function seatOf(room: Room, device: string): Seat | undefined {
  return room.seats.find((s) => s.device === device)
}

/** Those who have been away for too long are gone. */
function sweep(room: Room, now: number, play: Play | null): void {
  for (const s of room.seats) {
    if (s.gone || s.awaySince === null || now - s.awaySince < GRACE_MS) continue
    s.gone = true
    if (play && room.running?.players.includes(s.id)) play.left(s.id)
  }
}

function chooseHost(room: Room): void {
  const here = room.seats.filter((s) => isHere(s) && !s.agent)
  const best = here.find((s) => s.mayHost) ?? here.find((s) => s.id === room.host) ?? here[0]
  if (best) room.host = best.id
  else if (!room.seats.some((s) => s.id === room.host && s.device !== null)) room.host = null
}

/** Game time runs only while a person is there to play. Agents alone would play on all night. */
function setClock(room: Room, now: number): void {
  const someone = room.seats.some((s) => s.connected && !s.agent)
  const run = room.status === 'playing' && someone
  if (run && room.clock.since === null) room.clock.since = now
  if (!run && room.clock.since !== null) room.clock = { passed: gameTime(room, now), since: null }
  room.emptySince = someone ? null : (room.emptySince ?? now)
}

function stopForRestart(room: Room, aliveAt: number, now: number): void {
  if (room.clock.since !== null) {
    room.clock = { passed: gameTime(room, Math.min(aliveAt, now)), since: null }
  }
  // Nobody can come back while the hub is down, so that time doesn't count as being away.
  const down = Math.max(0, now - aliveAt)
  for (const s of room.seats) {
    if (s.connected) s.awaySince = now
    else if (s.awaySince !== null && !s.gone) s.awaySince = Math.min(now, s.awaySince + down)
    s.connected = false
  }
  room.emptySince = room.emptySince === null ? now : Math.min(now, room.emptySince + down)
}

function arrive(out: StepResult, seat: Seat, now: number, games: Games): void {
  const wasGone = seat.gone
  seat.connected = true
  seat.awaySince = null
  seat.gone = false
  if (wasGone && out.room.running?.players.includes(seat.id)) {
    inGame(out, games, now, (play) => play?.back(seat.id))
  }
}

function handle(out: StepResult, event: RoomEvent, now: number, games: Games): void {
  const { room } = out
  switch (event.type) {
    case 'alarm':
      return

    case 'invite': {
      // An invitation nobody has used is replaced, so the host can simply ask for a new one.
      const seated = room.agents.filter((d) => seatOf(room, d))
      if (seated.length >= MAX_AGENTS) throw new Refused('too-many-agents')
      room.agents = [...seated, event.device]
      return
    }

    case 'broke':
      if (!room.running) return
      room.broke = room.running.id
      return endGame(room)

    case 'restart':
      return inGame(out, games, now, (play) => {
        if (play) out.asks.push(...room.running!.asks.map((a) => play.askOut(a)))
      })

    case 'join': {
      if (room.banned.includes(event.device)) throw new Refused('removed')
      const mine = seatOf(room, event.device)
      const between = isBetween(room)
      if (mine && !between) return arrive(out, mine, now, games)
      const agent = room.agents.includes(event.device)
      if (!mine && room.locked && !agent) throw new Refused('locked')
      const name = cleanName(event.name)
      if (!name) throw new Refused('bad-name')
      if (!/^[a-z0-9-]{1,24}$/.test(event.avatar)) throw new Refused('bad-avatar')
      const key = nameKey(name)
      if (room.seats.some((s) => s !== mine && s.device !== null && nameKey(s.name) === key)) throw new Refused('name-taken')
      if (mine) {
        mine.name = name
        mine.avatar = event.avatar
        return arrive(out, mine, now, games)
      }
      if (room.seats.filter((s) => s.device !== null).length >= MAX_SEATS) throw new Refused('full')
      room.seats.push({
        id: `p${room.nextSeat++}`,
        name,
        avatar: event.avatar,
        device: event.device,
        connected: true,
        awaySince: null,
        gone: false,
        watching: !between,
        mayHost: event.mayHost ?? false,
        agent,
        recent: [],
      })
      return
    }

    case 'connect': {
      const seat = seatOf(room, event.device)
      if (!seat) throw new Refused(room.banned.includes(event.device) ? 'removed' : 'no-seat')
      return arrive(out, seat, now, games)
    }

    case 'disconnect': {
      const seat = seatOf(room, event.device)
      if (!seat?.connected) return
      seat.connected = false
      seat.awaySince = now
      return
    }

    case 'handover': {
      const seat = room.seats.find((s) => s.id === event.seat && s.device !== null)
      if (!seat) throw new Refused('no-seat')
      if (room.banned.includes(event.device)) throw new Refused('removed')
      if (seat.device === event.device) return arrive(out, seat, now, games)
      if (seatOf(room, event.device)) throw new Refused('has-seat')
      out.bye.push({ device: seat.device!, why: 'moved' })
      seat.device = event.device
      return arrive(out, seat, now, games)
    }

    case 'move':
      return move(out, event, now, games)

    case 'wish': {
      const seat = seatOf(room, event.device)
      if (!seat) throw new Refused('no-seat')
      if (seat.agent || !isBetween(room)) throw new Refused('not-now')
      if (event.game !== null && !Object.hasOwn(games, event.game)) throw new Refused('no-game')
      seat.wish = event.game
      return
    }

    case 'reply': {
      if (!room.running?.asks.some((a) => a.id === event.ask)) return
      return inGame(out, games, now, (play) => play?.reply(event.ask, event.data))
    }

    case 'host': {
      const seat = seatOf(room, event.device)
      if (!seat || seat.id !== room.host) throw new Refused('not-host')
      return command(out, event.command, seat.id, now, games, event.used)
    }
  }
}

function move(out: StepResult, event: Extract<RoomEvent, { type: 'move' }>, now: number, games: Games): void {
  const seat = seatOf(out.room, event.device)
  if (!seat) throw new Refused('no-seat')
  if (seat.recent.includes(event.id)) return // sent again after a dropped connection
  if (out.room.status === 'paused') throw new Refused('paused')
  const { running } = out.room
  if (!running) throw new Refused('not-now')
  if (!running.players.includes(seat.id)) throw new Refused('watching')

  // The game works on a copy, so a move that's turned down leaves nothing behind.
  const room = copy(out.room)
  const play = new Play(games[running.id]!, room, now)
  try {
    play.move(seat.id, event.phaseNo, event.move, event.input)
  } catch (e) {
    if (e instanceof Refused) throw e
    // One bad move isn't worth ending the game for.
    out.error = e instanceof Error ? e : new Error(String(e))
    throw new Refused('game-error')
  }
  const mine = room.seats.find((s) => s.id === seat.id)!
  mine.recent = [...mine.recent, event.id].slice(-RECENT_MOVES)
  out.room = room
  collect(out, play)
}

function command(out: StepResult, cmd: HostCommand, me: PlayerId, now: number, games: Games, used?: readonly string[]): void {
  const { room } = out
  const between = isBetween(room)
  switch (cmd.do) {
    case 'choose': {
      if (!between) throw new Refused('not-now')
      const game = Object.hasOwn(games, cmd.game) ? games[cmd.game] : undefined
      if (!game) throw new Refused('no-game')
      const options: Record<string, string> = {}
      for (const [id, option] of Object.entries(game.options ?? {})) {
        const value = cmd.options?.[id]
        options[id] = value !== undefined && Object.hasOwn(option.values, value) ? value : option.default
      }
      room.chosen = { game: game.id, options }
      return
    }

    case 'start': {
      if (!between) throw new Refused('not-now')
      const game = room.chosen && games[room.chosen.game]
      if (!room.chosen || !game) throw new Refused('no-game')
      const players = room.seats.filter(isHere).map((s) => s.id)
      if (players.length < game.players[0]) throw new Refused('too-few')
      if (players.length > game.players[1]) throw new Refused('too-many')
      for (const s of room.seats) Object.assign(s, { watching: false, wish: null })
      room.results = null
      room.broke = null
      room.status = 'playing'
      setClock(room, now)
      const { chosen } = room
      const play = new Play(game, room, now)
      try {
        play.start(chosen.options, players, [play.draw(), play.draw(), play.draw(), play.draw()], used)
        collect(out, play)
      } catch (e) {
        out.error = e instanceof Error ? e : new Error(String(e))
        room.broke = game.id
        endGame(room)
      }
      return
    }

    case 'pause':
      if (room.status !== 'playing') throw new Refused('not-now')
      room.status = 'paused'
      return

    case 'resume':
      if (room.status !== 'paused') throw new Refused('not-now')
      room.status = 'playing'
      return

    case 'skip':
      if (room.status !== 'playing') throw new Refused('not-now')
      if (cmd.no !== undefined && cmd.no !== room.running?.phaseNo) throw new Refused('too-late')
      return inGame(out, games, now, (play) => play?.skip())

    case 'end':
      if (!room.running) throw new Refused('not-now')
      return endGame(room)

    case 'lobby':
      if (room.status !== 'results') throw new Refused('not-now')
      room.status = 'lobby'
      room.results = null
      return

    case 'lock':
      room.locked = cmd.on
      return

    case 'lang':
      if (!between) throw new Refused('not-now')
      room.lang = cmd.lang
      return

    case 'remove': {
      const seat = room.seats.find((s) => s.id === cmd.seat && s.device !== null)
      if (!seat || seat.id === me) throw new Refused('no-seat')
      const wasHere = !seat.gone
      out.bye.push({ device: seat.device!, why: 'removed' })
      room.banned.push(seat.device!)
      Object.assign(seat, { device: null, connected: false, awaySince: null, gone: true })
      if (wasHere && room.running?.players.includes(seat.id)) inGame(out, games, now, (play) => play?.left(seat.id))
      return
    }
  }
}
