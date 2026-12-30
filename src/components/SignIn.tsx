import { useState } from 'react'
import { Stampy } from './Stampy'

const messages: Record<string, string> = {
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/unauthorized-domain': 'This web address is not on the app’s sign-in list yet.',
}

export function SignIn({ onSignIn, onGuest }: { onSignIn: null | (() => Promise<unknown>); onGuest: null | (() => void) }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const go = async () => {
    setBusy(true); setError('')
    try { await onSignIn!() } catch (e) {
      const code = (e as { code?: string }).code ?? ''
      if (!/popup-closed|cancelled-popup/.test(code)) setError(messages[code] ?? 'Google sign-in did not finish. Try again.')
    } finally { setBusy(false) }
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
        <p>Stamp every class. Know exactly how many you can miss before it costs you marks.</p>
        <button className="btn google" onClick={go} disabled={!onSignIn || busy}>
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z" /><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z" /></svg>
          {busy ? 'Waiting for Google' : 'Continue with Google'}
        </button>
        {error && <p className="error" role="alert">{error}</p>}
        {onGuest && <>
          <p className="note">Google sign-in turns on once Firebase is connected. Until then you can try the whole app, saved on this device only.</p>
          <button className="btn plain" onClick={onGuest}>Try it on this device</button>
        </>}
      </div>
    </main>
  )
}
