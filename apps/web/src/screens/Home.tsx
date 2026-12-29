import { Button, Hint } from '@urcade/ui'
import { useState } from 'react'
import { go } from '../browser.ts'
import { LangSwitch, Page, useTexts } from './parts.tsx'

export function Home() {
  const t = useTexts()
  const [code, setCode] = useState('')
  const clean = code.toUpperCase().replace(/[^A-Z]/g, '')
  return (
    <Page center top={<div className="flex justify-end"><LangSwitch /></div>}>
      <div className="text-center">
        <h1 className="font-display text-5xl font-bold text-ember">Urcade</h1>
        <p className="mt-2 text-cream/70">{t.tagline}</p>
      </div>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (clean.length === 5) go(`/r/${clean}`)
        }}
      >
        <label htmlFor="code" className="sr-only">{t.roomCode}</label>
        <input
          id="code"
          value={clean}
          onChange={(e) => setCode(e.target.value.slice(0, 12))}
          maxLength={5}
          placeholder="ABCDE"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          className="rounded-2xl bg-white/8 p-4 text-center font-display text-3xl tracking-[0.3em] uppercase ring-1 ring-white/10 outline-none placeholder:text-cream/20 focus:ring-2 focus:ring-ember"
        />
        <Button type="submit" disabled={clean.length !== 5}>{t.enter}</Button>
      </form>
      <Hint>{t.scanToJoin}</Hint>
    </Page>
  )
}
