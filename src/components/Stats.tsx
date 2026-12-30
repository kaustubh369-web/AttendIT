import { useState } from 'react'
import type { UserData } from '../types'
import { forecast, subjectsOf, tally, weekQuota, type Occurrence } from '../lib/attendance'
import { addDays, fmtDate, weekStart } from '../lib/time'
import { classes, pctText, verdict } from '../lib/verdict'
import { Pie } from './Pie'

const levelText = { start: 'Not started', safe: 'Safe', behind: 'Catch up', lost: 'Marks gone', danger: 'Debar risk', debarred: 'Debarred' }

export function Stats({ data, all, today }: { data: UserData; all: Occurrence[]; today: string }) {
  const { semester, rules } = data
  const [subject, setSubject] = useState('')
  const base = today < semester.start ? semester.start : today > semester.end ? semester.end : today
  const [monday, setMonday] = useState(weekStart(base))
  const list = subject ? all.filter((o) => o.slot.subject === subject) : all
  const subjects = subjectsOf(all.map((o) => o.slot))
  const f = forecast(tally(list), rules)
  const w = tally(list.filter((o) => o.date >= monday && o.date <= addDays(monday, 6)))
  const quota = weekQuota(f, w.unmarked)
  const thisWeek = monday === weekStart(base)
  const held = w.present + w.absent
  const marks = rules.marks === 1 ? '1 mark' : `${rules.marks} marks`
  const overLimit = Math.max(0, -f.debarMissesLeft)

  return (
    <div className="page stats">
      <div className="filters">
        <label>Subject
          <select value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="">All subjects</option>{subjects.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <div className="week-pick">
          <button className="btn small plain" disabled={monday <= semester.start} onClick={() => setMonday(addDays(monday, -7))}>Earlier</button>
          <span>{thisWeek ? 'This week' : `${fmtDate(monday)} to ${fmtDate(addDays(monday, 5))}`}</span>
          <button className="btn small plain" disabled={addDays(monday, 7) > semester.end} onClick={() => setMonday(addDays(monday, 7))}>Later</button>
        </div>
      </div>

      <div className="charts">
        <Pie title={thisWeek ? 'This week' : `Week of ${fmtDate(monday)}`} centre={held ? pctText((w.present / held) * 100) : '–'} centreNote="attended"
          slices={[
            { label: 'Present', value: w.present, color: 'var(--present)' }, { label: 'Suspended', value: w.suspended, color: 'var(--suspended)' },
            { label: 'Absent', value: w.absent, color: 'var(--absent)' }, { label: 'Not stamped yet', value: w.unmarked, color: 'var(--rest)' },
          ]}>
          <p>{w.unmarked === 0 ? (held + w.suspended ? 'Every class this week is stamped.' : 'No classes this week.')
            : !f.targetReachable ? `${rules.target}% can no longer be reached, but every class attended keeps you clear of the ${rules.debar}% limit.`
              : quota === 0 ? `You could miss all ${w.unmarked} and still be on course for ${rules.target}%.`
                : `Attend ${quota} of the ${classes(w.unmarked)} left this week to stay on course for ${rules.target}%.`}</p>
        </Pie>

        <Pie title={`Road to ${rules.target}% and ${marks}`} centre={pctText(f.pct)} centreNote="so far"
          slices={[
            { label: 'Attended', value: f.present, color: 'var(--present)' },
            { label: 'Must attend', value: f.mustAttend, color: 'var(--must)' },
            { label: f.targetReachable ? 'Can miss' : 'Other classes left', value: f.unmarked - f.mustAttend, color: 'var(--spare)' },
            { label: 'Missed', value: f.absent, color: 'var(--absent)' },
          ].map((s) => (!f.targetReachable && s.label === 'Must attend' ? { ...s, label: 'Classes left' } : s)).filter((s) => s.label !== 'Other classes left')}>
          <p>{subject ? verdict(f, rules) : f.streakToTarget > 0 && f.targetReachable
            ? `Attend the next ${classes(f.streakToTarget)} in a row to climb back to ${rules.target}%.`
            : `You will finish between ${pctText(f.worst)} and ${pctText(f.best)}.`}</p>
        </Pie>

        <Pie title={`Debar risk, below ${rules.debar}%`} centre={String(Math.max(0, f.debarMissesLeft))} centreNote="misses left"
          slices={[
            { label: 'Misses used', value: f.absent, color: 'var(--absent)' },
            { label: 'Misses left before debar', value: Math.max(0, f.debarMissesLeft), color: 'var(--rest)' },
          ]}>
          <p>{f.total === 0 ? 'There are no classes to count yet.' : overLimit ? `You are ${classes(overLimit)} past the limit.` : `Missing ${f.debarAllowance + 1} of your ${classes(f.total)} would debar you.`}</p>
        </Pie>
      </div>

      <section className="subjects">
        <h2>Subject by subject</h2>
        <div className="scroll"><table>
          <thead><tr><th>Subject</th><th>Attended</th><th>Now</th><th>Can miss</th><th>Must attend</th><th>Status</th></tr></thead>
          <tbody>{subjects.map((s) => {
            const x = forecast(tally(all.filter((o) => o.slot.subject === s)), rules)
            return (
              <tr key={s}>
                <th scope="row">{s}</th>
                <td>{x.present} of {x.present + x.absent}</td>
                <td><span className="meter"><i style={{ width: `${x.pct ?? 0}%` }} className={x.level} /><b style={{ left: `${rules.target}%` }} /></span>{pctText(x.pct)}</td>
                <td>{x.canMiss}</td><td>{x.targetReachable ? x.mustAttend : '–'}</td>
                <td><span className={`tag ${x.level}`}>{levelText[x.level]}</span></td>
              </tr>
            )
          })}</tbody>
        </table></div>
        <p className="note">The line on each bar marks {rules.target}%. Suspended classes are left out of every percentage. Forecasts assume no more classes are suspended.</p>
      </section>
    </div>
  )
}
