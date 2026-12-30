import { describe, expect, it } from 'vitest'
import { cleanRows } from '../lib/timetable/ai'
import { fileProblem } from '../lib/timetable'
import { parseTimetable, type Word } from '../lib/timetable/parse'

/** Words centred in the cells of a table, as OCR would report them. */
const word = (text: string, x: number, y: number): Word => ({ text, x0: x - text.length * 4, x1: x + text.length * 4, y0: y - 8, y1: y + 8 })
const brief = (words: Word[]) => parseTimetable(words).map((s) => [s.day, s.start / 60, s.end / 60, s.subject, s.room ?? ''])

describe('reading a timetable', () => {
  const heads = ['9:00-10:00', '10:00-11:00', '11:00-12:00', '12:00-1:00', '1:00-2:00']
  const header = heads.map((h, i) => word(h, 200 + i * 120, 40))
  it('handles days down the side, rooms, lunch and a two-hour lab', () => {
    expect(brief([...header, word('Mon', 60, 100), word('Tue', 60, 160), word('Wed', 60, 220),
      word('DSA', 200, 92), word('C-201', 200, 110), word('LUNCH', 560, 100), word('0s', 680, 100),
      word('Physics', 352, 160), word('Lab', 402, 160), word('Maths', 200, 220),
    ])).toEqual([[0, 9, 10, 'DSA', 'C-201'], [0, 13, 14, 'OS', ''], [1, 10, 12, 'Physics Lab', ''], [2, 9, 10, 'Maths', '']])
  })
  it('handles days along the top', () => {
    expect(brief([word('Monday', 200, 40), word('Tuesday', 320, 40), word('Wednesday', 440, 40),
      word('09:00-10:00', 60, 100), word('10:00-11:00', 60, 160), word('02:00-03:00', 60, 220),
      word('DSA', 200, 100), word('DBMS', 440, 160), word('English', 320, 220),
    ])).toEqual([[0, 9, 10, 'DSA', ''], [1, 14, 15, 'English', ''], [2, 10, 11, 'DBMS', '']])
  })
  it('handles headings that only give the start time', () => {
    const starts = ['9:00', '10:00', '11:00'].map((h, i) => word(h, 200 + i * 120, 40))
    expect(brief([...starts, word('MON', 60, 100), word('TUE', 60, 160), word('DSA', 320, 100), word('OOP', 440, 160)]))
      .toEqual([[0, 10, 11, 'DSA', ''], [1, 11, 12, 'OOP', '']])
  })
  it('returns nothing for a picture that is not a timetable', () => {
    expect(parseTimetable([word('Hello', 50, 50), word('Mon', 90, 90)])).toEqual([])
    expect(parseTimetable([])).toEqual([])
  })
  it('drops malformed rows from the AI reader', () => {
    expect(cleanRows([{ day: 'Mon', start: '09:00', end: '10:00', subject: ' DSA ', room: '' }, { day: 'Sun', start: '09:00', end: '10:00', subject: 'x' }, { day: 'Tue', start: '11:00', end: '10:00', subject: 'x' }, null]))
      .toEqual([{ day: 0, start: 540, end: 600, subject: 'DSA' }])
    expect(cleanRows({})).toEqual([])
  })
})

describe('picture checks', () => {
  const file = (bytes: number[], size = 0) => new File([new Uint8Array(bytes), new Uint8Array(size)], 'a.png')
  it('goes by content and size', async () => {
    expect(await fileProblem(file([0x89, 0x50, 0x4e, 0x47]))).toBeNull()
    expect(await fileProblem(file([0xff, 0xd8, 0xff, 0xe0]))).toBeNull()
    expect(await fileProblem(file([0x25, 0x50, 0x44, 0x46]))).toMatch(/PNG or JPG/)
    expect(await fileProblem(file([0xff, 0xd8, 0xff], 10 * 1024 * 1024))).toMatch(/under 10 MB/)
  })
})
