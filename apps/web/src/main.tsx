import { MotionConfig } from 'motion/react'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { usePath } from './browser.ts'
import { Admin } from './screens/Admin.tsx'
import { Home } from './screens/Home.tsx'
import { Room } from './screens/Room.tsx'
import './style.css'

/** Every shared part on one page, for whoever makes a game. It isn't in the built app. */
const Kit = import.meta.env.DEV ? lazy(() => import('./dev/Kit.tsx')) : null

function App() {
  const path = usePath()
  if (Kit && path === '/kit') return <Suspense><Kit /></Suspense>
  const code = /^\/r\/([A-Za-z]{1,12})\/?$/.exec(path)?.[1]?.toUpperCase()
  if (code) return <Room key={code} code={code} />
  if (/^\/admin\/?$/.test(path)) return <Admin />
  return <Home />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
)
