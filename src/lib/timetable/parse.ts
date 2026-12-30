import type { DraftSlot } from '../../types'

export interface Word { text: string; x0: number; y0: number; x1: number; y1: number }
interface Box extends Word { lines?: string[] }

const DAY = /^\W*(mon|tue|wed|thu|fri|sat)(day|s|sday|r|rs|rsday|nesday|urday)?\W*$/i
const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const TIME = /(\d{1,2})(?:[:.](\d{2}))?\s*([ap])?\.?\s*(?:m\b)?/gi
const BREAK = /^\W*(lunch|break|recess|tea|interval|l\W*u\W*n\W*c\W*h|free|nil|na|n\/a)(\s*(break|time|hour|recess))*\W*$/i
const ROOM = /\(?\b((?:room|rm|lab|lh|hall)[\s.:-]*[a-z]?-?\d{1,4}[a-z]?|[a-z]{1,2}-?\d{3}[a-z]?)\b\)?/i

const cx = (b: Word) => (b.x0 + b.x1) / 2
const cy = (b: Word) => (b.y0 + b.y1) / 2
const spread = (v: number[]) => Math.max(...v) - Math.min(...v)
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]

/** College hours without AM/PM: 7 to 11 is morning, 12 to 6 is afternoon. */
const toMinutes = (h: number, m: number, half?: string) => {
  if (half) h = (h % 12) + (half.toLowerCase() === 'p' ? 12 : 0)
  else if (h < 7) h += 12
  return h * 60 + m
}

interface Stamp { min: number; box: Word }

function readTimes(w: Word): Stamp[] {
  const text = w.text.replace(/(?<=\d|[:.])[oO]|[oO](?=\d|[:.])/g, '0').replace(/(?<=\d|[:.])[lI|]|[lI|](?=\d|[:.])/g, '1')
  if (!/^[\d:.\-–—~apmto\s()]+$/i.test(text)) return []
  const out: Stamp[] = []
  for (const m of text.matchAll(TIME)) {
    const h = Number(m[1]); const min = Number(m[2] ?? 0)
    if (h >= 1 && h <= 23 && min < 60) out.push({ min: toMinutes(h, min, m[3]), box: w })
  }
  return out
}

/** Join words into the blocks of text that sit inside one cell. */
function blocks(words: Word[]): Box[] {
  const h = median(words.map((w) => w.y1 - w.y0))
  const lines: Box[] = []
  for (const w of [...words].sort((a, b) => a.x0 - b.x0)) {
    const l = lines.find((l) => Math.abs(cy(l) - cy(w)) < h * 0.6 && w.x0 - l.x1 < h * 0.9 && w.x0 - l.x1 > -h * 0.5)
    if (l) Object.assign(l, { text: `${l.text} ${w.text}`, x1: Math.max(l.x1, w.x1), y0: Math.min(l.y0, w.y0), y1: Math.max(l.y1, w.y1) })
    else lines.push({ ...w })
  }
  return lines.sort((a, b) => a.y0 - b.y0)
}

/**
 * Rebuild a timetable from words and their positions on the picture. Finds the day names and
 * the time headings, works out which way round the table is, then files the rest by position.
 */
