import { Hint } from '@urcade/ui'
import { useState } from 'react'
import type { AdminCommand, Overview } from '../api.ts'
import { isHere, useTexts } from './parts.tsx'

/** How phones get to this server, and what's in the way. With Docker it's decided when the server starts. */
export function Ways(p: { data: Overview; run: (command: AdminCommand) => Promise<void> }) {
  const t = useTexts()
  const { address, waiting, way } = p.data
  const [busy, setBusy] = useState(false)
  const minutes = Math.floor((waiting ?? 0) / 60)

  const status = () => {
    if (address) return null
    if (waiting !== null) return t.addressSoon + (minutes > 0 ? ` ${t.minutesSoFar(minutes)}` : '')
    if (!way) return t.noAddress
    if (way.now === 'wifi') return t.noWifi
    return { off: t.wayStarting, starting: t.wayStarting, on: t.wayStarting, missing: t.wayMissing, trouble: t.wayTrouble }[way.internet]
  }

  return (
    <>
      {way && (
        <div role="group" aria-label={t.address} className="grid grid-cols-2 gap-2">
          {(['internet', 'wifi'] as const).map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={way.now === w}
              disabled={busy || !isHere(location.origin)}
              onClick={async () => {
                setBusy(true)
                await p.run({ do: 'way', way: w })
                setBusy(false)
              }}
              className={`min-h-14 rounded-2xl px-3 font-semibold transition disabled:opacity-60 ${way.now === w ? 'bg-ember text-night' : 'bg-white/8'}`}
            >
              {t.ways[w]}
            </button>
          ))}
        </div>
      )}
      {address && <p className="text-center break-all text-cream/80">{address}</p>}
      <div role="status">{status() && <Hint>{status()}</Hint>}</div>
      {way?.now === 'internet' && !address && way.wifi && <Hint>{t.wifiInstead}</Hint>}
      {way?.now === 'wifi' && address && <Hint>{t.wifiOnly}</Hint>}
      {way?.now === 'wifi' && address && navigator.userAgent.includes('Windows') && <Hint>{t.windowsAsks}</Hint>}
      {way && !isHere(location.origin) && <Hint>{t.wayOnlyHere}</Hint>}
    </>
  )
}
