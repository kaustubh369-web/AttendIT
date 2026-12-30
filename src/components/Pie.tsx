import { useState } from 'react'

export interface Slice { label: string; value: number; color: string }

const at = (r: number, turn: number) => `${(100 + r * Math.sin(turn * 2 * Math.PI)).toFixed(2)} ${(100 - r * Math.cos(turn * 2 * Math.PI)).toFixed(2)}`

/** A donut with its legend. The legend prints every count, so nothing depends on colour or hover. */
export function Pie({ title, slices, centre, centreNote, children }: { title: string; slices: Slice[]; centre: string; centreNote: string; children?: React.ReactNode }) {
  const [on, setOn] = useState<number>()
  const total = slices.reduce((n, s) => n + s.value, 0)
  const share = (v: number) => `${Math.round((v / total) * 100)}%`
  let turn = 0
  const active = on !== undefined ? slices[on] : undefined
  return (
    <section className="chart">
      <h2>{title}</h2>
      <div className="chart-row">
        <svg viewBox="0 0 200 200" role="img" aria-label={`${title}. ${slices.map((s) => `${s.label}: ${s.value}`).join(', ')}`}>
          {total === 0 && <circle cx="100" cy="100" r="74" fill="none" stroke="var(--rest)" strokeWidth="36" />}
          {slices.map((s, i) => {
            if (!s.value) return null
            const [a, len] = [turn, s.value / total]
            turn += len
            const props = { key: s.label, fill: s.color, className: 'slice', opacity: on === undefined || on === i ? 1 : 0.35, onPointerEnter: () => setOn(i), onPointerLeave: () => setOn(undefined), onClick: () => setOn(i) }
            const { key, ...rest } = props
            if (len > 0.9999) return <circle key={key} {...rest} cx="100" cy="100" r="74" fill="none" stroke={s.color} strokeWidth="36" />
            const big = len > 0.5 ? 1 : 0
            return <path key={key} {...rest} d={`M${at(92, a)}A92 92 0 ${big} 1 ${at(92, a + len)}L${at(56, a + len)}A56 56 0 ${big} 0 ${at(56, a)}Z`} />
          })}
          <text x="100" y="102" className="pie-num">{active ? share(active.value) : centre}</text>
          <text x="100" y="122" className="pie-note">{active ? active.label : centreNote}</text>
        </svg>
        <ul className="legend">
          {slices.map((s, i) => (
            <li key={s.label} onPointerEnter={() => setOn(s.value ? i : undefined)} onPointerLeave={() => setOn(undefined)}>
              <i style={{ background: s.color }} /><span>{s.label}</span><strong>{s.value}</strong>
            </li>
          ))}
        </ul>
      </div>
      {children}
    </section>
  )
}
