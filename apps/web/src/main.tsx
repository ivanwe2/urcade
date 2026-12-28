import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <h1 className="text-5xl font-bold">Urcade</h1>
    </main>
  </StrictMode>,
)
