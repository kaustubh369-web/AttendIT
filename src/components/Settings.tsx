import { useEffect, useState } from 'react'
import type { Account } from '../App'
import type { UserData } from '../types'
import type { Store } from '../lib/store'
import { currentSlots, subjectsOf } from '../lib/attendance'
import { isMuted, play, setMuted } from '../lib/sound'
import { ReportForm } from './ReportForm'
import { RulesFields, SemesterFields, rulesProblem, semesterProblem } from './SemesterForm'

/** India time on every device, so that two people can compare. */
const version = new Date(__BUILT__).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

export function Settings({ data, store, account }: { data: UserData; store: Store; account: Account }) {
  const [semester, setSemester] = useState(data.semester)
  const [rules, setRules] = useState(data.rules)
  const [muted, mute] = useState(isMuted)
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>()
  const [ask, setAsk] = useState<'semester' | 'account'>()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { void store.refresh?.() }, [store])

  const run = async (job: () => Promise<void>, done: string) => {
    setMsg(undefined); setBusy(true)
    try { await job(); setMsg({ ok: true, text: done }) }
    catch { setMsg({ ok: false, text: 'That did not go through. Check your connection and try again.' }) }
    finally { setBusy(false) }
  }
  const save = () => {
    const p = semesterProblem(semester) || rulesProblem(rules)
    if (p) return setMsg({ ok: false, text: p })
    void run(() => store.update({ semester, rules }), 'Saved.')
  }
  const rename = () => {
    const name = to.trim()
    if (!from || !name) return setMsg({ ok: false, text: 'Choose a subject and type its new name.' })
    void run(() => store.update({ slots: data.slots.map((s) => (s.subject === from ? { ...s, subject: name } : s)) }), `Renamed to ${name}.`)
    setFrom(''); setTo('')
  }

  return (
    <section className="page settings">
      <div className="page-head"><h1>Settings</h1></div>
      {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}

      <h2>Semester and rules</h2>
      <SemesterFields value={semester} onChange={setSemester} />
      <RulesFields value={rules} onChange={setRules} />
      <button className="btn" onClick={save} disabled={busy}>Save changes</button>

      <h2>Rename a subject</h2>
      <p className="note">Its stamps come with it. Giving two subjects the same name joins them.</p>
      <div className="fields">
        <label className="field">Subject<select value={from} onChange={(e) => { setFrom(e.target.value); setTo(e.target.value) }}><option value="">Choose</option>{subjectsOf(currentSlots(data)).map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="field">New name<input maxLength={60} value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <button className="btn" onClick={rename} disabled={busy}>Rename subject</button>

      <h2>Sounds</h2>
      <label className="check"><input type="checkbox" checked={!muted} onChange={(e) => { mute(!e.target.checked); setMuted(!e.target.checked) }} />Play a sound with each stamp</label>
      <div className="btns"><button className="btn small plain" onClick={() => play('P', true)}>Hear present</button><button className="btn small plain" onClick={() => play('A', true)}>Hear absent</button><button className="btn small plain" onClick={() => play('S', true)}>Hear suspended</button></div>

      {account.report && <><h2>Tell us</h2><ReportForm send={account.report} /></>}

      <h2>{account.email !== undefined ? `Signed in as ${account.email}` : 'Trying it out on this device'}</h2>
      <div className="btns">
        <button className="btn small plain" onClick={account.signOut}>{account.email !== undefined ? 'Sign out' : 'Leave try-out'}</button>
        <button className="btn small plain" onClick={() => setAsk('semester')}>Start a new semester</button>
        <button className="btn small danger" onClick={() => setAsk('account')}>Delete my {account.email !== undefined ? 'account and data' : 'data'}</button>
      </div>
      {ask && (
        <div className="confirm" role="alertdialog" aria-label="Please confirm">
          <p>{ask === 'semester' ? 'This erases your timetable and every stamp, then starts setup again. It cannot be undone.' : 'This erases your timetable, every stamp and your account. It cannot be undone.'}</p>
          <div className="btns">
            <button className="btn small plain" autoFocus onClick={() => setAsk(undefined)}>Keep everything</button>
            <button className="btn small danger" disabled={busy} onClick={() => run(ask === 'semester' ? store.clear : account.deleteAccount, 'Deleted.')}>{ask === 'semester' ? 'Erase and start again' : 'Delete it all'}</button>
          </div>
        </div>
      )}
      <p className="note" style={{ marginTop: 16 }}>App version: {version}</p>
    </section>
  )
}
