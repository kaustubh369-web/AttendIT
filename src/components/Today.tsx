import { useEffect, useRef, useState } from 'react'
import type { Mark, UserData } from '../types'
import { percent, preview, tally, type Occurrence } from '../lib/attendance'
import { play } from '../lib/sound'
import { DAYS, addDays, daysBetween, fmtDate, fmtTime, weekStart, weekday } from '../lib/time'
import { classes, pctText, quip } from '../lib/verdict'

const words: Record<Mark, string> = { P: 'Present', A: 'Absent', S: 'Suspended' }
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
type Changes = Record<string, Mark | undefined>

export function Today({ data, all, today, onMarks }: { data: UserData; all: Occurrence[]; today: string; onMarks: (m: Changes) => void }) {
  const { start, end } = data.semester
  const [picked, setPicked] = useState<string>()
  const [fresh, setFresh] = useState<{ key: string; text: string }>()
  const [undo, setUndo] = useState<{ text: string; marks: Changes }>()
  const date = picked ?? (today < start ? start : today > end ? end : today)
  const list = all.filter((o) => o.date === date)
  const missed = all.filter((o) => o.date < today && !o.mark)
  const monday = weekStart(date)

  const stamp = (o: Occurrence, mark: Mark, el: HTMLElement) => {
    setUndo(undefined)
    if (o.mark === mark) { onMarks({ [o.key]: undefined }); setFresh(undefined); return }
    onMarks({ [o.key]: mark })
    play(mark)
    setFresh({ key: o.key, text: quip[mark]() })
    const dayDone = mark === 'P' && list.length > 1 && list.every((x) => x.key === o.key || x.mark === 'P')
    if ((mark === 'S' || dayDone) && !calm()) {
      const r = el.getBoundingClientRect()
      void import('canvas-confetti').then(({ default: pop }) => pop({
        particleCount: dayDone ? 140 : 50, spread: dayDone ? 100 : 60, startVelocity: 32, disableForReducedMotion: true,
        origin: { x: (r.left + r.width / 2) / innerWidth, y: r.top / innerHeight }, colors: ['#ffd92e', '#0a9a6e', '#6a5ae6', '#ec4a3f'],
      }))
    }
  }
  /** Mark several classes at once, with a way back. */
  const bulk = (items: Occurrence[], mark: Mark, text: string) => {
    onMarks(Object.fromEntries(items.map((o) => [o.key, mark])))
    play(mark)
    setFresh(undefined)
    setUndo({ text, marks: Object.fromEntries(items.map((o) => [o.key, o.mark])) })
  }

  return (
    <>
      <div className="days">
        <button className="icon-btn" aria-label="Previous week" disabled={monday <= start} onClick={() => setPicked(addDays(monday, -7) < start ? start : addDays(monday, -7))}><Arrow d="M12 4l-6 6 6 6" /></button>
        <div className="strip">
          {DAYS.map((d, i) => {
            const key = addDays(monday, i)
            const its = all.filter((o) => o.date === key)
            return (
              <button key={d} aria-pressed={key === date} className={key === today ? 'is-today' : ''} disabled={key < start || key > end} onClick={() => setPicked(key)}
                aria-label={`${fmtDate(key, { weekday: 'long', day: 'numeric', month: 'long' })}, ${classes(its.length)}`}>
                <span>{d}</span><strong>{Number(key.slice(8))}</strong>
                <i aria-hidden="true">{its.map((o) => <b key={o.key} className={o.mark ?? ''} />)}</i>
              </button>
            )
          })}
        </div>
        <button className="icon-btn" aria-label="Next week" disabled={addDays(monday, 7) > end} onClick={() => setPicked(addDays(monday, 7))}><Arrow d="M8 4l6 6-6 6" /></button>
      </div>

      {undo && <div className="banner" role="status"><p>{undo.text}</p><button className="btn small" onClick={() => { onMarks(undo.marks); setUndo(undefined) }}>Undo</button></div>}
      {!undo && missed.length > 0 && (
        <div className="banner">
          <p><strong>{classes(missed.length)} before today {missed.length === 1 ? 'is' : 'are'} not stamped.</strong> They don’t count in your percentage until you stamp them.</p>
          <button className="btn small plain" onClick={() => setPicked(missed[0].date)}>Go to the first</button>
          <button className="btn small" onClick={() => bulk(missed, 'P', `Stamped ${classes(missed.length)} present. Now change any you missed.`)}>I attended them all</button>
        </div>
      )}

      <div className="day-head">
        <h2>{date === today ? 'Today' : fmtDate(date, { weekday: 'long' })}<small>{fmtDate(date, { day: 'numeric', month: 'long' })}</small></h2>
        {today < start && <p className="note">Classes start in {daysBetween(today, start)} {daysBetween(today, start) === 1 ? 'day' : 'days'}</p>}
        {list.length > 1 && !list.every((o) => o.mark === 'S') &&
          <button className="btn small plain" onClick={() => bulk(list, 'S', 'The whole day is stamped suspended.')}>Whole day suspended</button>}
      </div>

      {list.length === 0 && <p className="empty">{weekday(date) === 6 ? 'Sunday. No classes, no stamps, no guilt.' : 'No classes on this day.'}</p>}
      <ul className="cards">
        {list.map((o) => <ClassCard key={o.key} o={o} all={all} future={date > today} fresh={fresh?.key === o.key ? fresh.text : undefined} onStamp={stamp} />)}
      </ul>
    </>
  )
}

