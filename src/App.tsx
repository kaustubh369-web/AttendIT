import { useEffect, useMemo, useState } from 'react'
import { supabaseConfig } from './supabaseConfig'
import type { Person } from './lib/supabase'
import { deviceStore, type Store } from './lib/store'
import type { UserData } from './types'
import { SignIn } from './components/SignIn'
import { Setup } from './components/Setup'
import { Home } from './components/Home'
import { Stampy } from './components/Stampy'

const cloud = supabaseConfig !== null
const GUEST = 'attendit:guest'

export interface Account { email?: string; signOut: () => void; deleteAccount: () => Promise<void> }

export function App() {
  const [user, setUser] = useState<Person | null | undefined>(cloud ? undefined : null)
  const [guest, setGuest] = useState(() => { try { return localStorage.getItem(GUEST) === '1' } catch { return false } })
  const [data, setData] = useState<UserData | null | undefined>()
  const [error, setError] = useState('')
  const [api, setApi] = useState<typeof import('./lib/supabase')>()
  const [signInFailed, setSignInFailed] = useState(false)
  const [google, setGoogle] = useState<boolean>()

  useEffect(() => {
    if (!cloud) return
    let stop = () => {}
    let gone = false
    import('./lib/supabase').then((m) => { if (!gone) { setApi(m); stop = m.watchPerson(setUser, () => setSignInFailed(true)) } })
      .catch(() => setError('AttendIT could not load. Check your connection and reload.'))
    return () => { gone = true; stop() }
  }, [])

  const uid = user?.id
  useEffect(() => { if (api && user === null) void api.googleReady().then(setGoogle) }, [api, user])

  const store: Store | null = useMemo(
    () => (uid && api ? api.cloudStore(uid) : guest ? deviceStore() : null), [uid, api, guest])

  useEffect(() => {
    setData(undefined)
    setError('')
    return store?.subscribe(setData, () => setError('Your attendance could not be loaded. Check your connection and reload.'))
  }, [store])

  const enterGuest = () => { try { localStorage.setItem(GUEST, '1') } catch { /* this visit only */ } setGuest(true) }
  const leaveGuest = () => { try { localStorage.removeItem(GUEST) } catch { /* nothing saved */ } setGuest(false) }

  if (error) return <Splash text={error} />
  if (user === undefined) return <Splash text="Opening your register" />
  if (!store) return <SignIn failed={signInFailed} onSignIn={api && google ? api.signIn : null} onGuest={!cloud || google === false ? enterGuest : null} />
  if (data === undefined) return <Splash text="Opening your register" />

  const account: Account = user && api
    ? {
      email: user.email,
      signOut: () => void (async () => { await store.leave?.(); await api.signOut() })(),
      deleteAccount: () => api.deleteAccount(user.id),
    }
    : { signOut: leaveGuest, deleteAccount: async () => { await store.clear(); leaveGuest() } }

  return data ? <Home data={data} store={store} account={account} /> : <Setup account={account} onDone={(d) => store.save(d)} />
}

function Splash({ text }: { text: string }) {
  return <main className="splash"><Stampy mood="happy" size={120} /><p role="status">{text}</p></main>
}
