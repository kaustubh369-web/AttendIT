import { beforeEach, expect, test, vi } from 'vitest'
import { rotate, soundsIn } from './sound'

class FakeAudio {
  preload = ''
  fail = () => {}
  constructor(public src: string) { made.push(this) }
  addEventListener(_: string, f: () => void) { this.fail = f }
}
let made: FakeAudio[] = []
const five = ['1', '2', '3', '4', '5']

beforeEach(() => {
  made = []
  const saved = new Map<string, string>()
  vi.stubGlobal('Audio', FakeAudio)
  vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) })
})
const src = (c: unknown) => (c as FakeAudio | undefined)?.src

test('finds the numbered sounds of one action only', () => {
  const all = Object.fromEntries(['present-10', 'present-2', 'present', 'presently', 'absent', 'iphone/present'].map((n) => [`../sounds/${n}.mp3`, n]))
  expect(soundsIn(all, 'present')).toEqual(['present-10', 'present-2', 'present'])
  expect(soundsIn(all, 'iphone/present')).toEqual(['iphone/present'])
})

test('plays all five, never the same twice in a row', () => {
  const turn = rotate(five, 'k')
  const heard = Array.from({ length: 1000 }, () => src(turn()))
  expect(new Set(heard).size).toBe(5)
  expect(heard.some((h, i) => i > 0 && h === heard[i - 1])).toBe(false)
})

test('does not repeat the last sound after the app is reopened', () => {
  for (let i = 0; i < 200; i++) {
    const before = src(rotate(five, 'k')())
    expect(src(rotate(five, 'k')())).not.toBe(before)
  }
})

test('a single sound still plays every time', () => {
  const turn = rotate(['1'], 'k')
  expect([turn(), turn(), turn()].map(src)).toEqual(['1', '1', '1'])
})

test('skips sounds that fail to load, and gives none when all fail', () => {
  const turn = rotate(five, 'k')
  const broken = made[0]
  broken.fail()
  for (let i = 0; i < 200; i++) expect(src(turn())).not.toBe(broken.src)
  while (made.at(-1)!.src && made.length < 400) { const n = made.length; made.at(-1)!.fail(); if (made.length === n) break }
  expect(turn()).toBeUndefined()
})

test('works when nothing can be saved', () => {
  vi.stubGlobal('localStorage', { getItem() { throw new Error() }, setItem() { throw new Error() } })
  expect(src(rotate(['1', '2'], 'k')())).toBeTruthy()
})
