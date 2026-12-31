import { expect, it } from 'vitest'
import { healthOf } from './health'
import type { Overview } from './server'

const day = '2027-01-10'
const o = (health: Overview['health'], more: Partial<Overview> = {}): Overview => ({
  today: day, utc_day: day, students: { total: 9, ready: 9, today: 9, week: 9, month: 9 }, joined: [], bytes: 0, open: 0, reports: [], site: {}, health, ...more,
})

it('is calm when nothing happened', () => expect(healthOf(o([])).worst).toBe('good'))

it('warns before a free limit is reached, by today’s number only', () => {
  expect(healthOf(o([{ day: '2027-01-09', kind: 'calls', n: 99_000 }])).levels.calls).toBe('good')
  expect(healthOf(o([{ day, kind: 'calls', n: 70_000 }])).levels.calls).toBe('watch')
  expect(healthOf(o([{ day, kind: 'calls', n: 95_000 }])).worst).toBe('act')
  expect(healthOf(o([], { bytes: 480 * 1024 * 1024 })).levels.bytes).toBe('act')
})

it('tells a cancelled sign-in from a broken one', () => {
  expect(healthOf(o([{ day, kind: 'signin_failed', n: 1 }])).levels.signin).toBe('good')
  expect(healthOf(o([{ day, kind: 'signin_failed', n: 5 }, { day, kind: 'signin_ok', n: 95 }])).levels.signin).toBe('watch')
  expect(healthOf(o([{ day, kind: 'signin_failed', n: 5 }, { day, kind: 'signin_ok', n: 2 }])).levels.signin).toBe('act')
})

it('remembers trouble from earlier this week', () => {
  expect(healthOf(o([{ day: '2027-01-08', kind: 'busy', n: 5 }])).levels.busy).toBe('watch')
  expect(healthOf(o([{ day, kind: 'down', n: 5 }])).levels.down).toBe('act')
})
