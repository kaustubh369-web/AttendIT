import { useEffect, useRef, useState } from 'react'
import type { DraftSlot, Slot, UserData } from '../types'
import { currentSlots, mergeTimetable, slotProblems, subjectsOf } from '../lib/attendance'
import { DAYS, fmtTime, weekday } from '../lib/time'
import { TimetableEditor } from './TimetableEditor'
import { Upload } from './Setup'

const HOUR = 64

export function Week({ data, today, onEdit, onSave }: { data: UserData; today: string; onEdit: () => void; onSave: (s: Slot[]) => Promise<void> }) {
  const [draft, setDraft] = useState<DraftSlot[]>()
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const slots = currentSlots(data)
  const subjects = subjectsOf(slots)
  const scroller = useRef<HTMLDivElement>(null)
  const first = Math.min(1440, ...slots.map((s) => s.start))
  const editing = draft !== undefined

  // All 24 hours are there; start at the first class rather than at midnight.
  useEffect(() => { scroller.current?.scrollTo({ top: Math.max(0, (first / 60) * HOUR - 24) }) }, [first, editing])

  const save = async () => {
    if (!draft!.length) return setError('Keep at least one class.')
    const bad = slotProblems(draft!).size
    if (bad) return setError(`Fix the ${bad === 1 ? 'class' : `${bad} classes`} marked in red first.`)
    try { await onSave(mergeTimetable(data, draft!)); setDraft(undefined); setNote('') } catch { setError('Could not save. Check your connection and try again.') }
  }

  if (draft) return (
    <section className="page">
      <div className="page-head"><h1>Edit timetable</h1></div>
      <p className="lead">{note || 'Stamps you have already made are kept when a class moves or is removed.'}</p>
      {uploading
        ? <Upload onRead={(rows, message) => { setUploading(false); if (rows.length) { setDraft(rows); setNote(message) } else if (message.startsWith('No classes')) setNote(message) }} />
        : <button className="btn small plain" onClick={() => setUploading(true)}>Replace from a new picture</button>}
      <TimetableEditor slots={draft} onChange={setDraft} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="setup-nav"><button className="btn plain" onClick={() => { setDraft(undefined); setUploading(false); setError(''); setNote('') }}>Cancel</button><button className="btn" onClick={save}>Save timetable</button></div>
    </section>
  )

  return (
    <section className="page">
      <div className="page-head"><h1>Timetable</h1><button className="btn small" onClick={() => { onEdit(); setDraft(slots.map((s) => ({ ...s }))) }}>Edit timetable</button></div>
      <div className="grid-scroll" ref={scroller} tabIndex={0} role="region" aria-label="Weekly timetable, Monday to Saturday, 24 hours">
        <div className="grid" style={{ height: HOUR * 24 + 40 }}>
          <div className="grid-days"><span />{DAYS.map((d, i) => <span key={d} className={weekday(today) === i ? 'now' : ''}>{d}</span>)}</div>
          <div className="grid-body">
            <div className="hours">{Array.from({ length: 24 }, (_, h) => <span key={h} style={{ top: h * HOUR }}>{fmtTime(h * 60).replace(':00', '')}</span>)}</div>
            {DAYS.map((d, day) => (
              <div className="col" key={d}>
                {slots.filter((s) => s.day === day).map((s) => (
                  <div key={s.id} className={`block c${subjects.indexOf(s.subject) % 6}`} tabIndex={0} title={`${s.subject}, ${fmtTime(s.start)} to ${fmtTime(s.end)}${s.room ? `, ${s.room}` : ''}`}
                    style={{ top: (s.start / 60) * HOUR + 1, height: Math.max(22, ((s.end - s.start) / 60) * HOUR - 2) }}>
                    <strong>{s.subject}</strong><span>{fmtTime(s.start)}</span>{s.room && <span>{s.room}</span>}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
