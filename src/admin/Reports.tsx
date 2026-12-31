import { useState } from 'react'
import type { Part } from './Admin'
import { setReport, type SentReport } from './server'
import { useSave } from './useSave'

export function Reports({ data, reload }: Part) {
  const { busy, msg, run } = useSave()
  const [sure, setSure] = useState<number>()
  const act = (r: SentReport, action: 'done' | 'open' | 'delete') => {
    setSure(undefined)
    void run(async () => { await setReport(r.id, action); await reload() }, { done: 'Marked as solved.', open: 'Opened again.', delete: 'Deleted.' }[action])
  }
  return (
    <>
      <div className="page-head"><h1>Reports</h1></div>
      <p className="lead">What students wrote under Settings or during setup. {data.open ? `${data.open} still open.` : 'Nothing is waiting for you.'}</p>
      {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}
      {data.reports.length === 0 && <p className="empty-box">No reports yet. They appear here as soon as a student sends one.</p>}
      <ul className="reports">
        {data.reports.map((r) => (
          <li key={r.id} className={r.done ? 'done' : ''}>
            <p className="note"><strong>{r.kind === 'problem' ? 'Problem' : 'Idea'}</strong>, {new Date(r.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}{r.done && ', solved'}</p>
            <p className="message">{r.message}</p>
            {r.device && <details><summary>Their browser</summary><p className="note">{r.device}</p></details>}
            <div className="btns">
              <button className="btn small plain" disabled={busy} onClick={() => act(r, r.done ? 'open' : 'done')}>{r.done ? 'Open again' : 'Mark as solved'}</button>
              {r.email && <a className="btn small plain" href={`mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent('Your AttendIT report')}`}>Reply to {r.email}</a>}
              {sure === r.id
                ? <><button className="btn small danger" disabled={busy} onClick={() => act(r, 'delete')}>Delete for good</button><button className="btn small plain" onClick={() => setSure(undefined)}>Keep it</button></>
                : <button className="btn small plain" disabled={busy} onClick={() => setSure(r.id)}>Delete</button>}
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
