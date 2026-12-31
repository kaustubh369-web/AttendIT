import type { ReactNode } from 'react'
import { tidySite } from '../lib/site'
import type { Part } from './Admin'
import { healthOf, LIMITS, type Level } from './health'
import { saveSite } from './server'
import { useSave } from './useSave'

const PROJECT = 'https://supabase.com/dashboard/project/uauhbqlgtpagusupduoc'
const says: Record<Level, string> = { good: 'Good', watch: 'Keep an eye on it', act: 'Needs you now' }
const count = (n: number) => n.toLocaleString('en-IN')
const Out = ({ to, children }: { to: string; children: ReactNode }) => <a className="btn small plain" href={to} target="_blank" rel="noopener">{children}</a>

function Item({ level, title, value, part, children, fix }: { level: Level; title: string; value: string; part?: number; children: ReactNode; fix: ReactNode }) {
  return (
    <li className={`health ${level}`}>
      <div className="health-head"><h2>{title}</h2><span className="level"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={level === 'good' ? 'M5 12.5l4.5 4.5L19 7' : 'M12 4v10 M12 19.5v.1'} /></svg>{says[level]}</span></div>
      <p className="value">{value}</p>
      {part !== undefined && <span className="bar"><i style={{ width: `${Math.min(100, Math.max(part * 100, part ? 0.5 : 0))}%` }} /></span>}
      <p className="note">{children}</p>
      <div className="btns">{fix}</div>
    </li>
  )
}

export function Health({ data, reload }: Part) {
  const h = healthOf(data)
  const saving = tidySite(data.site).saving
  const { busy, msg, run } = useSave()
  const toggle = () => run(async () => { await saveSite({ saving: saving ? null : true }); await reload() }, saving ? 'Saver mode is off.' : 'Saver mode is on. Apps pick it up as students use them, within about 3 hours.')
  const mb = data.bytes / 1024 / 1024
  const tell = <a className="btn small plain" href="#announce">Tell students</a>
  return (
    <>
      <div className="page-head"><h1>Health</h1></div>
      <p className="lead">{{ good: 'Everything looks good.', watch: 'Working, but look at the marked parts below.', act: 'Something needs you now. It is marked below.' }[h.worst]}</p>
      {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}
      <ul className="healths">
        <Item level={h.levels.calls} title="Requests today" value={`About ${count(h.calls.now)} of ${count(LIMITS.calls)}`} part={h.calls.now / LIMITS.calls}
          fix={<><button className="btn small" disabled={busy} onClick={toggle}>{saving ? 'Turn saver mode off' : 'Turn saver mode on'}</button><Out to="https://dash.cloudflare.com/?to=/:account/workers/plans">Raise the limit in Cloudflare</Out></>}>
          Cloudflare's free limit. It starts again at 5:30 AM India time. Over it, the app still opens and keeps stamps on the phone, but cannot save them online until then. The busiest of the last 7 days had about {count(h.calls.most)}.
          {' '}Saver mode makes apps check in less often, so a change made on another device can take up to 4 hours to appear. It is {saving ? 'on' : 'off'}.
        </Item>
        <Item level={h.levels.busy} title="Sign-in is too busy" value={h.busy.now ? `About ${count(h.busy.now)} times today` : h.busy.week ? `Not today, about ${count(h.busy.week)} times in 7 days` : 'Did not happen in 7 days'}
          fix={<><Out to={`${PROJECT}/auth/rate-limits`}>Raise the limit in Supabase</Out>{tell}</>}>
          All students share one limit for signing in. When it is reached, they wait and get in by themselves. If it happens, raise "token refreshes", which can only be done in Supabase.
        </Item>
        <Item level={h.levels.signin} title="Failed Google sign-ins today" value={`${count(h.signin.failed)} failed, ${count(h.signin.ok)} worked`}
          fix={<><Out to={`${PROJECT}/auth/providers`}>Google settings in Supabase</Out><Out to="https://console.cloud.google.com/auth/clients">Google's own settings</Out>{tell}</>}>
          One or two are normal. If most fail, the Google key was probably changed or removed. That can only be repaired in Google and Supabase.
        </Item>
        <Item level={h.levels.down} title="Database did not answer" value={h.down.now ? `About ${count(h.down.now)} times today` : h.down.week ? `Not today, about ${count(h.down.week)} times in 7 days` : 'Did not happen in 7 days'}
          fix={<><Out to={PROJECT}>Open Supabase</Out>{tell}</>}>
          Stamps wait safely on the student's phone and are sent later. A long outage is not counted here, because the counts are kept in the same database. This page would then not open either.
        </Item>
        <Item level={h.levels.month} title="Students in the last 30 days" value={`${count(data.students.month)} of ${count(LIMITS.month)}`} part={data.students.month / LIMITS.month}
          fix={<Out to={`${PROJECT}/settings/billing/subscription`}>Plans in Supabase</Out>}>
          Supabase's free limit for people who use the app in a month.
        </Item>
        <Item level={h.levels.bytes} title="Database space" value={`${mb < 10 ? mb.toFixed(1) : Math.round(mb)} of 500 MB`} part={data.bytes / LIMITS.bytes}
          fix={<><a className="btn small plain" href="#reports">Delete old reports</a><Out to={`${PROJECT}/settings/billing/subscription`}>Plans in Supabase</Out></>}>
          Supabase's free limit. An empty database already takes about 11 MB. Nearly all the rest is students' own timetables and stamps, so there is little to clear out, and more room means a bigger plan.
        </Item>
      </ul>
      <p className="note">Requests and "too busy" are counted by sampling, so they are close, not exact.</p>
    </>
  )
}
