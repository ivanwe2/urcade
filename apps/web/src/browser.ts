import type { Lang } from '@urcade/sdk'
import { useEffect, useState, useSyncExternalStore } from 'react'

// Language of this phone's buttons

let lang: Lang = (read('lang') as Lang | null) ?? (navigator.languages.some((l) => l.startsWith('bg')) ? 'bg' : 'en')
const listeners = new Set<() => void>()
document.documentElement.lang = lang

export function setLang(next: Lang): void {
  lang = next
  write('lang', next)
  document.documentElement.lang = next
  for (const f of listeners) f()
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f)
      return () => listeners.delete(f)
    },
    () => lang,
  )
}

// What this phone remembers. Private windows may refuse, and then it just forgets.

export function read(key: string): string | null {
  try {
    return localStorage.getItem(`urcade.${key}`)
  } catch {
    return null
  }
}

export function write(key: string, value: string): void {
  try {
    localStorage.setItem(`urcade.${key}`, value)
  } catch {
    // Not remembered. Nothing depends on it.
  }
}

/** Sound on this phone. Off until somebody wants it, except for the host: one phone is enough for a room. */
export function useSound(isHost: boolean): [boolean, (on: boolean) => void] {
  const [choice, setChoice] = useState(() => read('sound'))
  return [
    choice === null ? isHost : choice === 'on',
    (on) => {
      write('sound', on ? 'on' : 'off')
      setChoice(on ? 'on' : 'off')
    },
  ]
}

/** Keeps the screen on while `on`. The browser lets go of it whenever the page is hidden. */
export function useWakeLock(on: boolean): void {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let over = false
    const ask = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const got = await navigator.wakeLock.request('screen')
        if (over) void got.release()
        else lock = got
      } catch {
        // Low battery, or plain HTTP. The game works, the screen may dim.
      }
    }
    void ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      over = true
      document.removeEventListener('visibilitychange', ask)
      void lock?.release()
    }
  }, [on])
}

/** Chat apps open links in a browser of their own, which forgets cookies and can't keep the screen on. */
export function inAppBrowser(ua = navigator.userAgent): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|Viber|Line\/|MicroMessenger|Snapchat|TikTok|musical_ly|Twitter|LinkedInApp/i.test(ua)
}

/** Android can jump to the real browser with a link. iPhones can only copy it. */
export function realBrowserLink(url: string, ua = navigator.userAgent): string | null {
  if (!/Android/i.test(ua)) return null
  const { host, pathname, search, hash, protocol } = new URL(url)
  return `intent://${host}${pathname}${search}${hash}#Intent;scheme=${protocol.slice(0, -1)};action=android.intent.action.VIEW;end`
}

export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Plain HTTP has no clipboard. The old way still works there.
    const field = document.createElement('textarea')
    field.value = text
    document.body.append(field)
    field.select()
    const done = document.execCommand('copy')
    field.remove()
    return done
  }
}

export function go(path: string): void {
  history.pushState(null, '', path)
  dispatchEvent(new PopStateEvent('popstate'))
}

export function usePath(): string {
  return useSyncExternalStore(
    (f) => {
      addEventListener('popstate', f)
      return () => removeEventListener('popstate', f)
    },
    () => location.pathname,
  )
}
