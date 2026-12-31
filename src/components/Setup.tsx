import { useEffect, useRef, useState } from 'react'
import type { Account } from '../App'
import type { DraftSlot, Rules, Semester, UserData } from '../types'
import { newId, slotProblems } from '../lib/attendance'
import { fileProblem, readTimetable } from '../lib/timetable'
import { RulesFields, SemesterFields, rulesProblem, semesterProblem } from './SemesterForm'
import { Credit } from './Credit'
import { Notice } from './Notice'
import { ReportForm } from './ReportForm'
import { useSite } from '../lib/site'
import { Stampy } from './Stampy'
import { TimetableEditor } from './TimetableEditor'

/** What has been filled in so far, so a reload or a phone closing the tab does not lose it. */
const DRAFT = 'attendit:draft'
interface Draft { step: number; slots: DraftSlot[]; semester: Semester; rules: Rules; notice: string }
function readDraft(): Partial<Draft> {
  try {
    const d: Partial<Draft> = JSON.parse(sessionStorage.getItem(DRAFT) ?? '{}')
    // Empty number fields are NaN, which JSON turns into null.
    return { ...d, rules: d.rules && { target: d.rules.target ?? NaN, marks: d.rules.marks ?? NaN, debar: d.rules.debar ?? NaN } }
  } catch { return {} }
}
const keepDraft = (d: Draft | null) => { try { d ? sessionStorage.setItem(DRAFT, JSON.stringify(d)) : sessionStorage.removeItem(DRAFT) } catch { /* not kept */ } }

export function Setup({ account, onDone }: { account: Account; onDone: (d: UserData) => Promise<void> }) {
  const [draft] = useState(readDraft)
  const { example } = useSite()
  const [step, setStep] = useState(draft.step ?? 0)
  const [slots, setSlots] = useState<DraftSlot[]>(draft.slots ?? [])
  const [semester, setSemester] = useState<Semester>(draft.semester ?? { start: '', end: '' })
  const [rules, setRules] = useState<Rules>(draft.rules ?? { target: NaN, marks: NaN, debar: NaN })
  const [notice, setNotice] = useState(draft.notice ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => keepDraft({ step, slots, semester, rules, notice }), [step, slots, semester, rules, notice])

  const go = (n: number) => { setError(''); setStep(n); scrollTo(0, 0) }
  const next = async () => {
    if (step === 1) {
      if (!slots.length) return setError('Add at least one class.')
      const bad = slotProblems(slots).size
      if (bad) return setError(`Fix the ${bad === 1 ? 'class' : `${bad} classes`} marked in red first.`)
    }
    if (step === 2) { const p = semesterProblem(semester); if (p) return setError(p) }
    if (step < 3) return go(step + 1)
    const p = rulesProblem(rules)
    if (p) return setError(p)
    setSaving(true)
    try {
      await onDone({
        version: 1, semester, rules, marks: {},
        slots: slots.map((s) => ({ id: newId(), day: s.day, start: s.start, end: s.end, subject: s.subject.trim(), ...(s.room?.trim() ? { room: s.room.trim() } : {}) })),
      })
      keepDraft(null)
    } catch { setError('Could not save. Nothing you entered is lost. Try again in a minute.'); setSaving(false) }
  }

  const titles = ['Add your timetable', 'Check your timetable', 'When does the semester run?', 'What are your college’s rules?']
  return (
    <main className="setup">
      <header className="setup-head">
        <div>
          <p>Step {step + 1} of 4</p>
          <h1>{titles[step]}</h1>
          <progress value={step + 1} max={4} aria-label="Setup progress" />
        </div>
        <Stampy mood="happy" size={92} />
      </header>
      <div className="setup-body">
        <Notice />
        {step === 0 && <Upload onRead={(rows, message) => { setSlots(rows); setNotice(message); go(1) }} />}
        {step === 1 && <>
          <p className={slots.length ? 'lead' : 'lead warn'}>{notice}</p>
          <TimetableEditor slots={slots} onChange={setSlots} />
        </>}
        {step === 2 && <>
          <p className="lead">AttendIT lists your classes for every day between these two dates. You can change them later.</p>
          <SemesterFields value={semester} onChange={setSemester} />
        </>}
        {step === 3 && <>
          <p className="lead">This is how AttendIT works out what you need to attend and when you are at risk.</p>
          <div className="example">
            <p><strong>Example: {example.name}</strong><br />{example.target}% attendance earns {example.marks} marks. Below {example.debar}% you are debarred.</p>
            <button className="btn small" onClick={() => setRules({ target: example.target, marks: example.marks, debar: example.debar })}>Use these</button>
          </div>
          <RulesFields value={rules} onChange={setRules} />
        </>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="setup-nav">
          {step > 0 ? <button className="btn plain" onClick={() => go(step - 1)}>Back</button> : <button className="btn plain" onClick={() => { keepDraft(null); account.signOut() }}>Sign out</button>}
          {step > 0 && <button className="btn" onClick={next} disabled={saving}>{step === 3 ? (saving ? 'Saving' : 'Open my dashboard') : 'Continue'}</button>}
        </div>
        {account.report && <details className="stuck"><summary>Stuck? Report a problem</summary><ReportForm send={account.report} /></details>}
        <Credit />
      </div>
    </main>
  )
}

export function Upload({ onRead }: { onRead: (rows: DraftSlot[], message: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)

  const take = async (file?: File) => {
    if (!file || busy !== null) return
    setError('')
    const problem = await fileProblem(file)
    if (problem) return setError(problem)
    setBusy(0)
    try {
      const rows = await readTimetable(file, setBusy)
      onRead(rows, rows.length
        ? `Found ${rows.length} classes. Pictures can be misread, so check each day before you continue.`
        : 'No classes could be read from that picture. Add them below, or go back and try a clearer one.')
    } catch (e) {
      console.warn(e)
      setError('That picture could not be read. Try another one, or type the timetable in.')
    } finally { setBusy(null) }
  }

  return (
    <div className="upload-wrap">
      <button
        className={`upload ${over ? 'over' : ''}`} disabled={busy !== null} onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]) }}
      >
        <svg width="112" height="84" viewBox="0 0 112 84" aria-hidden="true">
          <rect x="2" y="2" width="108" height="80" rx="6" fill="none" stroke="currentColor" strokeWidth="3" />
          <path d="M2 22H110M28 2V82M55 2V82M82 2V82M2 42H110M2 62H110" stroke="currentColor" strokeWidth="2" opacity=".45" />
          <rect x="30" y="24" width="24" height="17" fill="#0a9a6e" /><rect x="57" y="44" width="52" height="17" fill="#ffd92e" /><rect x="30" y="64" width="24" height="17" fill="#ec4a3f" />
        </svg>
        <strong>{busy !== null ? 'Reading your timetable' : 'Choose a picture of your timetable'}</strong>
        <span>{busy !== null ? (busy > 0 ? `${Math.round(busy * 100)}% done` : 'This can take up to a minute') : 'PNG or JPG, under 10 MB. A straight screenshot reads best.'}</span>
        {busy !== null && <progress value={busy || undefined} max={1} aria-label="Reading" />}
      </button>
      <input ref={input} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = '' }} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn plain" disabled={busy !== null} onClick={() => onRead([], 'Add each class you have in a normal week.')}>Type it in instead</button>
    </div>
  )
}
