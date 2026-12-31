import { useState } from 'react'
import type { Report } from '../lib/site'

export function ReportForm({ send }: { send: (r: Report) => Promise<void> }) {
  const [kind, setKind] = useState<Report['kind']>('problem')
  const [message, setMessage] = useState('')
  const [reply, setReply] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>()

  const go = async () => {
    if (message.trim().length < 3) return setMsg({ ok: false, text: 'Write what happened first.' })
    setBusy(true); setMsg(undefined)
    try {
      await send({ kind, message: message.trim(), reply })
      setMessage('')
      setMsg({ ok: true, text: 'Sent. Thank you, this helps everyone.' })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message === 'limit' ? 'You have sent five today, which is the most for one day. Try again tomorrow.' : 'It was not sent. Check your connection and try again.' })
    } finally { setBusy(false) }
  }
  return (
    <div className="report">
      <div className="kinds" role="group" aria-label="What is it about?">
        <button className="btn small plain" aria-pressed={kind === 'problem'} onClick={() => setKind('problem')}>Something is wrong</button>
        <button className="btn small plain" aria-pressed={kind === 'idea'} onClick={() => setKind('idea')}>I have an idea</button>
      </div>
      <label className="field">{kind === 'problem' ? 'What happened, and what did you expect?' : 'What would make AttendIT better?'}
        <textarea rows={4} maxLength={1500} value={message} onChange={(e) => setMessage(e.target.value)} />
      </label>
      <label className="check"><input type="checkbox" checked={reply} onChange={(e) => setReply(e.target.checked)} />I would like a reply, so send my email address too</label>
      <p className="note">The kind of browser you use and its screen size are sent with it. Your attendance is not.</p>
      <button className="btn" onClick={go} disabled={busy}>{busy ? 'Sending' : 'Send'}</button>
      {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}
    </div>
  )
}
