import { useEffect, useMemo, useState } from 'react'
import type { User } from 'firebase/auth'
import { firebaseConfig } from './firebaseConfig'
import { deviceStore, type Store } from './lib/store'
import type { UserData } from './types'
import { SignIn } from './components/SignIn'
import { Setup } from './components/Setup'
import { Home } from './components/Home'
import { Stampy } from './components/Stampy'

const cloud = firebaseConfig !== null || import.meta.env.VITE_USE_EMULATOR === '1'
const GUEST = 'attendit:guest'

export interface Account { name: string; user?: User; signOut: () => void; deleteAccount: () => Promise<void> }

export function App() {
  const [user, setUser] = useState<User | null | undefined>(cloud ? undefined : null)
  const [guest, setGuest] = useState(() => { try { return !cloud && localStorage.getItem(GUEST) === '1' } catch { return false } })
  const [data, setData] = useState<UserData | null | undefined>()
  const [error, setError] = useState('')
  const [fb, setFb] = useState<typeof import('./lib/firebase')>()

  useEffect(() => {
    if (!cloud) return
    let stop = () => {}
    let gone = false
    import('./lib/firebase').then((m) => { if (!gone) { setFb(m); stop = m.watchUser(setUser) } })
      .catch(() => setError('AttendIT could not load. Check your connection and reload.'))
    return () => { gone = true; stop() }
  }, [])

  const uid = user?.uid
  const store: Store | null = useMemo(
    () => (uid && fb ? fb.cloudStore(uid) : guest ? deviceStore() : null), [uid, fb, guest])

  useEffect(() => {
    setData(undefined)
    setError('')
    return store?.subscribe(setData, () => setError('Your attendance could not be loaded. Check your connection and reload.'))
  }, [store])

  const enterGuest = () => { try { localStorage.setItem(GUEST, '1') } catch { /* this visit only */ } setGuest(true) }
  const leaveGuest = () => { try { localStorage.removeItem(GUEST) } catch { /* nothing saved */ } setGuest(false) }

  if (error) return <Splash text={error} />
  if (user === undefined) return <Splash text="Opening your register" />
  if (!store) return <SignIn onSignIn={fb ? fb.signIn : null} onGuest={cloud ? null : enterGuest} />
  if (data === undefined) return <Splash text="Opening your register" />

  const account: Account = user && fb
    ? { name: user.displayName ?? 'Student', user, signOut: () => void fb.signOut(), deleteAccount: () => fb.deleteAccount(user) }
    : { name: 'Student', signOut: leaveGuest, deleteAccount: async () => { await store.clear(); leaveGuest() } }

  return data ? <Home data={data} store={store} account={account} /> : <Setup account={account} onDone={(d) => store.save(d)} />
}

function Splash({ text }: { text: string }) {
  return <main className="splash"><Stampy mood="happy" size={120} /><p role="status">{text}</p></main>
}
