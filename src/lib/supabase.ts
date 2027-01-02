import { createClient, isAuthRetryableFetchError } from '@supabase/supabase-js'
import { googleClientId, supabaseConfig } from '../supabaseConfig'
import { openGoogle, takeAnswer } from './google'
import { apiFetch } from './apiFetch'
import type { Mark, UserData } from '../types'
import type { Store } from './store'
import { isSaving, type Report } from './site'
import { DELETE_ACCOUNT } from '../components/DeleteAccount'

const { url, key } = supabaseConfig!
const SESSION = 'attendit:session'
export const supabase = createClient(url, key, {
  auth: { detectSessionInUrl: false, storageKey: SESSION },
  global: { fetch: apiFetch(url.endsWith('/api')) },
})

export interface Person { id: string; email: string }
const toPerson = (u?: { id: string; email?: string } | null): Person | null => (u ? { id: u.id, email: u.email ?? '' } : null)

/** Without a connection an old session can't be renewed, but it is still on the device until it is refused. */
function savedPerson() {
  try { return toPerson(JSON.parse(localStorage.getItem(SESSION) ?? 'null')?.user) } catch { return null }
}

// Back from Google: swap its answer for a session. Read once, because it is taken out of the address.
const answer = takeAnswer()
let finishing = answer !== null && 'token' in answer
let waiting = false
const onWait = new Set<() => void>()

/** Google's answer is good for an hour, so when Supabase is busy or away the student only has to wait. */
async function exchange(google: { token: string; nonce: string }): Promise<boolean> {
  const until = Date.now() + 30 * 60_000
  for (let wait = 5000; ; wait = Math.min(wait * 1.5, 60_000)) {
    const error = await supabase.auth.signInWithIdToken({ provider: 'google', ...google }).then((r) => r.error, (e: unknown) => e)
    if (!error) return true
    if (!isAuthRetryableFetchError(error) || Date.now() > until) return false
    waiting = true
    onWait.forEach((cb) => cb())
    // Spread out, so that a whole class does not come back in the same second.
    await new Promise((done) => setTimeout(done, wait * (0.5 + Math.random())))
  }
}
const finished: Promise<boolean> = answer && 'token' in answer ? exchange(answer) : Promise.resolve(!answer || !('failed' in answer && answer.failed))
void finished.then(() => { finishing = false })

/** Google only sends people back to the front page, so the admin and delete pages leave a note there to be sent on. */
const NEXT = 'attendit:next'
export const signInToAdmin = async () => { sessionStorage.setItem(NEXT, 'admin'); await signIn() }
export const signInToDelete = async () => { sessionStorage.setItem(NEXT, 'delete'); await signIn() }
if (answer) {
  let next: string | null = null
  try { next = sessionStorage.getItem(NEXT); sessionStorage.removeItem(NEXT) } catch { /* no note */ }
  if (next === 'admin') void finished.then(() => location.replace('/admin'))
  if (next === 'delete') location.replace(DELETE_ACCOUNT)
}

export function watchPerson(cb: (p: Person | null) => void, onSignIn: (state: 'waiting' | 'failed') => void) {
  const wait = () => onSignIn('waiting')
  if (waiting && finishing) wait()
  onWait.add(wait)
  void finished.then((ok) => { if (!ok) { cb(savedPerson()); onSignIn('failed') } })
  // Renewing an old session can take half a minute to give up without a connection. Don't wait for it.
  const saved = savedPerson()
  if (saved) cb(saved)
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    const person = event === 'SIGNED_OUT' ? null : toPerson(session?.user) ?? savedPerson()
    if (person || !finishing) cb(person)
  })
  return () => { onWait.delete(wait); data.subscription.unsubscribe() }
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

/** Throws 'limit' when the student has sent as many as one day allows. */
export async function sendReport({ kind, message, reply }: Report) {
  const device = `${navigator.userAgent.slice(0, 340)} (${innerWidth}x${innerHeight})`
  const { error } = await supabase.rpc('send_report', { kind, message, reply, device })
  if (error) throw error.hint === 'limit' ? new Error('limit') : error
}

type Changes = Record<string, Mark | null>
/** `at` is the server's stamp on this copy, to skip fetching it again while nothing has changed. `checked` is when we last asked. */
interface Saved { data: UserData | null; pending: Changes; at?: string; checked?: number }

/** Students open the app many times an hour. Within this time their own device's copy is used without asking the server. */
const fresh = () => (isSaving() ? 4 * 60 : 30) * 60_000
/** Taps this close together travel as one request. */
const gather = () => (isSaving() ? 15_000 : 1500)
const cacheKey = (uid: string) => `attendit:register:${uid}`
const forget = (uid: string) => { try { localStorage.removeItem(cacheKey(uid)) } catch { /* nothing kept */ } }
function readCache(uid: string): Saved | null {
  try {
    const c: Saved | null = JSON.parse(localStorage.getItem(cacheKey(uid)) ?? 'null')
    const whole = c && typeof c.pending === 'object' && c.pending
      && (c.data === null || (c.data.semester && c.data.rules && Array.isArray(c.data.slots) && c.data.marks))
    return whole ? c : null
  } catch { return null }
}

