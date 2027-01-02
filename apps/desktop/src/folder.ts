import { posix, win32 } from 'node:path'

export type System = { platform: string; env: Record<string, string | undefined>; home: string }

/** Where Urcade keeps its data, in the shape each system expects. */
export function dataFolder(s: System): string {
  if (s.platform === 'win32') {
    const local = s.env.LOCALAPPDATA
    // A relative value would land somewhere odd, so fall back to the home folder.
    if (local && win32.isAbsolute(local)) return win32.join(local, 'Urcade')
    return win32.join(s.home, 'AppData', 'Local', 'Urcade')
  }
  if (s.platform === 'darwin') return posix.join(s.home, 'Library', 'Application Support', 'Urcade')
  const xdg = s.env.XDG_DATA_HOME
  if (xdg && posix.isAbsolute(xdg)) return posix.join(xdg, 'urcade')
  return posix.join(s.home, '.local', 'share', 'urcade')
}
