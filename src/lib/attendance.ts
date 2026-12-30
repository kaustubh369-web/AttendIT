import type { Mark, Rules, Slot, UserData, DraftSlot } from '../types'
import { addDays, weekday } from './time'

export interface Occurrence { date: string; slot: Slot; key: string; mark?: Mark }

export const markKey = (date: string, slotId: string) => `${date.replaceAll('-', '')}_${slotId}`
const markDate = (key: string) => `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}`

const activeOn = (s: Slot, date: string) => (!s.from || date >= s.from) && (!s.until || date <= s.until)

/** Every class between two dates (inclusive), clipped to the semester, in time order. */
export function occurrences(data: UserData, from = data.semester.start, to = data.semester.end): Occurrence[] {
  const start = from > data.semester.start ? from : data.semester.start
  const end = to < data.semester.end ? to : data.semester.end
  const slots = [...data.slots].sort((a, b) => a.start - b.start)
  // By weekday once, not per class: this runs on every tap, for a whole semester, on slow phones too.
  const byDay = Array.from({ length: 7 }, (_, day) => slots.filter((s) => s.day === day))
  const out: Occurrence[] = []
  let day = start <= end ? weekday(start) : 0
  for (let date = start; date <= end; date = addDays(date, 1), day = (day + 1) % 7)
    for (const slot of byDay[day])
      if (activeOn(slot, date)) {
        const key = markKey(date, slot.id)
        out.push({ date, slot, key, mark: data.marks[key] })
      }
  return out
}

export interface Tally { present: number; absent: number; suspended: number; unmarked: number }

export function tally(list: Occurrence[]): Tally {
  const t: Tally = { present: 0, absent: 0, suspended: 0, unmarked: 0 }
  for (const o of list) {
    if (o.mark === 'P') t.present++
    else if (o.mark === 'A') t.absent++
    else if (o.mark === 'S') t.suspended++
    else t.unmarked++
  }
  return t
}

/** Attendance percentage. Suspended classes never happened, so they count on neither side. */
export const percent = (present: number, absent: number) =>
  present + absent === 0 ? null : (present / (present + absent)) * 100

/** Fewest classes out of `total` that reach `pct`. The epsilon stops 60% of 5 becoming 4. */
export const classesFor = (pct: number, total: number) => Math.max(0, Math.ceil((pct * total) / 100 - 1e-9))

export type Level = 'start' | 'safe' | 'behind' | 'danger' | 'lost' | 'debarred'

export interface Forecast extends Tally {
  pct: number | null
  /** Highest and lowest percentage still possible at the end of the semester. */
  best: number | null
  worst: number | null
  /** Classes that will count by the end if none of the rest are suspended. */
  total: number
  /** Of the classes left, how many must be attended to reach the target. */
  mustAttend: number
  /** Of the classes left, how many can be missed while still reaching the target. */
  canMiss: number
  targetReachable: boolean
  /** Total misses allowed before debarment, and how many of those remain. */
  debarAllowance: number
  debarMissesLeft: number
  /** Classes to attend in a row, from now, to get the running percentage up to the target. */
  streakToTarget: number
  level: Level
}

export function forecast(t: Tally, rules: Rules): Forecast {
  const { present, absent, unmarked } = t
  const total = present + absent + unmarked
  const pct = percent(present, absent)
  const needed = Math.max(0, classesFor(rules.target, total) - present)
  const targetReachable = needed <= unmarked
  const debarAllowance = total - classesFor(rules.debar, total)
  const debarMissesLeft = debarAllowance - absent

  const deficit = rules.target * (present + absent) - 100 * present
  const streakToTarget = deficit <= 0 ? 0 : rules.target >= 100 ? Infinity : Math.ceil(deficit / (100 - rules.target) - 1e-9)

  let level: Level
  if (total > 0 && debarMissesLeft < 0) level = 'debarred'
  else if (pct === null) level = 'start'
  else if (pct < rules.debar) level = 'danger'
  else if (!targetReachable) level = 'lost'
  else if (pct < rules.target) level = 'behind'
  else level = 'safe'

  return {
    ...t, pct, total, targetReachable, debarAllowance, debarMissesLeft, streakToTarget, level,
    best: percent(present + unmarked, absent),
    worst: percent(present, absent + unmarked),
    mustAttend: Math.min(needed, unmarked),
    canMiss: targetReachable ? unmarked - needed : 0,
  }
}

