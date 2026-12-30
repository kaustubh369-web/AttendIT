/** P = present, A = absent, S = suspended (class did not happen). */
export type Mark = 'P' | 'A' | 'S'

/** One weekly class. `day` is 0 for Monday to 5 for Saturday; times are minutes after midnight. */
export interface Slot {
  id: string
  day: number
  start: number
  end: number
  subject: string
  room?: string
  /** First and last dates (YYYY-MM-DD, inclusive) this slot applies, when the timetable changed mid-semester. */
  from?: string
  until?: string
}

export interface Semester { start: string; end: string }

export interface Rules {
  /** Percentage that earns the attendance marks. */
  target: number
  /** How many marks that earns. */
  marks: number
  /** Below this percentage the student is debarred. */
  debar: number
}

export interface UserData {
  version: 1
  semester: Semester
  rules: Rules
  slots: Slot[]
  /** Keyed by markKey(date, slotId). */
  marks: Record<string, Mark>
}

/** A slot as edited on screen or read from a picture, before it is saved. */
export type DraftSlot = Omit<Slot, 'id' | 'from' | 'until'> & { id?: string }
