/** Where an address somebody is typing leads. null while it's none yet. */
export function leadsTo(typed: string): { host: string; home: boolean } | null {
  const text = typed.trim()
  if (!text) return null
  const full = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`
  if (!URL.canParse(full)) return null
  const host = new URL(full).hostname
  return host ? { host, home: isHome(host) } : null
}

/** Only what can't be anywhere else. "Stays at home" is a promise, so everything in doubt is away. */
function isHome(host: string): boolean {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split('.').map(Number) as [number, number]
    return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)
  }
  if (host.startsWith('[')) return host === '[::1]' || /^\[f[cd]/.test(host)
  return host === 'localhost' || !host.includes('.') || /\.(local|lan|home\.arpa)$/.test(host)
}
