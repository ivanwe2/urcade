// Writes tools/cloudflared.json for the version in compose.yaml: bun tools/cloudflared.ts
// The checksums are GitHub's own, of the files in Cloudflare's release.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import known from './cloudflared.json'

const version = /cloudflare\/cloudflared:([\d.]+)@/.exec(readFileSync(join(import.meta.dir, '../compose.yaml'), 'utf8'))?.[1]
if (!version) throw new Error('No version of cloudflared in compose.yaml')
const res = await fetch(`https://api.github.com/repos/cloudflare/cloudflared/releases/tags/${version}`)
if (!res.ok) throw new Error(`GitHub answered ${res.status}`)
const { assets } = (await res.json()) as { assets: { name: string; digest: string | null }[] }
const sha256 = Object.fromEntries(
  Object.keys(known.sha256).map((name) => {
    const digest = assets.find((a) => a.name === name)?.digest
    if (!digest?.startsWith('sha256:')) throw new Error(`No checksum for ${name} in ${version}`)
    return [name, digest.slice(7)]
  }),
)
writeFileSync(join(import.meta.dir, 'cloudflared.json'), `${JSON.stringify({ version, sha256 }, null, 2)}\n`)
console.log(`cloudflared ${version}`)
