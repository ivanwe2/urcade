import { createRequire } from 'node:module'

/** Keeps this computer awake for as long as it runs. It ends with Urcade by itself. */
export function awakeCommand(platform: string, pid: number): string[] | null {
  if (platform === 'darwin') return ['caffeinate', '-i', '-w', String(pid)]
  if (platform === 'linux') {
    return ['systemd-inhibit', '--what=sleep:idle', '--who=Urcade', '--why=A room is open', '--mode=block', 'cat']
  }
  return null // win32 is handled another way, and other systems have nothing
}

type Spawn = (cmd: string[]) => { kill(): void; exited: Promise<number> }

/** A computer that falls asleep takes the room with it. */
export class Awake {
  private readonly platform: string
  private readonly pid: number
  private readonly spawn: Spawn
  private readonly windows: (on: boolean) => void
  private on = false
  private proc: { kill(): void; exited: Promise<number> } | null = null
  /** Once the helper is gone for good, don't keep starting it again. */
  private dead = false

  constructor(o?: { platform?: string; pid?: number; spawn?: Spawn; windows?: (on: boolean) => void }) {
    this.platform = o?.platform ?? process.platform
    this.pid = o?.pid ?? process.pid
    this.spawn = o?.spawn ?? defaultSpawn
    this.windows = o?.windows ?? windowsDefault
  }

  set(on: boolean): void {
    if (on === this.on) return
    this.on = on
    if (this.platform === 'win32') {
      try {
        if (!this.dead) this.windows(on)
      } catch {
        this.dead = true
      }
      return
    }
    if (!on) {
      this.proc?.kill()
      this.proc = null
      return
    }
    if (this.dead) return
    const cmd = awakeCommand(this.platform, this.pid)
    if (!cmd) return
    try {
      const proc = this.spawn(cmd)
      this.proc = proc
      // It ended without us: it isn't allowed to, for example. One we ended ourselves says goodbye late.
      void proc.exited.then(() => {
        if (this.proc === proc) this.dead = true
      })
    } catch {
      this.dead = true // the program isn't installed
    }
  }
}

function defaultSpawn(cmd: string[]): { kill(): void; exited: Promise<number> } {
  // stdin 'pipe' so `cat` ends when Urcade ends.
  return Bun.spawn(cmd, { stdin: 'pipe', stdout: 'ignore', stderr: 'ignore' })
}

type FfiModule = {
  dlopen: (path: string, defs: Record<string, { args: unknown[]; returns: unknown }>) => {
    symbols: Record<string, (arg: number) => number>
  }
}
let ffi: FfiModule | null = null

/** Windows has no helper program, so it asks the system directly. */
function windowsDefault(on: boolean): void {
  const loaded = (ffi ??= createRequire(import.meta.url)('bun:ffi') as FfiModule)
  const lib = loaded.dlopen('kernel32.dll', { SetThreadExecutionState: { args: ['u32'], returns: 'u32' } })
  lib.symbols.SetThreadExecutionState!(on ? 0x80000001 : 0x80000000)
}
