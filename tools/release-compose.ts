// The compose file of a release: compose.yaml with the published image, and with the files it needs written into it.
//   bun tools/release-compose.ts ghcr.io/ivanwe2/urcade:1.2.3@sha256:… > compose.yaml
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')

export function releaseCompose(source: string, image: string): string {
  const version = /:([\w.-]+)@sha256:[0-9a-f]{64}$/.exec(image)?.[1]
  if (!version) throw new Error(`${image} needs a version and a digest, like name:1.2.3@sha256:…`)
  return `# Urcade ${version}
# The newest one: https://github.com/ivanwe2/urcade/releases/latest/download/compose.yaml
#
${inOneFile(source, image)}`
}

/** The same without asking what the image is, for trying one that was just built. */
export function inOneFile(source: string, image: string): string {
  return source
    .replace(/^    build: .*$/m, () => `    image: ${image}`)
    .replace(/^  ([\w-]+): \{ file: (\S+) \}$/gm, (_, name: string, file: string) => {
      // docker compose reads $ as the start of a variable, and $$ as a plain $.
      const lines = readFileSync(join(root, file), 'utf8').replaceAll('$', () => '$$').trimEnd().split('\n')
      return `  ${name}:\n    content: |\n${lines.map((l) => (l ? `      ${l}` : '')).join('\n')}`
    })
    .replace(/^# A release has these.*\n/m, '')
}

if (import.meta.main) {
  try {
    process.stdout.write(releaseCompose(readFileSync(join(root, 'compose.yaml'), 'utf8'), process.argv[2] ?? ''))
  } catch (e) {
    console.error((e as Error).message)
    process.exit(2)
  }
}
