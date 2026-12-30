import { describe, expect, it } from 'vitest'
import type { Mark, Slot, UserData } from '../types'
import { classesFor, forecast, markKey, mergeTimetable, occurrences, percent, preview, slotProblems, streak, tally, weekQuota } from '../lib/attendance'
import { addDays, fmtTime, toKey, weekStart, weekday } from '../lib/time'

const rules = { target: 75, marks: 5, debar: 40 }
const t = (present: number, absent: number, unmarked = 0, suspended = 0) => ({ present, absent, unmarked, suspended })
const slot = (id: string, day: number, start = 540, subject = 'DSA'): Slot => ({ id, day, start, end: start + 60, subject })
const data = (slots: Slot[], marks: Record<string, Mark> = {}): UserData => ({
  version: 1, semester: { start: '2026-07-20', end: '2026-08-15' }, rules, slots, marks,
})

describe('percentages', () => {
  it('ignores suspended classes', () => {
    expect(percent(3, 1)).toBe(75)
    expect(forecast(t(3, 1, 0, 10), rules).pct).toBe(75)
    expect(percent(0, 0)).toBeNull()
  })
  it('survives floating point at exact thresholds', () => {
    for (let total = 1; total <= 600; total++)
      for (const pct of [40, 55, 60, 70, 75, 80, 85, 90]) {
        const n = classesFor(pct, total)
        expect(n * 100 >= pct * total && (n === 0 || (n - 1) * 100 < pct * total)).toBe(true)
      }
  })
  it('previews replacing an existing mark', () => {
    expect(preview(t(3, 1), undefined, 'P')).toBe(80)
    expect(preview(t(3, 1), 'A', 'P')).toBe(100)
    expect(preview(t(3, 1), 'A', 'S')).toBe(100)
  })
})

describe('forecast agrees with brute force', () => {
  it('for every small semester', () => {
    for (let p = 0; p <= 12; p++) for (let a = 0; a <= 12; a++) for (let u = 0; u <= 12; u++) {
      if (p + a + u === 0) continue
      const f = forecast(t(p, a, u), rules)
      const T = p + a + u
      const wins = [...Array(u + 1).keys()].filter((x) => (p + x) * 100 >= 75 * T)
      expect(f.targetReachable).toBe(wins.length > 0)
      if (wins.length) { expect(f.mustAttend).toBe(wins[0]); expect(f.canMiss).toBe(u - wins[0]) }
      expect(f.level === 'debarred').toBe((p + u) * 100 < 40 * T)
      if (p + a > 0) {
        let x = 0
        while ((p + x) * 100 < 75 * (p + a + x)) x++
        expect(f.streakToTarget).toBe(x)
      }
    }
  })
  it('names each level', () => {
    expect(forecast(t(0, 0, 10), rules).level).toBe('start')
    expect(forecast(t(8, 1, 10), rules).level).toBe('safe')
    expect(forecast(t(6, 4, 30), rules).level).toBe('behind')
    expect(forecast(t(1, 4, 30), rules).level).toBe('danger')
    expect(forecast(t(10, 10, 2), rules).level).toBe('lost')
    expect(forecast(t(2, 18, 2), rules).level).toBe('debarred')
  })
  it('shares the needed classes across the week', () => {
    const f = forecast(t(0, 0, 100), rules)
    expect(weekQuota(f, 10)).toBe(8)
    expect(weekQuota(f, 0)).toBe(0)
  })
})

describe('schedule', () => {
  it('runs from the first class day to the last, inclusive', () => {
    const d = data([slot('a', 0), slot('b', 5)])
    const o = occurrences(d)
    expect(o.map((x) => x.date)).toEqual(['2026-07-20', '2026-07-25', '2026-07-27', '2026-08-01', '2026-08-03', '2026-08-08', '2026-08-10', '2026-08-15'])
  })
  it('counts and finds the streak', () => {
    const s = slot('a', 0)
    const o = occurrences(data([s], { [markKey('2026-07-20', 'a')]: 'A', [markKey('2026-07-27', 'a')]: 'P', [markKey('2026-08-03', 'a')]: 'S' }))
    expect(tally(o)).toEqual(t(1, 1, 1, 1))
    expect(streak(o)).toBe(1)
  })
})

describe('timetable edits', () => {
  it('keeps past marks when a marked class moves', () => {
    const d = data([slot('a', 0)], { [markKey('2026-07-20', 'a')]: 'P', [markKey('2026-07-27', 'a')]: 'A' })
    const slots = mergeTimetable(d, [{ ...slot('a', 2) }])
    const o = occurrences({ ...d, slots })
    expect(tally(o)).toMatchObject({ present: 1, absent: 1 })
    expect(o.filter((x) => !x.mark).map((x) => x.date)).toEqual(['2026-07-29', '2026-08-05', '2026-08-12'])
  })
  it('keeps past marks when a marked class is removed, and drops an unmarked one', () => {
    const d = data([slot('a', 0), slot('b', 1)], { [markKey('2026-07-20', 'a')]: 'P' })
    const slots = mergeTimetable(d, [])
    expect(slots).toEqual([{ ...slot('a', 0), until: '2026-07-20' }])
    // A second save must not lose the archived class.
    expect(mergeTimetable({ ...d, slots }, [])).toEqual(slots)
  })
  it('flags bad rows', () => {
    const p = slotProblems([slot('a', 0), slot('b', 0, 570), { ...slot('c', 1), end: 500 }, { ...slot('d', 2), subject: ' ' }, slot('e', 3), slot('f', 3, 600)])
    expect([...p.keys()]).toEqual([0, 1, 2, 3])
  })
})

describe('time', () => {
  it('uses 12-hour times', () => {
    expect([0, 540, 720, 810, 1439].map(fmtTime)).toEqual(['12:00 AM', '9:00 AM', '12:00 PM', '1:30 PM', '11:59 PM'])
  })
  it('handles dates locally', () => {
    expect(weekday('2026-12-30')).toBe(2)
    expect(weekStart('2027-01-03')).toBe('2026-12-28')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(toKey(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05')
  })
})
