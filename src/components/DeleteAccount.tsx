import { useState } from 'react'
import { Stampy } from './Stampy'

/** Where public/delete-account.html sends people. Google Play asks for a way to do this without the Android app. */
export const DELETE_ACCOUNT = '#delete-account'

const leave = () => { location.hash = '' }

type Props = { done: true } | { done?: false; email: string; onDelete: () => Promise<void> }

export function DeleteAccount(props: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (props.done) {
    return <main className="splash"><Stampy mood="happy" size={120} /><p role="status">Your account and everything in it are deleted.</p><button className="btn" onClick={leave}>Done</button></main>
  }
  const { email, onDelete } = props
  const go = async () => {
    setBusy(true); setError('')
    try { await onDelete() } catch { setError('Nothing was deleted. Check your connection and try again.'); setBusy(false) }
  }
  return (
    <main className="splash">
      <h1>Delete your account?</h1>
      <p>This erases the AttendIT account {email}, its timetable, every stamp and any reports you sent. It cannot be undone.</p>
      {error && <p role="alert">{error}</p>}
      <div className="btns">
        <button className="btn plain" onClick={leave} disabled={busy}>Keep everything</button>
        <button className="btn danger" onClick={go} disabled={busy}>{busy ? 'Deleting' : 'Delete it all'}</button>
      </div>
    </main>
  )
}
