import { useCallback, useEffect, useState } from 'react'
import { Splash } from '../App'
import { Credit } from '../components/Credit'
import { Stampy } from '../components/Stampy'
import { signInToAdmin, signOut, watchPerson, type Person } from '../lib/supabase'
import { healthOf } from './health'
import { Health } from './Health'
import { Reports } from './Reports'
import { overview, type Overview } from './server'
import { Students } from './Students'
import { Announce, Texts } from './Words'

const tabs = [
  ['students', 'Students', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M2 21c0-4 3-7 7-7s7 3 7 7 M16 3.5a4 4 0 0 1 0 7 M18 14.5c2.5 1 4 3.5 4 6.5'],
  ['reports', 'Reports', 'M4 4h16v12H10l-5 4v-4H4z M8 8.5h8 M8 12h5'],
  ['announce', 'Announce', 'M4 10v4h4l8 5V5L8 10z M19.5 9a4 4 0 0 1 0 6'],
  ['health', 'Health', 'M2 12h5l3-7 4 14 3-7h5'],
  ['texts', 'Texts', 'M4 20l1-5L16 4l4 4L9 19z M14 6l4 4'],
] as const
type Tab = (typeof tabs)[number][0]
const readTab = (): Tab => tabs.find(([id]) => `#${id}` === location.hash)?.[0] ?? 'students'

export interface Part { data: Overview; reload: () => Promise<void> }

export function Admin() {
  const [person, setPerson] = useState<Person | null>()
  useEffect(() => watchPerson(setPerson, () => { /* the front page handles coming back from Google */ }), [])
  if (person === undefined) return <Splash text="Opening the admin page" />
  if (!person) return <Gate title="AttendIT admin" text="Sign in with the Google account that looks after AttendIT." button="Continue with Google" act={signInToAdmin} />
  return <Board key={person.id} email={person.email} />
}

function Gate({ title, text, button, act, children }: { title: string; text: string; button: string; act: () => unknown; children?: React.ReactNode }) {
  return <main className="splash"><Stampy mood="happy" size={120} /><h1>{title}</h1><p>{text}</p>{children}<button className="btn" onClick={() => void act()}>{button}</button></main>
}

function Board({ email }: { email: string }) {
  const [data, setData] = useState<Overview | null>()
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState(readTab)
  const reload = useCallback(async () => {
    setBusy(true)
    try { setData(await overview()); setError(false) } catch { setError(true) } finally { setBusy(false) }
  }, [])
  useEffect(() => { void reload() }, [reload])
  useEffect(() => {
    const on = () => { setTab(readTab()); scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])

  if (data === null) return <Gate title="This account can't open it" text={`You are signed in as ${email}, which is not an admin of AttendIT.`} button="Sign out and use another account" act={signOut}><p><a href="/">Open the app instead</a></p></Gate>
  if (!data) return error
    ? <Gate title="No answer from the database" text="Check your own connection first. If that is fine, the database may be paused, which happens on the free plan after a week without use. It can only be started again in Supabase." button="Try again" act={reload}><p><a href="https://supabase.com/dashboard/project/uauhbqlgtpagusupduoc" target="_blank" rel="noopener">Open Supabase</a></p></Gate>
    : <Splash text="Opening the admin page" />

  const worst = healthOf(data).worst
  const part = { data, reload }
  return (
    <div className="app admin">
      <nav aria-label="Main">
        <span className="brand">AttendIT<small>admin</small></span>
        {tabs.map(([id, label, d]) => (
          <a key={id} href={`#${id}`} aria-current={tab === id ? 'page' : undefined}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
            {label}
            {id === 'reports' && data.open > 0 && <b className="count" aria-label={`${data.open} open`}>{data.open}</b>}
            {id === 'health' && worst !== 'good' && <b className="count" aria-label="needs a look">!</b>}
          </a>
        ))}
      </nav>
      <main>
        <div className="page">
          {error && <p className="error" role="alert">The newest numbers could not be fetched. These are from a moment ago.</p>}
          {tab === 'students' && <Students data={data} />}
          {tab === 'reports' && <Reports {...part} />}
          {tab === 'announce' && <Announce {...part} />}
          {tab === 'health' && <Health {...part} />}
          {tab === 'texts' && <Texts {...part} />}
          <div className="btns foot">
            <button className="btn small plain" onClick={reload} disabled={busy}>{busy ? 'Refreshing' : 'Refresh numbers'}</button>
            <a className="btn small plain" href="/">Open the app</a>
            <button className="btn small plain" onClick={() => void signOut()}>Sign out</button>
          </div>
        </div>
        <Credit />
      </main>
    </div>
  )
}
