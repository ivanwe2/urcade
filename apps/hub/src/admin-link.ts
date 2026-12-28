import { join } from 'node:path'
import { Admins } from './admin.ts'
import { Store } from './store.ts'

// docker compose exec hub bun run admin-link
// For whoever lost the first link, or the phone that used it. Valid for 15 minutes.
const store = new Store(join(process.env.DATA_DIR ?? join(import.meta.dir, '../../../data'), 'urcade.sqlite'))
const key = new Admins(store).newLink(Date.now())
store.close()
console.log(`http://localhost:${process.env.PUBLIC_PORT ?? process.env.PORT ?? 8080}/admin#${key}`)
