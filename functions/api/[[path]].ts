/**
 * Passes the app's requests on to Supabase, so that a student's browser only ever talks to this
 * site. Some networks do not resolve supabase.co. Cloudflare Pages runs this for every /api/ address.
 */
const SUPABASE = 'https://uauhbqlgtpagusupduoc.supabase.co'
/** Meant to be public, like the copy in src/supabaseConfig.ts. */
const KEY = 'sb_publishable_RxH0ywc8xhi8CGl5rPdXKQ_wVMAo3SF'

/** Only what the app uses. */
const ALLOWED = /^\/(auth\/v1\/(token|user|logout)|rest\/v1\/(registers|site|rpc\/(stamp|set_marks|delete_my_account|send_report|admin_overview|admin_save_site|admin_report)))$/
const SEND = ['accept', 'accept-profile', 'apikey', 'authorization', 'content-profile', 'content-type', 'prefer', 'x-client-info', 'x-supabase-api-version']
const RETURN = ['content-range', 'content-type', 'preference-applied', 'retry-after', 'www-authenticate', 'x-supabase-api-version']

/** Tells the app that an answer came from here, not from an error page of the host. */
const OURS = 'x-attendit'

const pick = (from: Headers, names: string[]) =>
  new Headers(names.flatMap((n) => { const v = from.get(n); return v === null ? [] : [[n, v] as [string, string]] }))

const refuse = (status: number, message: string) => Response.json({ message }, { status, headers: { 'cache-control': 'no-store', [OURS]: '1' } })

interface Env { SUPABASE_URL?: string; SUPABASE_KEY?: string }
interface Context { request: Request; env: Env; waitUntil?: (work: Promise<unknown>) => void }

/**
 * Numbers for the Health part of the admin page. Common things are counted once in `every` times and
 * then stand for that many, so counting does not become a burden itself. `chance` is fixed in tests.
 */
export function counts(what: { path: string; search: string; status: number }, chance = Math.random()): [kind: string, n: number][] {
  const list: [string, number][] = []
  const add = (kind: string, every: number) => { if (chance < 1 / every) list.push([kind, every]) }
  add('calls', 50)
  if (what.status === 429) add('busy', 5)
  else if (what.status >= 500) add('down', 5)
  else if (what.path === '/auth/v1/token' && what.search.includes('grant_type=id_token')) add(what.status < 400 ? 'signin_ok' : 'signin_failed', 1)
  return list
}

/** SUPABASE_URL and SUPABASE_KEY are only set to test against a local Supabase. */
export async function onRequest({ request, env, waitUntil }: Context): Promise<Response> {
  const { pathname, search } = new URL(request.url)
  const path = pathname.replace(/^\/api/, '')
  if (!ALLOWED.test(path)) return refuse(404, 'Not found')

  const base = env.SUPABASE_URL ?? SUPABASE, apikey = env.SUPABASE_KEY ?? KEY
  const count = (status: number) => {
    for (const [kind, n] of counts({ path, search, status })) {
      waitUntil?.(fetch(`${base}/rest/v1/rpc/count_health`, {
        method: 'POST', headers: { apikey, 'content-type': 'application/json' }, body: JSON.stringify({ kind, n }), signal: AbortSignal.timeout(10_000),
      }).catch(() => { /* one count less */ }))
    }
  }

  let answer: Response
  try {
    answer = await fetch(base + path + search, {
      method: request.method,
      headers: pick(request.headers, SEND),
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    })
  } catch { count(502); return refuse(502, 'Supabase did not answer') }
  count(answer.status)

  const headers = pick(answer.headers, RETURN)
  // The Supabase client signs a student out on any refusal, but on 503 it keeps the session and tries
  // again. So 503 stands for everything that passes by itself: too many requests (Supabase counts them
  // per address, and all students share this one), a paused or broken project, and error pages.
  const refusal = answer.headers.get('content-type')?.includes('json') ?? false
  const status = answer.ok || (answer.status >= 400 && answer.status < 500 && answer.status !== 429 && refusal) ? answer.status : 503
  headers.set(OURS, '1')
  headers.set('cache-control', 'no-store')
  headers.set('x-content-type-options', 'nosniff')
  return new Response(answer.body, { status, headers })
}
