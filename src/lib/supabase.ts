import { createClient } from '@supabase/supabase-js'
import { googleClientId, supabaseConfig } from '../supabaseConfig'
import { openGoogle, takeAnswer } from './google'
import type { Mark, UserData } from '../types'
import type { Store } from './store'

const { url, key } = supabaseConfig!
const SESSION = 'attendit:session'
export const supabase = createClient(url, key, { auth: { detectSessionInUrl: false, storageKey: SESSION } })

export interface Person { id: string; email: string }
const toPerson = (u?: { id: string; email?: string } | null): Person | null => (u ? { id: u.id, email: u.email ?? '' } : null)

/** Without a connection an old session can't be renewed, but it is still on the device until it is refused. */
function savedPerson() {
  try { return toPerson(JSON.parse(localStorage.getItem(SESSION) ?? 'null')?.user) } catch { return null }
}

// Back from Google: swap its answer for a session. Read once, because it is taken out of the address.
const answer = takeAnswer()
let finishing = answer !== null && 'token' in answer
const finished: Promise<boolean> = answer && 'token' in answer
  ? supabase.auth.signInWithIdToken({ provider: 'google', ...answer }).then(({ error }) => !error, () => false)
  : Promise.resolve(!answer || !('failed' in answer && answer.failed))
void finished.then(() => { finishing = false })

export function watchPerson(cb: (p: Person | null) => void, onSignInFailed: () => void) {
  void finished.then((ok) => { if (!ok) { cb(savedPerson()); onSignInFailed() } })
  // Renewing an old session can take half a minute to give up without a connection. Don't wait for it.
  const saved = savedPerson()
  if (saved) cb(saved)
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    const person = event === 'SIGNED_OUT' ? null : toPerson(session?.user) ?? savedPerson()
    if (person || !finishing) cb(person)
  })
  return () => data.subscription.unsubscribe()
}

/** Whether Google sign-in has been switched on for the project. Unknown counts as yes. */
export async function googleReady(): Promise<boolean> {
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
    return !res.ok || (await res.json()).external?.google !== false
  } catch { return true }
}

/** Leaves the page for Google, which sends the student back here signed in. */
export const signIn = () => openGoogle(googleClientId)

export const signOut = async () => { await supabase.auth.signOut({ scope: 'local' }) }

export async function deleteAccount(uid: string) {
  const { error } = await supabase.rpc('delete_my_account')
  if (error) throw error
  forget(uid)
  await signOut()
}

type Changes = Record<string, Mark | null>
interface Saved { data: UserData | null; pending: Changes }
const cacheKey = (uid: string) => `attendit:register:${uid}`
const forget = (uid: string) => { try { localStorage.removeItem(cacheKey(uid)) } catch { /* nothing kept */ } }
function readCache(uid: string): Saved | null {
  try { return JSON.parse(localStorage.getItem(cacheKey(uid)) ?? 'null') } catch { return null }
}

/** No answer, or one worth trying again: keep the stamps for later. Anything else is a refusal. */
const retryable = (status: number) => status === 0 || status === 401 || status === 408 || status === 429 || status >= 500

/**
 * The student's row in the database, with a copy on the device. Stamps show at once and wait in
 * `pending` until the server has them, so they survive a lost connection or a closed tab.
 */
export function cloudStore(uid: string): Store {
  const cached = readCache(uid)
  let saved: Saved = cached ?? { data: null, pending: {} }
  let known = cached !== null
  const subs = new Set<(d: UserData | null) => void>()

  const view = (): UserData | null => {
    if (!saved.data) return null
    const marks = { ...saved.data.marks }
    for (const [k, v] of Object.entries(saved.pending)) v ? (marks[k] = v) : delete marks[k]
    return { ...saved.data, marks }
  }
  const put = (next: Saved) => {
    saved = next
    known = true
    try { localStorage.setItem(cacheKey(uid), JSON.stringify(saved)) } catch { /* memory only */ }
    const v = view()
    subs.forEach((cb) => cb(v))
  }

  // One request at a time, so an old answer can never overwrite a newer change.
  let queue: Promise<unknown> = Promise.resolve()
  const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
    const run = queue.then(job)
    queue = run.catch(() => {})
    return run
  }

  const flush = async () => {
    const sent = saved.pending
    if (!Object.keys(sent).length) return
    const { error, status } = await supabase.rpc('set_marks', { changes: sent })
    if (error && retryable(status)) return
    const left = Object.fromEntries(Object.entries(saved.pending).filter(([k, v]) => sent[k] !== v || !(k in sent)))
    if (error) { put({ ...saved, pending: left }); throw error }
    const marks = { ...saved.data?.marks }
    for (const [k, v] of Object.entries(sent)) v ? (marks[k] = v) : delete marks[k]
    put({ data: saved.data && { ...saved.data, marks }, pending: left })
  }
  const pull = async () => {
    const { data, error } = await supabase.from('registers').select('semester, rules, slots, marks').eq('user_id', uid).maybeSingle()
    if (error) throw error
    put({ data: data && ({ version: 1, ...data } as UserData), pending: data ? saved.pending : {} })
  }
  const refresh = () => inTurn(async () => { await flush(); await pull() })

  return {
    subscribe(cb, onError) {
      subs.add(cb)
      if (known) cb(view())
      const sync = () => void refresh().catch((e) => { if (!known) onError(e) })
      const onShow = () => { if (!document.hidden) sync() }
      // Another tab changed the copy on this device.
      const onStorage = (e: StorageEvent) => {
        const other = e.key === cacheKey(uid) ? readCache(uid) : null
        if (other) { saved = other; known = true; cb(view()) }
      }
      const retry = setInterval(() => { if (Object.keys(saved.pending).length) sync() }, 30_000)
      addEventListener('online', sync)
      addEventListener('storage', onStorage)
      document.addEventListener('visibilitychange', onShow)
      sync()
      return () => {
        subs.delete(cb)
        clearInterval(retry)
        removeEventListener('online', sync)
        removeEventListener('storage', onStorage)
        document.removeEventListener('visibilitychange', onShow)
      }
    },
    save: (d) => inTurn(async () => {
      const { error } = await supabase.from('registers').upsert({ user_id: uid, semester: d.semester, rules: d.rules, slots: d.slots, marks: d.marks })
      if (error) throw error
      put({ data: d, pending: {} })
    }),
    update: (patch) => inTurn(async () => {
      const { semester, rules, slots } = patch
      const { error } = await supabase.from('registers').update({ semester, rules, slots, updated_at: new Date().toISOString() }).eq('user_id', uid)
      if (error) throw error
      if (saved.data) put({ ...saved, data: { ...saved.data, ...patch } })
    }),
    setMarks: async (changes) => {
      const pending = { ...saved.pending }
      for (const [k, v] of Object.entries(changes)) pending[k] = v ?? null
      put({ ...saved, pending })
      await inTurn(flush)
    },
    clear: () => inTurn(async () => {
      const { error } = await supabase.from('registers').delete().eq('user_id', uid)
      if (error) throw error
      put({ data: null, pending: {} })
    }),
    leave: async () => {
      await inTurn(flush).catch(() => {})
      // On a shared computer nothing should stay behind, unless it would lose unsent stamps.
      if (!Object.keys(saved.pending).length) forget(uid)
    },
  }
}
