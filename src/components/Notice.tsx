import { useState } from 'react'
import { useSite } from '../lib/site'
import { toKey } from '../lib/time'

const CLOSED = 'attendit:notice'

/** The announcement from the admin page, until the student closes it. `first`: on the page before signing in. */
export function Notice({ first }: { first?: boolean }) {
  const { notice } = useSite()
  const [closed, setClosed] = useState(() => { try { return localStorage.getItem(CLOSED) } catch { return null } })
  if (!notice || closed === notice.id || (first && !notice.first) || (notice.until && notice.until < toKey(new Date()))) return null
  const close = () => { try { localStorage.setItem(CLOSED, notice.id) } catch { /* this visit only */ } setClosed(notice.id) }
  return (
    <div className="notice" role="status">
      <p>{notice.text}</p>
      <button className="icon-btn" onClick={close} aria-label="Close this announcement">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  )
}
