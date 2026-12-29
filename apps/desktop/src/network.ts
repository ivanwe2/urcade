import { createSocket } from 'node:dgram'
import { connect } from 'node:net'
import { networkInterfaces } from 'node:os'

type Interfaces = Record<string, { address: string; family: string; internal: boolean }[] | undefined>

/** Networks inside this computer, and VPNs. No phone at home is in one of those. */
const NOT_HOME = /^(docker|br-|veth|virbr|vmnet|vboxnet|vethernet|virtualbox|vmware|tailscale|zt|wg|tun|tap|utun|ppp|nordlynx|proton|podman|cni|lxc|lxd|bridge)/i
/** A home network's own addresses. Never one the whole internet can reach. */
const HOME = [/^192\.168\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./]

/** This computer's address on the Wi-Fi at home, or null. `towards` is the one it uses to get outside. */
export function homeAddress(interfaces: Interfaces, towards: string | null): string | null {
  const found = Object.entries(interfaces)
    .filter(([name]) => !NOT_HOME.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && HOME.some((h) => h.test(a.address)))
    .map((a) => a.address)
  if (towards !== null && found.includes(towards)) return towards
  return HOME.flatMap((h) => found.filter((a) => h.test(a)))[0] ?? null
}

/** The address this computer would use to get outside. Nothing is sent. */
function towardsOutside(): Promise<string | null> {
  return new Promise((resolve) => {
    const s = createSocket('udp4')
    const done = (address: string | null) => {
      s.close()
      resolve(address)
    }
    s.once('error', () => done(null))
    s.connect(9, '192.0.2.1', () => done(s.address().address)) // an address nobody has
  })
}

export async function findHomeAddress(): Promise<string | null> {
  return homeAddress(networkInterfaces() as Interfaces, await towardsOutside())
}

/**
 * Whether something already answers to this port on this computer. Asking to use the port isn't enough: on
 * macOS and Windows two programs can have the same one, and "localhost" would lead to either of them.
 */
export async function taken(port: number): Promise<boolean> {
  const answers = (host: string) =>
    new Promise<boolean>((resolve) => {
      const s = connect({ host, port })
      const done = (yes: boolean) => {
        s.destroy()
        resolve(yes)
      }
      s.setTimeout(500, () => done(false))
      s.once('connect', () => done(true))
      s.once('error', () => done(false))
    })
  return (await Promise.all([answers('127.0.0.1'), answers('::1')])).includes(true)
}
