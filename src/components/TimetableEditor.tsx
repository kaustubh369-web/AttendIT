import type { DraftSlot } from '../types'
import { slotProblems, subjectsOf } from '../lib/attendance'
import { DAYS_LONG, fmtTime, fromInput, toInput } from '../lib/time'

/** The list of weekly classes, grouped by day, with every field editable. */
export function TimetableEditor({ slots, onChange }: { slots: DraftSlot[]; onChange: (s: DraftSlot[]) => void }) {
  const problems = slotProblems(slots)
  const set = (i: number, patch: Partial<DraftSlot>) => onChange(slots.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  const add = (day: number) => {
    const last = Math.max(0, ...slots.filter((s) => s.day === day && Number.isFinite(s.end)).map((s) => s.end))
    const start = last && last <= 1380 - 60 ? last : 540
    onChange([...slots, { day, start, end: start + 60, subject: '' }])
  }
  const names = subjectsOf(slots.filter((s) => s.subject.trim()) as never)
  return (
    <div className="editor">
      <datalist id="subjects">{names.map((n) => <option key={n} value={n} />)}</datalist>
      {DAYS_LONG.map((name, day) => (
        <section key={name}>
          <header><h3>{name}</h3><button type="button" className="btn small" onClick={() => add(day)}>Add class</button></header>
          {slots.map((s, i) => s.day === day && (
            <div className={`slot-row ${problems.has(i) ? 'bad' : ''}`} key={i}>
              <input className="subject" aria-label="Subject" placeholder="Subject" list="subjects" maxLength={60} value={s.subject} onChange={(e) => set(i, { subject: e.target.value })} />
              <input className="room" aria-label="Room" placeholder="Room" maxLength={30} value={s.room ?? ''} onChange={(e) => set(i, { room: e.target.value })} />
              <label>From<input type="time" value={Number.isFinite(s.start) ? toInput(s.start) : ''} onChange={(e) => set(i, { start: fromInput(e.target.value) })} /></label>
              <label>To<input type="time" value={Number.isFinite(s.end) ? toInput(s.end) : ''} onChange={(e) => set(i, { end: fromInput(e.target.value) })} /></label>
              <button type="button" className="icon-btn" aria-label={`Remove ${s.subject || 'class'} at ${Number.isFinite(s.start) ? fmtTime(s.start) : 'no time'}`} onClick={() => onChange(slots.filter((_, j) => j !== i))}>
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
              </button>
              {problems.has(i) && <p className="error">{problems.get(i)}</p>}
            </div>
          ))}
          {!slots.some((s) => s.day === day) && <p className="note">No classes</p>}
        </section>
      ))}
    </div>
  )
}
