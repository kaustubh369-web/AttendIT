import type { HealthKind, Overview } from './server'

/** The free plans' limits, as their price pages gave them in December 2026. */
export const LIMITS = { calls: 100_000, bytes: 500 * 1024 * 1024, month: 50_000 }

export type Level = 'good' | 'watch' | 'act'
export const levelOf = (part: number): Level => (part >= 0.9 ? 'act' : part >= 0.7 ? 'watch' : 'good')
const worst = (a: Level, b: Level): Level => ([a, b].includes('act') ? 'act' : [a, b].includes('watch') ? 'watch' : 'good')

export function healthOf(o: Overview) {
  const sum = (kind: HealthKind, day?: string) => o.health.filter((h) => h.kind === kind && (!day || h.day === day)).reduce((n, h) => n + h.n, 0)
  const now = (kind: HealthKind) => sum(kind, o.utc_day)
  const ok = now('signin_ok'), failed = now('signin_failed')
  const calls = { now: now('calls'), most: Math.max(0, ...o.health.filter((h) => h.kind === 'calls').map((h) => h.n)) }
  const levels = {
    calls: levelOf(calls.now / LIMITS.calls),
    busy: (now('busy') ? 'act' : sum('busy') ? 'watch' : 'good') as Level,
    // One student pressing Cancel or waiting too long is normal. Several in ten is not.
    signin: (failed >= 3 && failed / (ok + failed) >= 0.3 ? 'act' : failed >= 3 ? 'watch' : 'good') as Level,
    down: (now('down') ? 'act' : sum('down') ? 'watch' : 'good') as Level,
    month: levelOf(o.students.month / LIMITS.month),
    bytes: levelOf(o.bytes / LIMITS.bytes),
  }
  return { calls, busy: { now: now('busy'), week: sum('busy') }, signin: { ok, failed }, down: { now: now('down'), week: sum('down') }, levels, worst: Object.values(levels).reduce(worst) }
}
