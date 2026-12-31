import { useEffect, useMemo, useState } from 'react'
import type { Account } from '../App'
import type { UserData } from '../types'
import type { Store } from '../lib/store'
import { forecast, occurrences, streak, tally } from '../lib/attendance'
import { toKey } from '../lib/time'
import { headline, pctText, verdict } from '../lib/verdict'
import { Credit } from './Credit'
import { Notice } from './Notice'
import { Stampy, moodFor } from './Stampy'
import { Today } from './Today'
import { Week } from './Week'
import { Stats } from './Stats'
import { Settings } from './Settings'

const tabs = [
  ['today', 'Classes', 'M4 5h16v15H4z M4 10h16 M8 3v4 M16 3v4'],
  ['timetable', 'Timetable', 'M4 4h16v16H4z M4 9.5h16 M4 15h16 M10 4v16'],
  ['stats', 'Analytics', 'M12 3a9 9 0 1 0 9 9h-9z M15 3.6A9 9 0 0 1 20.4 9H15z'],
  ['preferences', 'Settings', 'M4 7h9 M17 7h3 M4 17h3 M11 17h9 M15 4.5v5 M9 14.5v5'],
] as const
type Tab = (typeof tabs)[number][0]
const readTab = (): Tab => tabs.find(([id]) => `#${id}` === location.hash)?.[0] ?? 'today'

/** Today's date, kept right when the app is left open overnight. */
function useToday() {
  const [today, setToday] = useState(() => toKey(new Date()))
  useEffect(() => {
    const check = () => setToday(toKey(new Date()))
    const t = setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check) }
  }, [])
  return today
}

export function Home({ data, store, account }: { data: UserData; store: Store; account: Account }) {
  const [tab, setTab] = useState<Tab>(readTab)
  const today = useToday()
  const [error, setError] = useState('')
  const [waiting, setWaiting] = useState(false)
  useEffect(() => store.onWaiting?.(setWaiting), [store])
  useEffect(() => {
    const on = () => { setTab(readTab()); scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])

  const all = useMemo(() => occurrences(data), [data])
  const f = forecast(tally(all), data.rules)
  const run = streak(all)
  const guard = (p: Promise<void>) => { setError(''); p.catch(() => setError('That change was not saved. Check your connection and try again.')) }

  return (
    <div className="app">
      <nav aria-label="Main">
        <span className="brand">AttendIT</span>
        {tabs.map(([id, label, d]) => (
          <a key={id} href={`#${id}`} aria-current={tab === id ? 'page' : undefined}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
            {label}
          </a>
        ))}
      </nav>
      <main>
        {(tab === 'today' || tab === 'stats') && (
          <header className="status">
            <Stampy mood={moodFor[f.level]} size={112} />
            <div>
              <h1>{headline(f)}</h1>
              <p className="verdict">{verdict(f, data.rules)}</p>
              {run > 1 && <p className="streak">{run} classes attended in a row</p>}
            </div>
            <p className="overall"><strong>{pctText(f.pct)}</strong> overall</p>
          </header>
        )}
        <Notice />
        {waiting && <p className="note waiting" role="status">Your latest stamps are safe on this device. They will be sent as soon as AttendIT can be reached.</p>}
        {error && <p className="error toast" role="alert">{error}</p>}
        {tab === 'today' && <Today data={data} all={all} today={today} onMarks={(m) => guard(store.setMarks(m))} />}
        {tab === 'timetable' && <Week data={data} today={today} onEdit={() => void store.refresh?.()} onSave={(slots) => store.update({ slots })} />}
        {tab === 'stats' && <Stats data={data} all={all} today={today} />}
        {tab === 'preferences' && <Settings data={data} store={store} account={account} />}
        <Credit />
      </main>
    </div>
  )
}
