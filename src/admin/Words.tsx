import { useState } from 'react'
import { RulesFields, rulesProblem } from '../components/SemesterForm'
import { original, tidySite } from '../lib/site'
import { toKey } from '../lib/time'
import type { Part } from './Admin'
import { saveSite } from './server'
import { useSave } from './useSave'

export function Announce({ data, reload }: Part) {
  const live = tidySite(data.site).notice
  const today = toKey(new Date())
  const over = !!live?.until && live.until < today
  const [text, setText] = useState(live?.text ?? '')
  const [until, setUntil] = useState(live?.until ?? '')
  const [first, setFirst] = useState(live?.first ?? false)
  const { busy, msg, setMsg, run } = useSave()

  const publish = () => {
    if (!text.trim()) return setMsg({ ok: false, text: 'Write the announcement first.' })
    if (until && until < today) return setMsg({ ok: false, text: 'The last day is already over. Choose a later one or leave it empty.' })
    void run(async () => {
      // A new id, so that students who closed the last one see this one.
      await saveSite({ notice: { id: String(Date.now()), text: text.trim(), first, ...(until ? { until } : {}) } })
      await reload()
    }, 'Published.')
  }
  const takeDown = () => run(async () => { await saveSite({ notice: null }); await reload(); setText(''); setUntil(''); setFirst(false) }, 'Taken down.')

  return (
    <>
      <div className="page-head"><h1>Announcement</h1></div>
      <p className="lead">One message at the top of the app for every student, until they close it. It reaches them when they reload, or within about 3 hours of using the app.</p>
      <p className={live && !over ? 'ok' : 'note'}>{!live ? 'Nothing is showing right now.' : over ? 'The last announcement is over and no longer shows.' : 'The announcement below is showing now.'}</p>
      <div className="form">
        <label className="field">Message<textarea rows={3} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder="Exam week, good luck!" /></label>
        <p className="note">{text.length} of 300 letters</p>
        <label className="field short">Last day to show it (optional)<input type="date" min={today} value={until} onChange={(e) => setUntil(e.target.value)} /></label>
        <label className="check"><input type="checkbox" checked={first} onChange={(e) => setFirst(e.target.checked)} />Also show it on the first page, before signing in</label>
        {text.trim() && <><p className="note">Students will see:</p><div className="notice"><p>{text.trim()}</p></div></>}
        <div className="btns">
          <button className="btn" onClick={publish} disabled={busy}>{live && !over ? 'Publish again' : 'Publish'}</button>
          {live && <button className="btn plain" onClick={takeDown} disabled={busy}>Take it down</button>}
        </div>
        {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}
      </div>
    </>
  )
}

export function Texts({ data, reload }: Part) {
  const now = tidySite(data.site)
  const [tagline, setTagline] = useState(now.tagline)
  const [example, setExample] = useState(now.example)
  const { busy, msg, setMsg, run } = useSave()

  const save = () => {
    const p = !tagline.trim() ? 'Write the first page text.' : !example.name.trim() ? 'Write the college name.' : rulesProblem(example)
    if (p) return setMsg({ ok: false, text: p })
    void run(async () => { await saveSite({ tagline: tagline.trim(), example: { ...example, name: example.name.trim() } }); await reload() }, 'Saved. Students see it when they next open the first page or setup.')
  }
  const reset = () => run(async () => { await saveSite({ tagline: null, example: null }); await reload(); setTagline(original.tagline); setExample(original.example) }, 'The original texts are back.')

  return (
    <>
      <div className="page-head"><h1>Texts</h1></div>
      <div className="form">
        <h2>First page</h2>
        <label className="field">Under the name AttendIT<textarea rows={2} maxLength={160} value={tagline} onChange={(e) => setTagline(e.target.value)} /></label>
        <h2>Example college rules</h2>
        <p className="note">Shown in the last step of setup, where students can fill in their rules from it with one press. Rules that students already saved do not change.</p>
        <label className="field">College<input maxLength={60} value={example.name} onChange={(e) => setExample({ ...example, name: e.target.value })} /></label>
        <RulesFields value={example} onChange={(r) => setExample({ ...example, ...r })} />
        <div className="btns">
          <button className="btn" onClick={save} disabled={busy}>Save</button>
          <button className="btn plain" onClick={reset} disabled={busy}>Put the original texts back</button>
        </div>
        {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}
      </div>
    </>
  )
}
