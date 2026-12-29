/** Only the characters a plain address needs, so a bad one can't smuggle in a flag. */
const SAFE_URL = /^[a-zA-Z0-9:\/._\-#?=&%\[\]]+$/

export function browserCommand(platform: string, env: Record<string, string | undefined>, url: string): string[] | null {
  if (!url.startsWith('http://') && !url.startsWith('https://')) throw new Error(`not an http(s) url: ${url}`)
  if (!SAFE_URL.test(url)) throw new Error(`url has a character we don't allow: ${url}`)
  if (platform === 'win32') return ['rundll32', 'url.dll,FileProtocolHandler', url]
  if (platform === 'darwin') return ['open', url]
  // Without a screen there is nothing for the browser to show.
  if (!env.DISPLAY && !env.WAYLAND_DISPLAY) return null
  return ['xdg-open', url]
}

type Spawn = (cmd: string[]) => { exited: Promise<number> }

/** Opens the url in the browser, and says whether it worked. Never throws. */
export async function openBrowser(
  url: string,
  o?: { platform?: string; env?: Record<string, string | undefined>; spawn?: Spawn },
): Promise<boolean> {
  let cmd: string[] | null
  try {
    cmd = browserCommand(o?.platform ?? process.platform, o?.env ?? process.env, url)
  } catch {
    return false
  }
  if (!cmd) return false
  let proc: { exited: Promise<number> }
  try {
    proc = (o?.spawn ?? defaultSpawn)(cmd)
  } catch {
    return false // the program isn't installed
  }
  // A browser that stays open has done its job, so don't wait for it to close.
  return Promise.race([proc.exited.then((code) => code === 0), Bun.sleep(3000).then(() => true)])
}

function defaultSpawn(cmd: string[]): { exited: Promise<number> } {
  return Bun.spawn(cmd, { stdin: 'ignore', stdout: 'ignore', stderr: 'ignore' })
}
