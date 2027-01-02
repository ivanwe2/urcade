import { Button, Hint, Panel, Sheet, Title } from '@urcade/ui'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { api, type AdminCommand, type Overview } from '../api.ts'
import { go, useLang } from '../browser.ts'
import { ModelSetup } from './ModelSetup.tsx'
import { LangSwitch, Page, Row, Scan, Toggle, useTexts } from './parts.tsx'
import { Ways } from './Ways.tsx'

/** For whoever runs this server. It shows nothing that would help in a game. */
export function Admin() {
  const t = useTexts()
  const lang = useLang()
  const [data, setData] = useState<Overview | null>(null)
  const [state, setState] = useState<'loading' | 'in' | 'out' | 'bad-link'>('loading')
  const [welcome, setWelcome] = useState(false)
  const [pair, setPair] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)
  const [choosing, setChoosing] = useState(false)

  const load = useCallback(async () => {
    try {
      setData(await api.admin({ do: 'look' }))
      setState('in')
      return true
    } catch {
      return false
    }
  }, [])

  useEffect(() => {
    let over = false
    const start = async () => {
      await api.hello().catch(() => null)
      const key = location.hash.slice(1)
      if (key) {
        history.replaceState(null, '', '/admin')
        const ok = await api.claim(key).then(() => true, () => false)
        if (ok) setWelcome(true)
        if (!(await load())) setState(ok ? 'out' : 'bad-link')
      } else if (!(await load())) setState('out')
    }
    void start()
    const timer = setInterval(() => !over && document.visibilityState === 'visible' && void load(), 3000)
    return () => {
      over = true
      clearInterval(timer)
    }
  }, [load])

  const run = async (command: AdminCommand) => {
    try {
      setData(await api.admin(command))
    } catch {
      void load()
    }
  }

  if (state === 'loading') return <Page center><Hint>…</Hint></Page>
  if (state !== 'in' || !data) return <Page center><Title>{t.admin}</Title><Hint>{state === 'bad-link' ? t.adminBadLink : t.adminOnly}</Hint></Page>

  const { model } = data
  return (
    <Page top={<div className="flex items-center justify-between"><span className="font-display text-lg font-semibold text-ember">Urcade</span><LangSwitch /></div>}>
      <Title>{t.admin}</Title>
      {welcome && <Hint>{t.adminWelcome}</Hint>}

      <Section title={t.newRoom}>
        <div className="grid grid-cols-2 gap-2">
          {(['bg', 'en'] as const).map((l) => (
            <Button key={l} onClick={async () => go(`/r/${(await api.admin<{ room: string }>({ do: 'open', lang: l })).room}`)}>
              {l === 'bg' ? 'Български' : 'English'}
            </Button>
          ))}
        </div>
      </Section>

      <Section title={t.address}>
        <Ways data={data} run={run} />
      </Section>

      <Section title={t.rooms}>
        {data.rooms.length === 0 && <Hint>{t.noRooms}</Hint>}
        {data.rooms.map((r) => (
          <div key={r.code} className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="flex-1 font-display tracking-widest">{r.code}</span>
              <Button small onClick={() => go(`/r/${r.code}`)}>{t.goIn}</Button>
              <Button small kind="danger" onClick={() => run({ do: 'close', room: r.code })}>{t.closeRoom}</Button>
            </div>
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-cream/70">
              {r.people.map((x) => (
                <span key={x.name}>
                  <span aria-hidden className={x.here === 'yes' ? 'text-emerald-300' : x.here === 'away' ? 'text-ember' : 'text-cream/30'}>●</span> {x.name}
                </span>
              ))}
            </p>
          </div>
        ))}
      </Section>

      <Section title={t.games}>
        {data.games.map((g) => (
          <Row key={g.id} label={g.name[lang]}>
            <Toggle on={g.on} label={g.name[lang]} onChange={(on) => run({ do: 'game', game: g.id, on })} />
          </Row>
        ))}
      </Section>

      <Section title={t.model}>
        {model.name === null ? (
          <>
            <Hint>{t.modelNone}</Hint>
            <Button kind="quiet" onClick={() => setChoosing(true)}>{t.modelAdd}</Button>
          </>
        ) : (
          <>
            <Row label={model.name}>
              <Toggle on={model.on} label={t.model} onChange={(on) => run({ do: 'model', on })} />
            </Row>
            <Button
              kind="quiet"
              disabled={testing || !model.on}
              onClick={async () => {
                setTesting(true)
                await run({ do: 'test-model', lang })
                setTesting(false)
              }}
            >
              {testing ? t.modelTesting : t.modelTest}
            </Button>
            {data.sample && <p className="rounded-2xl bg-white/5 p-3 text-center">{data.sample}</p>}
            {model.last && <Hint>{model.last.ok ? t.modelOk((model.last.ms / 1000).toFixed(1)) : t.modelTrouble(model.last.why ?? '?', model.last.status)}</Hint>}
            {model.fixed ? <Hint>{t.modelFixed}</Hint> : <Button kind="quiet" onClick={() => setChoosing(true)}>{t.modelChange}</Button>}
          </>
        )}
      </Section>

      <ModelSetup open={choosing} model={model} onClose={() => setChoosing(false)} onSaved={setData} />

      <Button kind="quiet" onClick={async () => setPair((await api.admin<{ link: string }>({ do: 'pair' })).link)}>{t.pair}</Button>
      <Sheet open={pair !== null} onClose={() => setPair(null)} title={t.pair} close={t.close}>
        {pair && (
          <div className="flex flex-col gap-4">
            <Hint>{t.pairHint}</Hint>
            <Scan url={(data.address ?? location.origin) + pair} label={t.pair} waiting={data.waiting !== null} />
          </div>
        )}
      </Sheet>
    </Page>
  )
}

function Section(p: { title: string; children: ReactNode }) {
  return (
    <Panel className="flex flex-col gap-3">
      <h2 className="text-sm font-medium text-cream/60">{p.title}</h2>
      {p.children}
    </Panel>
  )
}
