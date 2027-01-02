import { afterEach, beforeEach, expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { onlyOne, whereItRuns } from '../src/only-one.ts'

let dir: string
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'urcade-one-'))))
afterEach(() => rmSync(dir, { recursive: true, force: true }))

/** Another Urcade, in a program of its own. */
async function other(): Promise<{ says: string; kill(): Promise<void> }> {
  const p = Bun.spawn(
    [
      process.execPath,
      '-e',
      `import { onlyOne } from ${JSON.stringify(join(import.meta.dir, '../src/only-one.ts'))}
       const take = () => {
         const lock = onlyOne(${JSON.stringify(dir)})
         lock?.tell({ port: 8123, version: '9.9.9' })
         return lock ? 'mine' : 'taken'
       }
       const says = take()
       // Nobody refers to the lock any more. It has to hold all the same.
       await Bun.sleep(1)
       Bun.gc(true)
       console.log(says)
       setInterval(() => {}, 1000)`,
    ],
    { stdout: 'pipe', stderr: 'inherit' },
  )
  const { value } = await p.stdout.getReader().read()
  return {
    says: new TextDecoder().decode(value).trim(),
    async kill() {
      p.kill('SIGKILL')
      await p.exited
    },
  }
}

test('the second one is told where the first one is', async () => {
  const first = await other()
  expect(first.says).toBe('mine')
  expect(onlyOne(dir)).toBeNull()
  expect(await whereItRuns(dir)).toEqual({ port: 8123, version: '9.9.9' })
  await first.kill()
})

test('after a crash the next one starts', async () => {
  const first = await other()
  await first.kill()
  const lock = onlyOne(dir)!
  expect(lock).not.toBeNull()
  // What the old one had said is no longer true.
  expect(await whereItRuns(dir, 0)).toBeNull()
  const second = await other()
  expect(second.says).toBe('taken')
  await second.kill()
  lock.release()
  const third = await other()
  expect(third.says).toBe('mine')
  await third.kill()
})

test('it has started but does not know its port yet: we wait a little', async () => {
  const lock = onlyOne(dir)!
  setTimeout(() => lock.tell({ port: 8080, version: '1.0.0' }), 150)
  expect(await whereItRuns(dir)).toEqual({ port: 8080, version: '1.0.0' })
  lock.release()
  expect(await whereItRuns(dir, 0)).toBeNull()
})
