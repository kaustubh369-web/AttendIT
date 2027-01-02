import { useEffect, useMemo, useState } from 'react'
import { supabaseConfig } from './supabaseConfig'
import type { Person } from './lib/supabase'
import { deviceStore, type Store } from './lib/store'
import type { UserData } from './types'
import type { Report } from './lib/site'
import { SignIn } from './components/SignIn'
import { Setup } from './components/Setup'
import { Home } from './components/Home'
import { Stampy } from './components/Stampy'
import { DELETE_ACCOUNT, DeleteAccount } from './components/DeleteAccount'

const cloud = supabaseConfig !== null
const GUEST = 'attendit:guest'

export interface Account { email?: string; signOut: () => void; deleteAccount: () => Promise<void>; report?: (r: Report) => Promise<void> }

export function App() {
  const [user, setUser] = useState<Person | null | undefined>(cloud ? undefined : null)
  const [guest, setGuest] = useState(() => { try { return localStorage.getItem(GUEST) === '1' } catch { return false } })
  const [data, setData] = useState<UserData | null | undefined>()
  const [error, setError] = useState('')
  const [api, setApi] = useState<typeof import('./lib/supabase')>()
  const [signIn, setSignIn] = useState<'waiting' | 'failed'>()
  const [leaving, setLeaving] = useState(false)
  const [deleting, setDeleting] = useState(() => cloud && location.hash === DELETE_ACCOUNT)
  const [deleted, setDeleted] = useState(false)

  useEffect(() => {
    const on = () => setDeleting(cloud && location.hash === DELETE_ACCOUNT)
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])

  useEffect(() => {
    if (!cloud) return
    let stop = () => {}
    let gone = false
    import('./lib/supabase').then((m) => { if (!gone) { setApi(m); stop = m.watchPerson(setUser, setSignIn) } })
      .catch(() => setError('AttendIT could not load. Check your connection and reload.'))
    return () => { gone = true; stop() }
  }, [])

  const uid = user?.id

  const store: Store | null = useMemo(
    () => (uid && api ? api.cloudStore(uid) : guest ? deviceStore() : null), [uid, api, guest])

  useEffect(() => {
    setData(undefined)
    setError('')
    return store?.subscribe((d) => { setData(d); setError('') }, () => setError('Your attendance could not be loaded yet. AttendIT will keep trying.'))
  }, [store])

  const enterGuest = () => { try { localStorage.setItem(GUEST, '1') } catch { /* this visit only */ } setGuest(true) }
  const leaveGuest = () => { try { localStorage.removeItem(GUEST) } catch { /* nothing saved */ } setGuest(false) }

  if (deleting && deleted) return <DeleteAccount done />
  // Before the attendance is loaded: someone who wants to leave should not have to wait for it.
  if (deleting && user && api) return <DeleteAccount email={user.email} onDelete={async () => { await api.deleteAccount(user.id); setDeleted(true) }} />
  if (error) return <Splash text={error} retry />
  if (leaving) return <Splash text="Signing you out" />
  if (user === undefined) return <Splash text={signIn === 'waiting' ? 'AttendIT is very busy right now. Keep this page open and you will be signed in as soon as there is room.' : 'Opening your register'} />
  if (!store && deleting) return <SignIn failed={signIn === 'failed'} onSignIn={api ? api.signInToDelete : null} onGuest={null} why="To delete your account and data, first sign in with the Google account you use for AttendIT." />
  if (!store) return <SignIn failed={signIn === 'failed'} onSignIn={api ? api.signIn : null} onGuest={cloud ? null : enterGuest} />
  if (data === undefined) return <Splash text="Opening your register" />

  const account: Account = user && api
    ? {
      email: user.email,
      signOut: () => void (async () => { setLeaving(true); try { await store.leave?.(); await api.signOut() } finally { setLeaving(false) } })(),
      deleteAccount: () => api.deleteAccount(user.id),
      report: api.sendReport,
    }
    : { signOut: leaveGuest, deleteAccount: async () => { await store.clear(); leaveGuest() } }

  return data ? <Home data={data} store={store} account={account} /> : <Setup account={account} onDone={(d) => store.save(d)} />
}

export function Splash({ text, retry }: { text: string; retry?: boolean }) {
  return (
    <main className="splash">
      <Stampy mood="happy" size={120} /><p role="status">{text}</p>
      {retry && <button className="btn" onClick={() => location.reload()}>Reload</button>}
    </main>
  )
}
