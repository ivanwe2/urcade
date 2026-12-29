import type { PhoneView } from '@urcade/engine'
import { Hint, HostSays, Scoreboard, Title } from '@urcade/ui'
import { Suspense, useEffect } from 'react'
import { screens } from '../../../../games/screens.ts'
import { useLang } from '../browser.ts'
import type { Connection } from '../net/connection.ts'
import { personOf, useTexts } from './parts.tsx'

export function Play(p: { room: Connection; view: PhoneView }) {
  const t = useTexts()
  const lang = useLang()
  const play = p.view.play!
  const screen = screens[play.game]
  // Every phase is a new screen, so it starts at the top.
  useEffect(() => {
    scrollTo(0, 0) // returns a promise in new browsers, and an effect mustn't
  }, [play.phaseNo])
  const person = personOf(p.view)
  if (!screen) return <Hint>{play.game}</Hint>
  const { Phone, text } = screen
  return (
    <>
      {!play.playing && p.view.you !== null && <Hint>{play.soon ? t.soon : t.watchingShort}</Hint>}
      {play.say && <HostSays key={play.say} lang={p.view.lang}>{play.say}</HostSays>}
      <Suspense fallback={<Hint>…</Hint>}>
        <Phone
          view={play.view}
          phase={play.phase}
          phaseNo={play.phaseNo}
          me={play.playing ? p.view.you : null}
          may={play.may}
          moved={play.moved}
          people={p.view.people.filter((x) => !x.watching)}
          person={person}
          options={play.options}
          lang={lang}
          roomLang={p.view.lang}
          act={(move, input) => p.room.move(move, input)}
        />
      </Suspense>
      {play.board && (
        <section className="flex flex-col gap-3">
          <Title>{t.scores}</Title>
          <Scoreboard rows={play.board} person={person} me={p.view.you} reason={(key) => text.reasons[key]?.[lang] ?? ''} />
        </section>
      )}
    </>
  )
}
