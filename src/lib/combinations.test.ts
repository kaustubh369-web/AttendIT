import { expect, it } from 'vitest'
import type { DraftSlot, Mark, Slot, UserData } from '../types'
import { currentSlots, forecast, mergeTimetable, occurrences, percent, preview, slotProblems, streak, tally, weekQuota } from './attendance'
import { addDays, daysBetween, fmtDate, fromInput, toInput, weekday } from './time'
import { headline, pctText, verdict } from './verdict'

/** VITE_COMBINATIONS=1500 tries more. */
const MANY = Number(import.meta.env.VITE_COMBINATIONS ?? 200)

/** The same "random" numbers on every run, so a failure can be repeated. */
function dice(seed: number) {
  const next = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
  return { next, int: (a: number, b: number) => a + Math.floor(next() * (b - a + 1)), pick: <T>(l: T[]) => l[Math.floor(next() * l.length)] }
}
const subjects = ['DSA', 'Maths III', 'संस्कृत', 'C++ & OS', '<b>Lab</b>', 'x'.repeat(60)]

function student(seed: number): UserData {
  const d = dice(seed)
  const start = addDays('2026-01-01', d.int(0, 900))
  const slots: Slot[] = []
  for (let day = 0; day < 6; day++) {
    let t = d.int(0, 700)
    for (let k = d.int(0, 8); k > 0 && t < 1380; k--) {
      const end = Math.min(1439, t + d.int(1, 180))
      slots.push({ id: `s${day}${k}abcdef`.slice(0, 8), day, start: t, end, subject: d.pick(subjects) })
      t = end + d.int(0, 60)
    }
  }
  const target = d.int(1, 100)
  const data: UserData = { version: 1, semester: { start, end: addDays(start, d.int(1, 366)) }, rules: { target, marks: d.int(0, 100), debar: d.int(0, target - 1) }, slots, marks: {} }
  const lazy = d.next()
  for (const o of occurrences(data)) if (d.next() < lazy) data.marks[o.key] = d.pick<Mark>(['P', 'P', 'P', 'A', 'S'])
  return data
}

it('keeps the maths right for many different students', () => {
  for (let seed = 1; seed <= MANY; seed++) {
    const data = student(seed)
    const all = occurrences(data)
    const t = tally(all)
    const f = forecast(t, data.rules)
    const at = `student ${seed}`
    expect(t.present + t.absent + t.suspended + t.unmarked, at).toBe(all.length)
    expect(new Set(all.map((o) => o.key)).size, at).toBe(all.length)
    expect(all.every((o) => weekday(o.date) < 6 && o.date >= data.semester.start && o.date <= data.semester.end), at).toBe(true)

    // Doing exactly what the app says must reach the target, and one class less must not.
    const reached = (present: number) => f.total > 0 && (100 * present) / f.total >= data.rules.target - 1e-7
    if (f.total > 0 && f.targetReachable) {
      expect(reached(t.present + f.mustAttend), at).toBe(true)
      if (f.mustAttend > 0) expect(reached(t.present + f.mustAttend - 1), at).toBe(false)
      expect(f.mustAttend + f.canMiss, at).toBe(t.unmarked)
    } else if (f.total > 0) expect(reached(t.present + t.unmarked), at).toBe(false)
    // Missing as many as allowed must not debar; one more must.
    if (f.total > 0 && f.debarMissesLeft >= 0) {
      const after = (misses: number) => (100 * (f.total - t.absent - misses)) / f.total
      expect(after(f.debarMissesLeft), at).toBeGreaterThanOrEqual(data.rules.debar - 1e-7)
      expect(after(f.debarMissesLeft + 1), at).toBeLessThan(data.rules.debar === 0 ? 0 : data.rules.debar)
    }
    for (const p of [f.pct, f.best, f.worst]) if (p !== null) expect(p >= 0 && p <= 100, at).toBe(true)
    for (const m of ['P', 'A', 'S'] as const) {
      const p = preview(t, 'P', m)
      expect(t.present === 0 || p === null || (p >= 0 && p <= 100), at).toBe(true)
    }
    const quota = weekQuota(f, Math.min(5, t.unmarked))
    expect(quota >= 0 && quota <= 5, at).toBe(true)
    expect(streak(all) <= t.present, at).toBe(true)
    for (const text of [verdict(f, data.rules), headline(f), pctText(f.pct)]) expect(text, at).not.toMatch(/NaN|undefined|Infinity|null|-\d/)
  }
}, 120_000)

it('never loses a stamp when a timetable is edited', () => {
  for (let seed = 1; seed <= MANY; seed++) {
    const d = dice(seed * 7)
    let data = student(seed)
    const count = () => tally(occurrences(data))
    const before = count()
    for (let round = 0; round < 3; round++) {
      let drafts: DraftSlot[] = currentSlots(data).map((s) => ({ ...s }))
      drafts = drafts.filter(() => d.next() > 0.2)
      for (const s of drafts) {
        if (d.next() < 0.3) s.subject = d.pick(subjects)
        if (d.next() < 0.2) { s.start = d.int(0, 1300); s.end = s.start + d.int(1, 130) }
        if (d.next() < 0.1) s.day = d.int(0, 5)
      }
      if (d.next() < 0.5) drafts.push({ day: d.int(0, 5), start: 1380, end: 1439, subject: 'New' })
      data = { ...data, slots: mergeTimetable(data, drafts) }
    }
    const after = count()
    expect([after.present, after.absent, after.suspended], `student ${seed}`).toEqual([before.present, before.absent, before.suspended])
    expect(percent(after.present, after.absent)).toBe(percent(before.present, before.absent))
    expect(new Set(data.slots.map((s) => s.id)).size, `student ${seed}`).toBe(data.slots.length)
  }
}, 120_000)

it('handles every date and minute', () => {
  for (let k = '2026-01-01', n = 0; n < 1500; n++, k = addDays(k, 1)) {
    expect(addDays(addDays(k, 1), -1)).toBe(k)
    expect(daysBetween('2026-01-01', k)).toBe(n)
    expect(fmtDate(k)).toMatch(/\d/)
  }
  for (let m = 0; m < 1440; m++) expect(fromInput(toInput(m))).toBe(m)
  expect(slotProblems([{ day: 0, start: 600, end: 600, subject: 'a' }]).size).toBe(1)
})
