import { Resolver, resolve4, resolveNs } from 'node:dns/promises'

/**
 * Whether the internet can find a name. A new public address needs a while until it's in the DNS: usually
 * seconds, on a busy evening up to half an hour. "no" only when the servers in charge say there's no such name.
 */
export type Known = 'yes' | 'no' | 'unsure'

type Options = {
  /** The name servers in charge of a domain, as IP addresses. */
  serversOf?: (domain: string) => Promise<string[]>
  timeoutMs?: number
}

/**
 * Asks the servers in charge directly. A normal DNS server, such as the router's, would remember a "no" for
 * minutes, and keep the phones on the same Wi-Fi out after the address has long been working.
 */
export async function known(name: string, o: Options = {}): Promise<Known> {
  const domain = name.split('.').slice(-2).join('.')
  const servers = await (o.serversOf ?? serversOf)(domain).catch(() => [])
  const answers = await Promise.all(
    servers.map(async (server): Promise<Known> => {
      const resolver = new Resolver({ timeout: o.timeoutMs ?? 2000, tries: 2 })
      try {
        resolver.setServers([server])
        return (await resolver.resolve4(name)).length > 0 ? 'yes' : 'unsure'
      } catch (e) {
        return (e as { code?: string }).code === 'ENOTFOUND' ? 'no' : 'unsure'
      }
    }),
  )
  return answers.includes('no') ? 'no' : answers.includes('yes') ? 'yes' : 'unsure'
}

async function serversOf(domain: string): Promise<string[]> {
  const names = (await resolveNs(domain)).slice(0, 2)
  return (await Promise.all(names.map((n) => resolve4(n).catch(() => [])))).flatMap((ips) => ips.slice(0, 1))
}

/**
 * Whether Urcade is what answers there, all the way through the internet. Somebody else's answer is a "no",
 * such as Cloudflare's own page when the tunnel is down. No answer at all can be our own network's fault.
 */
export async function answers(url: string): Promise<Known> {
  try {
    const res = await fetch(new URL('/healthz', url), { redirect: 'manual', signal: AbortSignal.timeout(5000) })
    return res.status === 200 && (await res.text()).trim() === 'ok' ? 'yes' : 'no'
  } catch {
    return 'unsure'
  }
}