export function parseTimetable(words: Word[]): DraftSlot[] {
  const all = words.filter((w) => w.text.trim())
  const dayWords = new Map<number, Word>()
  for (const w of all) {
    const m = DAY.exec(w.text)
    const d = m ? DAY_ORDER.indexOf(m[1].toLowerCase()) : -1
    if (d >= 0 && !dayWords.has(d)) dayWords.set(d, w)
  }
  if (dayWords.size < 2) return []

  const days = [...dayWords].map(([day, box]) => ({ day, box }))
  const daysDown = spread(days.map((d) => cy(d.box))) > spread(days.map((d) => cx(d.box)))
  // "along" is the time axis, "across" is the day axis.
  const along = daysDown ? cx : cy
  const across = daysDown ? cy : cx
  days.sort((a, b) => across(a.box) - across(b.box))
  const pitch = median(days.slice(1).map((d, i) => across(d.box) - across(days[i].box)))

  // Time headings sit before the first day on the day axis.
  const edge = across(days[0].box) - pitch * 0.45
  const heading = all.filter((w) => across(w) < edge || (!daysDown && cx(w) < days[0].box.x0 - pitch * 0.3))
  const headBoxes = heading.filter((w) => readTimes(w).length)
  const cols = timeColumns(headBoxes, heading, along, daysDown)
  if (!cols.length) return []

  const used = new Set<Word>([...heading, ...days.map((d) => d.box)])
  const firstLine = Math.min(...cols.map((c) => c.at)) - (cols.length > 1 ? cols[1].at - cols[0].at : 1e9) * 0.6
  const body = all.filter((w) => !used.has(w) && along(w) > firstLine && /[a-z0-9]/i.test(w.text))
  if (!body.length) return []

  const cells = new Map<string, { day: number; from: number; to: number; lines: string[] }>()
  for (const b of blocks(body)) {
    const day = days.reduce((a, d) => (Math.abs(across(d.box) - across(b)) < Math.abs(across(a.box) - across(b)) ? d : a))
    if (Math.abs(across(day.box) - across(b)) > pitch * 0.6) continue
    const [from, to] = span(cols.map((c) => c.at), along(b))
    if (from < 0) continue
    const key = `${day.day}:${from}`
    const cell = cells.get(key) ?? { day: day.day, from, to, lines: [] }
    cell.to = Math.max(cell.to, to)
    cell.lines.push(b.text)
    cells.set(key, cell)
  }

  const out: DraftSlot[] = []
  for (const c of cells.values()) {
    let text = c.lines.join(' ').replace(/[|\[\]{}_~]+/g, ' ').replace(/\s+/g, ' ').trim()
    const room = ROOM.exec(text)
    if (room && text.replace(room[0], '').replace(/\W/g, '').length >= 2) text = text.replace(room[0], ' ')
    text = text.replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').replace(/^[\s,;:\-]+|[\s,;:\-]+$/g, '')
    // "OS" is often read as "0s".
    text = text.replace(/\b0([a-z])\b/gi, (_, c: string) => `O${c.toUpperCase()}`)
    if (text.replace(/\W/g, '').length < 2 || BREAK.test(text)) continue
    out.push({ day: c.day, start: cols[c.from].start, end: cols[c.to].end, subject: text, ...(room ? { room: room[1] } : {}) })
  }
  return dropOverlaps(out.sort((a, b) => a.day - b.day || a.start - b.start))
}

/** A block centred on the line between two columns belongs to both (a lab, usually). */
function span(centres: number[], at: number): [number, number] {
  let i = 0
  centres.forEach((c, j) => { if (Math.abs(c - at) < Math.abs(centres[i] - at)) i = j })
  const next = at > centres[i] ? i + 1 : i - 1
  if (next < 0 || next >= centres.length) {
    const width = centres.length > 1 ? Math.abs(centres[1] - centres[0]) : Infinity
    return Math.abs(at - centres[i]) > width * 0.7 ? [-1, -1] : [i, i]
  }
  const off = Math.abs(at - centres[i]) / Math.abs(centres[next] - centres[i])
  return off > 0.36 ? [Math.min(i, next), Math.max(i, next)] : [i, i]
}

function timeColumns(boxes: Word[], heading: Word[], along: (w: Word) => number, daysDown: boolean) {
  const size = daysDown ? median(boxes.map((b) => b.x1 - b.x0)) : median(boxes.map((b) => b.y1 - b.y0))
  const other = daysDown ? cy : cx
  const sorted = [...boxes].sort((a, b) => along(a) - along(b))
  // Words at the same place along the time axis are one heading, read in their natural order.
  const groups: Word[][] = []
  for (const b of sorted) {
    const g = groups.at(-1)
    if (g && Math.abs(along(b) - along(g[0])) < size * 0.5) g.push(b)
    else groups.push([b])
  }
  const stamps = groups.flatMap((g) => g.sort((a, b) => other(a) - other(b)).flatMap(readTimes))
  if (!stamps.length) return []
  // Times only move forward, so 8:00 after 5:00 PM is evening rather than morning.
  for (let i = 1; i < stamps.length; i++)
    if (stamps[i].min < stamps[i - 1].min && stamps[i].min + 720 < 1440) stamps[i].min += 720

  const at = (s: Stamp) => along(s.box)
  const repeats = stamps.slice(1).filter((s, i) => s.min === stamps[i].min).length
  const dashes = heading.filter((w) => /[-–—~]|^to$/i.test(w.text)).length
  const isRanges = stamps.length > 1 && (repeats >= 1 || dashes >= stamps.length / 4 || boxes.some((b) => readTimes(b).length > 1))
  const cols: { at: number; start: number; end: number }[] = []
  if (isRanges) {
    for (let i = 0; i + 1 < stamps.length; i++) {
      const [a, b] = [stamps[i], stamps[i + 1]]
      if (b.min > a.min && b.min - a.min <= 240) { cols.push({ at: (at(a) + at(b)) / 2, start: a.min, end: b.min }); i++ }
    }
  } else {
    stamps.forEach((s, i) => cols.push({ at: at(s), start: s.min, end: Math.min(stamps[i + 1]?.min ?? s.min + 60, s.min + 60) }))
  }
  return cols
}

function dropOverlaps(slots: DraftSlot[]) {
  return slots.map((s, i) => {
    const next = slots[i + 1]
    return next && next.day === s.day && next.start < s.end && next.start > s.start ? { ...s, end: next.start } : s
  })
}
