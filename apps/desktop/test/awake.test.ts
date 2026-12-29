import { describe, expect, test } from 'bun:test'
import { Awake, awakeCommand } from '../src/awake.ts'

describe('awakeCommand', () => {
  test('on macOS it uses caffeinate for this process', () => {
    expect(awakeCommand('darwin', 42)).toEqual(['caffeinate', '-i', '-w', '42'])
  })

  test('on Linux it uses systemd-inhibit with cat', () => {
    expect(awakeCommand('linux', 42)).toEqual([
      'systemd-inhibit',
      '--what=sleep:idle',
      '--who=Urcade',
      '--why=A room is open',
      '--mode=block',
      'cat',
    ])
  })

  test('on Windows and elsewhere there is no command', () => {
    expect(awakeCommand('win32', 42)).toBeNull()
    expect(awakeCommand('freebsd', 42)).toBeNull()
  })
})

describe('Awake', () => {
  /** A fake helper that stays running until killed, or ends when told. */
  const fake = () => {
    const calls: string[][] = []
    const procs: { kill(): void; exited: Promise<number> }[] = []
    let resolve: ((code: number) => void) | undefined
    const spawn = (cmd: string[]) => {
      calls.push(cmd)
      const proc = {
        kill() {
          resolve?.(0)
        },
        exited: new Promise<number>((r) => {
          resolve = r
        }),
      }
      procs.push(proc)
      return proc
    }
    return { calls, procs, spawn, end: (code = 0) => resolve?.(code) }
  }

  test('set(true) starts the command once, and again with the same value does nothing', () => {
    const f = fake()
    const a = new Awake({ platform: 'linux', pid: 42, spawn: f.spawn })
    a.set(true)
    a.set(true)
    expect(f.calls).toEqual([
      ['systemd-inhibit', '--what=sleep:idle', '--who=Urcade', '--why=A room is open', '--mode=block', 'cat'],
    ])
  })

  test('set(false) kills it, and again with the same value does nothing', () => {
    const f = fake()
    const a = new Awake({ platform: 'linux', pid: 42, spawn: f.spawn })
    a.set(true)
    a.set(false)
    a.set(false)
    expect(f.procs).toHaveLength(1)
    expect(f.calls).toHaveLength(1)
  })

  test('it starts again after being turned off', () => {
    const f = fake()
    const a = new Awake({ platform: 'linux', pid: 42, spawn: f.spawn })
    a.set(true)
    a.set(false)
    a.set(true)
    expect(f.calls).toHaveLength(2)
  })

  test('off and on again: the first helper leaving is not the second one failing', async () => {
    const ends: (() => void)[] = []
    let started = 0
    const spawn = () => {
      started++
      const { promise, resolve } = Promise.withResolvers<number>()
      ends.push(() => resolve(0))
      return { kill() {}, exited: promise }
    }
    const a = new Awake({ platform: 'linux', pid: 42, spawn })
    a.set(true)
    a.set(false)
    a.set(true)
    ends[0]!()
    await Bun.sleep(1)
    a.set(false)
    a.set(true)
    expect(started).toBe(3)
  })

  test('when the helper ends by itself it stops trying until started again', async () => {
    const f = fake()
    const a = new Awake({ platform: 'linux', pid: 42, spawn: f.spawn })
    a.set(true)
    f.end()
    await Bun.sleep(10)
    a.set(false)
    a.set(true)
    expect(f.calls).toHaveLength(1)
  })

  test('when starting throws it stops trying until started again', () => {
    let tries = 0
    const spawn = () => {
      tries++
      throw new Error('not installed')
    }
    const a = new Awake({ platform: 'linux', pid: 42, spawn })
    a.set(true)
    a.set(false)
    a.set(true)
    expect(tries).toBe(1)
  })

  test('on Windows it calls windows once per change instead', () => {
    const seen: boolean[] = []
    const a = new Awake({ platform: 'win32', windows: (on) => seen.push(on) })
    a.set(true)
    a.set(true)
    a.set(false)
    expect(seen).toEqual([true, false])
  })

  test('on Windows a throwing windows call is ignored and not tried again', () => {
    let tries = 0
    const a = new Awake({
      platform: 'win32',
      windows: () => {
        tries++
        throw new Error('no kernel32')
      },
    })
    a.set(true)
    a.set(true)
    a.set(false)
    a.set(true)
    expect(tries).toBe(1)
  })

  test('on a system with no command it does nothing', () => {
    const f = fake()
    const a = new Awake({ platform: 'freebsd', pid: 42, spawn: f.spawn })
    a.set(true)
    a.set(false)
    expect(f.calls).toHaveLength(0)
  })
})
