import { expect, it } from 'vitest'
import { original, tidySite } from './site'

it('falls back to the original texts for anything missing or odd', () => {
  for (const x of [null, undefined, 'x', [], {}, { tagline: ' ', example: { name: 'A', target: 'x' }, notice: { text: 'no id' }, saving: 'yes' }]) expect(tidySite(x)).toEqual(original)
})

it('keeps what the admin page saved', () => {
  const body = { tagline: 'Hi', example: { name: 'NIT', target: 80, marks: 10, debar: 60 }, notice: { id: '1', text: 'Exam week', until: '2027-01-16', first: true }, saving: true }
  expect(tidySite(body)).toEqual(body)
  expect(tidySite({ notice: { id: '1', text: 'a'.repeat(999) } }).notice?.text).toHaveLength(300)
})
