import { Button, Hint, Sheet } from '@urcade/ui'
import { useEffect, useId, useState, type ComponentProps } from 'react'
import { api, type ModelInfo, type ModelList, type Overview, type Trouble } from '../api.ts'
import { useLang } from '../browser.ts'
import { leadsTo } from '../home.ts'
import { Row, Toggle, useTexts } from './parts.tsx'

type Props = { model: ModelInfo; onSaved: (now: Overview) => void; onClose: () => void }

/** Connects an AI model: where it is, which one, and whether it's quick enough. */
export function ModelSetup(p: Props & { open: boolean }) {
  const t = useTexts()
  return (
    <Sheet open={p.open} onClose={p.onClose} title={t.model} close={t.close}>
      <Setup {...p} />
    </Sheet>
  )
}

const SUGGESTIONS = 6
const SLOW_MS = 10_000

function Setup(p: Props) {
  const t = useTexts()
  const lang = useLang()
  const [url, setUrl] = useState(p.model.url ?? '')
  const [key, setKey] = useState('')
  const [name, setName] = useState(p.model.name ?? '')
  const [think, setThink] = useState(p.model.think)
  const [found, setFound] = useState<ModelList[]>([])
  const [models, setModels] = useState<string[] | null>(null)
  const [busy, setBusy] = useState<'list' | 'try' | 'save' | null>(null)
  const [result, setResult] = useState<{ sample: string; ms: number } | null>(null)
  const [trouble, setTrouble] = useState<{ at: 'list' | 'try' } & Trouble | null>(null)
  const [sure, setSure] = useState(false)

  useEffect(() => {
    let over = false
    api.admin<{ found: ModelList[] }>({ do: 'model-find' }).then((r) => !over && setFound(r.found), () => {})
    return () => {
      over = true
    }
  }, [])

  const where = leadsTo(url)
  const keySaved = p.model.hasKey && url.trim() === p.model.url
  const draft = { url, name, think, ...(key ? { key } : {}) }
  const ready = where !== null && name.trim() !== ''

  /** What was tried is no longer what's in the fields. */
  const changed = () => {
    setResult(null)
    setTrouble(null)
  }
  const work = async (what: 'list' | 'try' | 'save', run: () => Promise<void>) => {
    setBusy(what)
    changed()
    // Without an answer from our own server there's no better word than this.
    await run().catch(() => setTrouble({ at: what === 'list' ? 'list' : 'try', why: 'http' }))
    setBusy(null)
  }
  const list = () =>
    work('list', async () => {
      const r = await api.admin<ModelList | Trouble>({ do: 'model-list', url, ...(key ? { key } : {}) })
      if ('why' in r) return setTrouble({ at: 'list', ...r })
      setModels(r.models)
      if (r.models.length === 1) setName(r.models[0]!)
    })
  const tryIt = () =>
    work('try', async () => {
      const r = await api.admin<{ sample: string | null; ms: number } & Partial<Trouble>>({ do: 'model-try', lang, ...draft })
      if (r.sample === null) setTrouble({ at: 'try', why: r.why ?? '?', ...(r.status === undefined ? {} : { status: r.status }) })
      else setResult({ sample: r.sample, ms: r.ms })
    })
  const save = () =>
    work('save', async () => {
      p.onSaved(await api.admin({ do: 'model-save', ...draft }))
      p.onClose()
    })
  const forget = () =>
    work('save', async () => {
      p.onSaved(await api.admin({ do: 'model-forget' }))
      p.onClose()
    })

  const wanted = name.trim().toLowerCase()
  const exact = models?.includes(name.trim())
  const matches = (exact ? [] : models)?.filter((m) => m.toLowerCase().includes(wanted)) ?? []

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (busy) return
        if (!ready) void (where && list())
        else void (result ? save() : tryIt())
      }}
    >
      {found.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-cream/70">{t.modelFound}</p>
          {found.map((f) => (
            <Suggestion
              key={f.url}
              text={f.models.length === 1 ? f.models[0]! : `${new URL(f.url).host} (${f.models.length})`}
              onPick={() => {
                setUrl(f.url)
                setKey('')
                setModels(f.models)
                setName(f.models.length === 1 ? f.models[0]! : '')
                changed()
              }}
            />
          ))}
        </div>
      )}

      <Field
        label={t.modelUrl}
        value={url}
        inputMode="url"
        placeholder="https://openrouter.ai/api/v1"
        onText={(text) => {
          setUrl(text)
          setModels(null)
          changed()
        }}
      />
      {where && <p className={`-mt-2 text-sm break-words ${where.home ? 'text-emerald-200/80' : 'text-ember'}`}>{where.home ? t.modelHome : t.modelAway(where.host)}</p>}

      {isSecureContext ? (
        <Field
          label={t.modelKey}
          value={key}
          type="password"
          placeholder={keySaved ? t.modelKeySaved : t.modelKeyNone}
          onText={(text) => {
            setKey(text)
            changed()
          }}
        />
      ) : (
        <Hint>{t.modelKeyUnsafe}</Hint>
      )}

      <Button small kind="quiet" disabled={!where || busy !== null} onClick={list}>{busy === 'list' ? t.modelTesting : t.modelList}</Button>
      {trouble?.at === 'list' && <Problem>{t.modelTrouble(trouble.why, trouble.status)}</Problem>}

      <Field
        label={t.modelName}
        value={name}
        onText={(text) => {
          setName(text)
          changed()
        }}
      />
      {matches.length > 0 && (
        <div className="-mt-2 flex flex-col gap-1.5">
          {matches.slice(0, SUGGESTIONS).map((m) => (
            <Suggestion
              key={m}
              text={m}
              onPick={() => {
                setName(m)
                changed()
              }}
            />
          ))}
          {matches.length > SUGGESTIONS && <p className="text-sm text-cream/55">{t.modelMore(matches.length - SUGGESTIONS)}</p>}
        </div>
      )}

      <div>
        <Row label={t.modelThink}>
          <Toggle
            on={think}
            label={t.modelThink}
            onChange={(on) => {
              setThink(on)
              changed()
            }}
          />
        </Row>
        <p className="text-sm text-cream/55">{t.modelThinkHint}</p>
      </div>

      {result && (
        <div aria-live="polite" className="flex flex-col gap-2 rounded-2xl bg-white/5 p-4 text-center">
          <p className="text-lg text-pretty break-words">{result.sample}</p>
          <p className="text-sm text-cream/60">{t.modelOk((result.ms / 1000).toFixed(1))}</p>
          {result.ms > SLOW_MS && <p className="text-sm text-ember">{t.modelSlow}</p>}
        </div>
      )}
      {trouble?.at === 'try' && <Problem>{t.modelTrouble(trouble.why, trouble.status)}</Problem>}

      {result ? (
        <Button type="submit" disabled={busy !== null}>{t.modelSave}</Button>
      ) : (
        <Button type="submit" disabled={!ready || busy !== null}>{busy === 'try' ? t.modelTesting : t.modelTest}</Button>
      )}
      {trouble?.at === 'try' && ready && <Button kind="quiet" disabled={busy !== null} onClick={save}>{t.modelSaveAnyway}</Button>}
      {p.model.name !== null && (
        <Button kind="danger" disabled={busy !== null} onClick={() => (sure ? void forget() : setSure(true))}>{sure ? t.modelForgetSure : t.modelForget}</Button>
      )}
    </form>
  )
}

function Field(p: { label: string; onText: (text: string) => void } & Pick<ComponentProps<'input'>, 'value' | 'type' | 'placeholder' | 'inputMode'>) {
  const id = useId()
  const { label, onText, ...input } = p
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-cream/70">{label}</label>
      <input
        id={id}
        {...input}
        onChange={(e) => onText(e.target.value)}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="min-h-14 w-full rounded-2xl bg-white/8 px-4 text-lg ring-1 ring-white/10 outline-none placeholder:text-base placeholder:text-cream/35 focus:ring-2 focus:ring-ember"
      />
    </div>
  )
}

function Suggestion(p: { text: string; onPick: () => void }) {
  return (
    <button type="button" onClick={p.onPick} className="min-h-11 rounded-xl bg-white/6 px-3 py-2 text-left text-base break-all ring-1 ring-white/8 transition active:scale-[0.98]">
      {p.text}
    </button>
  )
}

function Problem(p: { children: string }) {
  return <p role="alert" className="rounded-2xl bg-rose-500/15 p-4 text-center text-pretty text-rose-100">{p.children}</p>
}
