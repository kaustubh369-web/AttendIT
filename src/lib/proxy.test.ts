import { afterEach, expect, it, vi } from 'vitest'
import { onRequest } from '../../functions/api/[[path]]'

const call = (path: string, init?: RequestInit) => onRequest({ request: new Request(`https://app.test${path}`, init), env: {} })
const upstream = (res: () => Response) => {
  const f = vi.fn(async (_url: string, _init: RequestInit) => res())
  vi.stubGlobal('fetch', f)
  return f
}
afterEach(() => vi.unstubAllGlobals())

it('passes the app\'s requests on without cookies', async () => {
  const f = upstream(() => new Response('[]', { status: 200, headers: { 'content-type': 'application/json', 'set-cookie': 'a=b' } }))
  const res = await call('/api/rest/v1/registers?user_id=eq.1', { headers: { authorization: 'Bearer t', apikey: 'k', 'x-other': 'no' } })
  const [url, init] = f.mock.calls[0]
  expect(url).toBe('https://uauhbqlgtpagusupduoc.supabase.co/rest/v1/registers?user_id=eq.1')
  expect(Object.fromEntries(init.headers as Headers)).toEqual({ authorization: 'Bearer t', apikey: 'k' })
  expect(res.headers.get('set-cookie')).toBeNull()
  expect(res.headers.get('cache-control')).toBe('no-store')
})

it('refuses everything the app does not use', async () => {
  const f = upstream(() => new Response())
  for (const path of ['/api/auth/v1/admin/users', '/api/auth/v1/signup', '/api/rest/v1/', '/api/rest/v1/registers/../rpc/x', '/api//evil.test/', '/api/storage/v1/object'])
    expect((await call(path)).status).toBe(404)
  expect(f).not.toHaveBeenCalled()
})

it('turns "too many requests" into an answer that keeps the student signed in', async () => {
  upstream(() => new Response('{}', { status: 429 }))
  expect((await call('/api/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: '{}' })).status).toBe(503)
})

it('answers when Supabase cannot be reached', async () => {
  vi.stubGlobal('fetch', async () => { throw new Error('down') })
  expect((await call('/api/auth/v1/settings')).status).toBe(502)
})
