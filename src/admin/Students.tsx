import { useState } from 'react'
import type { Overview } from './server'

export const dayName = (day: string) => new Date(`${day}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
const share = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}% of everyone` : 'Nobody yet')

export function Students({ data: { students: s, joined } }: { data: Overview }) {
  const tiles = [
    ['Signed up', s.total, `${joined.slice(-7).reduce((n, d) => n + d.n, 0)} new in the last 7 days`],
    ['Finished setting up', s.ready, share(s.ready, s.total)],
    ['Here today', s.today, share(s.today, s.total)],
    ['Here in the last 7 days', s.week, share(s.week, s.total)],
  ] as const
  return (
    <>
      <div className="page-head"><h1>Students</h1></div>
      <dl className="tiles">{tiles.map(([label, n, note]) => <div key={label}><dt>{label}</dt><dd>{n.toLocaleString('en-IN')}</dd><dd className="note">{note}</dd></div>)}</dl>
      <Joined days={joined} />
      <p className="note">These are totals only. Nobody's timetable or attendance can be seen here, which is what the privacy policy promises.</p>
    </>
  )
}

/** A round number at or above the highest day, that halves to a whole number. */
export const topOf = (most: number) => { let t = 4; for (let i = 0; t < most; i++) t *= i % 2 ? 2 : 2.5; return t }

function Joined({ days }: { days: Overview['joined'] }) {
  const [on, setOn] = useState<number>()
  const top = topOf(Math.max(...days.map((d) => d.n)))
  const seen = on === undefined ? undefined : days[on]
  return (
    <figure className="chart joined">
      <figcaption><h2>New students each day</h2></figcaption>
      <p className="read" role="status">{seen ? <><strong>{seen.n}</strong> on {dayName(seen.day)}</> : `${days.reduce((n, d) => n + d.n, 0)} in the last 30 days`}</p>
      <div className="plot" onPointerLeave={() => setOn(undefined)}>
        {[top, top / 2, 0].map((n) => <span key={n} className="line" style={{ bottom: `${(n / top) * 100}%` }}><i>{n}</i></span>)}
        {days.map((d, i) => <div key={d.day} className={on === i ? 'on' : ''} onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)}><b style={{ height: `${(d.n / top) * 100}%` }} /></div>)}
      </div>
      <div className="axis"><span>{dayName(days[0].day)}</span><span>Today</span></div>
      <details><summary>Show as a table</summary><div className="scroll"><table><thead><tr><th>Day</th><th>New students</th></tr></thead><tbody>{[...days].reverse().map((d) => <tr key={d.day}><th>{dayName(d.day)}</th><td>{d.n}</td></tr>)}</tbody></table></div></details>
    </figure>
  )
}
