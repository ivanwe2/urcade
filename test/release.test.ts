import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { releaseCompose } from '../tools/release-compose.ts'

const image = `ghcr.io/ivanwe2/urcade:1.2.3@sha256:${'a'.repeat(64)}`
const source = readFileSync('compose.yaml', 'utf8')
const parse = (text: string) => Bun.YAML.parse(text) as any
/** What docker compose makes of a text that may hold variables. */
const unescape = (text: string) => text.replaceAll('$$', '$')

test('the released file needs nothing from the repo next to it', () => {
  const out = releaseCompose(source, image)
  const { services, configs } = parse(out)
  expect(services.hub.image).toBe(image)
  expect(services.hub.build).toBeUndefined()
  for (const [name, config] of Object.entries<any>(parse(source).configs)) {
    expect(configs[name].file).toBeUndefined()
    // A lone $ would be taken for a variable and silently vanish.
    expect(configs[name].content.replaceAll('$$', '')).not.toContain('$')
    expect(unescape(configs[name].content)).toBe(readFileSync(config.file, 'utf8'))
  }
  // Nothing else may point into a folder that isn't there.
  expect(out).not.toMatch(/\.\/|build:/)
})

test('besides that it is the file we develop with', () => {
  const [ours, released] = [parse(source), parse(releaseCompose(source, image))]
  delete ours.services.hub.build
  delete released.services.hub.image
  delete ours.configs
  delete released.configs
  expect(released).toEqual(ours)
})

test('it says which version it is and where the next one comes from', () => {
  expect(releaseCompose(source, image)).toStartWith('# Urcade 1.2.3\n')
  expect(releaseCompose(source, image)).toContain('releases/latest/download/compose.yaml')
})

test('an image that could change later is refused', () => {
  expect(() => releaseCompose(source, 'ghcr.io/ivanwe2/urcade:latest')).toThrow()
})

test('every image we take from others is fixed', () => {
  const { services } = parse(source)
  const images = Object.values<any>(services).flatMap((s) => (s.image ? [s.image] : []))
  expect(images.length).toBe(2)
  for (const i of images) expect(i).toMatch(/^[\w./-]+:v?[\d.]+@sha256:[0-9a-f]{64}$/)
})
