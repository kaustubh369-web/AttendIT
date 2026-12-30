import type { Mark, UserData } from '../types'

export interface Store {
  /** Calls back with the saved data, or null for a new student, now and after every change. */
  subscribe(cb: (data: UserData | null) => void, onError: (e: Error) => void): () => void
  save(data: UserData): Promise<void>
  update(patch: Partial<Omit<UserData, 'marks'>>): Promise<void>
  /** undefined clears a mark. */
  setMarks(marks: Record<string, Mark | undefined>): Promise<void>
  clear(): Promise<void>
  /** Fetches changes made on another device, before something is edited as a whole. */
  refresh?(): Promise<void>
  /** Tells whether stamps are waiting on this device because the server could not be reached. */
  onWaiting?(cb: (waiting: boolean) => void): () => void
  /** Called before signing out. */
  leave?(): Promise<void>
}

const KEY = 'attendit:data'

/** Try-out mode: everything stays in this browser. */
export function deviceStore(): Store {
  let data: UserData | null = null
  try { data = JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { /* storage blocked: keep in memory */ }
  const subs = new Set<(d: UserData | null) => void>()
  const put = async (next: UserData | null) => {
    data = next
    try { next ? localStorage.setItem(KEY, JSON.stringify(next)) : localStorage.removeItem(KEY) } catch { /* in memory only */ }
    subs.forEach((cb) => cb(data))
  }
  return {
    subscribe(cb) { subs.add(cb); cb(data); return () => subs.delete(cb) },
    save: put,
    update: async (patch) => { if (data) await put({ ...data, ...patch }) },
    setMarks: async (changes) => {
      if (!data) return
      const marks = { ...data.marks }
      for (const [k, v] of Object.entries(changes)) v ? (marks[k] = v) : delete marks[k]
      await put({ ...data, marks })
    },
    clear: () => put(null),
  }
}