/** The database looked at the stamps and said no. After anything else they are kept and sent again later. */
const refused = (status: number) => status === 400 || status === 409 || status === 422

/**
 * The student's row in the database, with a copy on the device. Stamps show at once and wait in
 * `pending` until the server has them, so they survive a lost connection or a closed tab.
 */
export function cloudStore(uid: string): Store {
  const cached = readCache(uid)
  let saved: Saved = cached ?? { data: null, pending: {} }
  let known = cached !== null
  const subs = new Set<(d: UserData | null) => void>()
  let stuck = false
  const waiters = new Set<(waiting: boolean) => void>()
  const setStuck = (s: boolean) => { stuck = s; waiters.forEach((cb) => cb(s)) }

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
    let { data: times, error, status } = await supabase.rpc('stamp', { changes: sent }).maybeSingle<{ before: string; after: string }>()
    // Not there yet if the site was updated before the database.
    if (status === 404) ({ error, status } = await supabase.rpc('set_marks', { changes: sent }))
    if (error && !refused(status)) return setStuck(true)
    setStuck(false)
    const left = Object.fromEntries(Object.entries(saved.pending).filter(([k, v]) => sent[k] !== v || !(k in sent)))
    if (error) { put({ ...saved, pending: left }); throw error }
    const marks = { ...saved.data?.marks }
    for (const [k, v] of Object.entries(sent)) v ? (marks[k] = v) : delete marks[k]
    // Changed elsewhere in the meantime: forget the stamp, so the next check fetches everything.
    const at = times && times.before === saved.at ? times.after : undefined
    put({ ...saved, data: saved.data && { ...saved.data, marks }, pending: left, at, checked: at ? Date.now() : 0 })
  }
  let soon: Promise<void> | undefined
  const flushSoon = () => soon ??= new Promise((go) => setTimeout(go, gather())).then(() => { soon = undefined; return inTurn(flush) })
  const pull = async () => {
    if (saved.data && saved.at) {
      const { data, error } = await supabase.from('registers').select('updated_at').eq('user_id', uid).maybeSingle()
      if (error) throw error
      if (data?.updated_at === saved.at) return put({ ...saved, checked: Date.now() })
    }
    const { data, error } = await supabase.from('registers').select('semester, rules, slots, marks, updated_at').eq('user_id', uid).maybeSingle()
    if (error) throw error
    const checked = Date.now()
    if (!data) return put({ data: null, pending: {}, checked })
    const { updated_at: at, ...register } = data
    put({ data: { version: 1, ...register } as UserData, pending: saved.pending, at, checked })
  }
  const refresh = () => inTurn(async () => { await flush(); await pull() })

  return {
    subscribe(cb, onError) {
      subs.add(cb)
      if (known) cb(view())
      let fails = 0
      const sync = () => void refresh()
        .then(() => { fails = stuck ? fails + 1 : 0 }, (e) => { fails++; if (!known) onError(e) })
      const unsent = () => Object.keys(saved.pending).length > 0
      const age = () => Date.now() - (saved.checked ?? 0)
      const due = () => !known || unsent() || age() > fresh() || age() < 0
      const onShow = () => { if (document.hidden ? unsent() : due()) sync() }
      // Another tab changed the copy on this device.
      const onStorage = (e: StorageEvent) => {
        const other = e.key === cacheKey(uid) ? readCache(uid) : null
        if (other) { saved = other; known = true; cb(view()) }
      }
      // Tries less and less often, and not all students at the same moment, so a server in trouble can recover.
      let retry = 0
      const later = () => {
        retry = window.setTimeout(() => { if (unsent() || !known) sync(); later() }, Math.min(30_000 * 2 ** fails, 300_000) * (0.75 + Math.random() / 2))
      }
      later()
      const onOnline = () => { fails = 0; clearTimeout(retry); sync(); later() }
      addEventListener('online', onOnline)
      addEventListener('storage', onStorage)
      document.addEventListener('visibilitychange', onShow)
      // Reloading the page is how people ask for the latest, so that always asks the server.
      const reloaded = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload'
      if (due() || reloaded) sync()
      return () => {
        subs.delete(cb)
        clearTimeout(retry)
        removeEventListener('online', onOnline)
        removeEventListener('storage', onStorage)
        document.removeEventListener('visibilitychange', onShow)
      }
    },
    save: (d) => inTurn(async () => {
      const { error } = await supabase.from('registers').upsert({ user_id: uid, semester: d.semester, rules: d.rules, slots: d.slots, marks: d.marks, updated_at: new Date().toISOString() })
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
      await flushSoon()
    },
    refresh: () => refresh().catch(() => {}),
    clear: () => inTurn(async () => {
      const { error } = await supabase.from('registers').delete().eq('user_id', uid)
      if (error) throw error
      put({ data: null, pending: {} })
    }),
    onWaiting: (cb) => { waiters.add(cb); cb(stuck); return () => waiters.delete(cb) },
    leave: async () => {
      // Signing out must not hang when the server is away.
      await Promise.race([inTurn(flush).catch(() => {}), new Promise((done) => setTimeout(done, 4000))])
      // On a shared computer nothing should stay behind, unless it would lose unsent stamps.
      if (!Object.keys(saved.pending).length) forget(uid)
    },
  }
}
