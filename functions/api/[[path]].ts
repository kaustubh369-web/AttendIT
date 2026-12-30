/**
 * Passes the app's requests on to Supabase, so that a student's browser only ever talks to this
 * site. Some networks do not resolve supabase.co. Cloudflare Pages runs this for every /api/ address.
 */
const SUPABASE = 'https://uauhbqlgtpagusupduoc.supabase.co'

/** Only what the app uses. */
const ALLOWED = /^\/(auth\/v1\/(settings|token|user|logout)|rest\/v1\/(registers|rpc\/(set_marks|delete_my_account)))$/
const SEND = ['accept', 'accept-profile', 'apikey', 'authorization', 'content-profile', 'content-type', 'prefer', 'x-client-info', 'x-supabase-api-version']
const RETURN = ['content-range', 'content-type', 'preference-applied', 'retry-after', 'www-authenticate', 'x-supabase-api-version']

const pick = (from: Headers, names: string[]) =>
  new Headers(names.flatMap((n) => { const v = from.get(n); return v === null ? [] : [[n, v] as [string, string]] }))

const refuse = (status: number, message: string) => Response.json({ message }, { status, headers: { 'cache-control': 'no-store' } })

/** SUPABASE_URL is only set to test against a local Supabase. */
export async function onRequest({ request, env }: { request: Request; env: { SUPABASE_URL?: string } }): Promise<Response> {
  const { pathname, search } = new URL(request.url)
  const path = pathname.replace(/^\/api/, '')
  if (!ALLOWED.test(path)) return refuse(404, 'Not found')

  let answer: Response
  try {
    answer = await fetch((env.SUPABASE_URL ?? SUPABASE) + path + search, {
      method: request.method,
      headers: pick(request.headers, SEND),
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.arrayBuffer(),
      redirect: 'manual',
    })
  } catch { return refuse(502, 'Supabase did not answer') }

  const headers = pick(answer.headers, RETURN)
  // Supabase counts requests per address, and all students share this one. The Supabase client
  // signs a student out on "too many requests", but keeps the session and tries again on 503.
  const status = answer.status === 429 ? 503 : answer.status
  headers.set('cache-control', 'no-store')
  headers.set('x-content-type-options', 'nosniff')
  return new Response(answer.body, { status, headers })
}
