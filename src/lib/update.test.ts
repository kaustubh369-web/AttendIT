import { expect, test } from 'vitest'
import { maySwitch } from './update'

const page = { signingIn: false, touched: true, hidden: false, form: false }

test('a page nobody has used yet switches at once', () => {
  expect(maySwitch({ ...page, touched: false })).toBe(true)
})
test('a page in use waits until the student looks away', () => {
  expect(maySwitch(page)).toBe(false)
  expect(maySwitch({ ...page, hidden: true })).toBe(true)
})
test('a form or a sign-in is never interrupted', () => {
  expect(maySwitch({ ...page, hidden: true, form: true })).toBe(false)
  expect(maySwitch({ ...page, touched: false, form: true })).toBe(false)
  expect(maySwitch({ ...page, touched: false, hidden: true, signingIn: true })).toBe(false)
})