/** What the running percentage becomes if one more class is marked. Any existing mark is replaced. */
export function preview(t: Tally, current: Mark | undefined, next: Mark) {
  const p = t.present - (current === 'P' ? 1 : 0) + (next === 'P' ? 1 : 0)
  const a = t.absent - (current === 'A' ? 1 : 0) + (next === 'A' ? 1 : 0)
  return percent(p, a)
}

/** This week's fair share of the classes that still have to be attended. */
export const weekQuota = (f: Forecast, unmarkedThisWeek: number) =>
  f.unmarked === 0 || unmarkedThisWeek === 0 ? 0 : Math.min(unmarkedThisWeek, Math.ceil((f.mustAttend * unmarkedThisWeek) / f.unmarked - 1e-9))

/** Consecutive attended classes, newest first. Suspended and unmarked classes do not break it. */
export function streak(list: Occurrence[]) {
  let n = 0
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].mark === 'A') break
    if (list[i].mark === 'P') n++
  }
  return n
}

export const newId = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0')

/** Index of each draft that is invalid, with the reason. */
export function slotProblems(drafts: DraftSlot[]): Map<number, string> {
  const out = new Map<number, string>()
  drafts.forEach((a, i) => {
    if (!a.subject.trim()) out.set(i, 'Add the subject name')
    else if (!Number.isFinite(a.start) || !Number.isFinite(a.end)) out.set(i, 'Set the start and end time')
    else if (a.end <= a.start) out.set(i, 'The end time must be after the start time')
    else if (drafts.some((b, j) => j !== i && b.day === a.day && a.start < b.end && b.start < a.end))
      out.set(i, 'Overlaps another class on this day')
  })
  return out
}

/**
 * Save an edited timetable without rewriting history. A class that already has marks keeps
 * them: the old version stops after its last marked date and the new one starts the day after.
 */
export function mergeTimetable(data: UserData, drafts: DraftSlot[]): Slot[] {
  const last = new Map<string, string>()
  for (const key of Object.keys(data.marks)) {
    const id = key.slice(9)
    const date = markDate(key)
    if (date > (last.get(id) ?? '')) last.set(id, date)
  }
  const out: Slot[] = []
  const kept = new Set<string>()
  const make = (d: DraftSlot, id: string, from?: string): Slot => ({
    id, day: d.day, start: d.start, end: d.end, subject: d.subject.trim(),
    ...(d.room?.trim() ? { room: d.room.trim() } : {}), ...(from ? { from } : {}),
  })
  for (const d of drafts) {
    const old = data.slots.find((s) => s.id === d.id && !s.until)
    if (!old) { out.push(make(d, newId())); continue }
    const lastMarked = last.get(old.id)
    const moved = old.day !== d.day || old.start !== d.start || old.end !== d.end || old.subject !== d.subject.trim()
    if (moved && lastMarked) {
      out.push({ ...old, until: lastMarked }, make(d, newId(), addDays(lastMarked, 1)))
    } else out.push(make(d, old.id, old.from))
    kept.add(old.id)
  }
  for (const s of data.slots) {
    if (kept.has(s.id)) continue
    if (s.until) out.push(s)
    else if (last.has(s.id)) out.push({ ...s, until: last.get(s.id) })
  }
  return out
}

export const currentSlots = (data: UserData) => data.slots.filter((s) => !s.until)
export const subjectsOf = (slots: Slot[]) => [...new Set(slots.map((s) => s.subject))].sort((a, b) => a.localeCompare(b))
