import { useEffect, useState } from 'react'
import { Credit } from './Credit'
import { Notice } from './Notice'
import { Stampy } from './Stampy'
import { useSite } from '../lib/site'

/** Google refuses to open inside the browsers built into these apps. */
const insideApp = /Instagram|FBAN|FBAV|Snapchat|Line\/|; wv\)/.test(navigator.userAgent)

export function SignIn({ failed, onSignIn, onGuest, why }: { failed: boolean; onSignIn: null | (() => Promise<unknown>); onGuest: null | (() => void); why?: string }) {
  const { tagline } = useSite()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Coming back with the Back button can show this page as it was left, still waiting for Google.
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) setBusy(false) }
    addEventListener('pageshow', onShow)
    return () => removeEventListener('pageshow', onShow)
  }, [])
  const problem = error || (failed && !busy ? 'Google sign-in did not finish. Try again in a minute.' : '')
  const go = async () => {
    setBusy(true); setError('')
    try { await onSignIn!() } catch { setError('Google could not be opened. Check your connection and try again.'); setBusy(false) }
  }
  return (
    <main className="signin">
      <div className="signin-art" aria-hidden="true">
        <span className="ink big P">Present</span>
        <span className="ink big A">Absent</span>
        <span className="ink big S">Suspended</span>
        <Stampy mood="happy" size={190} />
      </div>
      <div className="signin-copy">
        <h1>AttendIT</h1>
        <p>{why ?? tagline}</p>
        <Notice first />
        <button className="btn google" onClick={go} disabled={!onSignIn || busy}>
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z" /><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z" /></svg>
          {busy ? 'Opening Google' : 'Continue with Google'}
        </button>
        {insideApp && onSignIn && <p className="note">Google sign-in does not work inside this app’s browser. Open {location.host} in Chrome or Safari instead.</p>}
        {problem && <p className="error" role="alert">{problem}</p>}
        {onGuest && <>
          <p className="note">This is a try-out version. Everything is saved on this device only.</p>
          <button className="btn plain" onClick={onGuest}>Try it on this device</button>
        </>}
        <p className="note"><a href="privacy.html">Privacy policy</a></p>
        <Credit big />
      </div>
    </main>
  )
}