function ClassCard({ o, all, future, fresh, onStamp }: { o: Occurrence; all: Occurrence[]; future: boolean; fresh?: string; onStamp: (o: Occurrence, m: Mark, el: HTMLElement) => void }) {
  const t = tally(all.filter((x) => x.slot.subject === o.slot.subject))
  const timer = useRef(0)
  const [hit, setHit] = useState<Mark>()
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <li className={`card ${o.mark ?? ''} ${fresh ? `fresh-${o.mark}` : ''}`}>
      <div className="when"><strong>{fmtTime(o.slot.start)}</strong><span>{fmtTime(o.slot.end)}</span></div>
      <div className="what">
        <h3>{o.slot.subject}</h3>
        <p>{o.slot.room ? `${o.slot.room}, ` : ''}{t.present + t.absent ? `${pctText(percent(t.present, t.absent))} in this subject` : 'Nothing stamped yet'}</p>
        <p className="quip" aria-live="polite">{fresh}</p>
      </div>
      {o.mark && <span className={`ink ${o.mark}`} aria-hidden="true">{words[o.mark]}</span>}
      <div className="stamps" role="group" aria-label={`Attendance for ${o.slot.subject} at ${fmtTime(o.slot.start)}`}>
        {(['P', 'A', 'S'] as const).map((m) => {
          const off = future && m !== 'S'
          return (
            <button key={m} className={`stamp ${m} ${hit === m ? 'hit' : ''}`} aria-pressed={o.mark === m} disabled={off}
              title={off ? 'You can stamp this on the day' : o.mark === m ? 'Tap again to remove the stamp' : undefined}
              onClick={(e) => { setHit(m); clearTimeout(timer.current); timer.current = window.setTimeout(() => setHit(undefined), 260); onStamp(o, m, e.currentTarget) }}>
              <svg viewBox="0 0 64 56" aria-hidden="true">
                <path className="handle" d="M25 26V13a7 7 0 0 1 14 0v13l5 10H20z" /><rect className="base" x="9" y="36" width="46" height="10" rx="3" /><rect className="pad" x="12" y="46" width="40" height="6" rx="1.5" />
              </svg>
              <span>{words[m]}</span>
              <small>{off ? 'On the day' : m === 'S' && !o.mark ? 'No change' : `Makes it ${pctText(preview(t, o.mark, m))}`}</small>
            </button>
          )
        })}
      </div>
    </li>
  )
}

const Arrow = ({ d }: { d: string }) => <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
