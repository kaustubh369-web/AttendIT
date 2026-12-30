import { afterEach, expect, it, vi } from 'vitest'
import { apiFetch } from './apiFetch'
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
  for (const path of ['/api/auth/v1/settings', '/api/auth/v1/admin/users', '/api/auth/v1/signup', '/api/rest/v1/', '/api/rest/v1/registers/../rpc/x', '/api//evil.test/', '/api/storage/v1/object'])
    expect((await call(path)).status).toBe(404)
  expect(f).not.toHaveBeenCalled()
})

it('turns passing trouble into an answer that keeps the student signed in', async () => {
  const json = { 'content-type': 'application/json' }
  const status = async (code: number, headers: HeadersInit) => {
    upstream(() => new Response('{}', { status: code, headers }))
    return (await call('/api/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: '{}' })).status
  }
  expect(await status(429, json)).toBe(503) // too many sign-ins
  expect(await status(540, json)).toBe(503) // paused project
  expect(await status(403, { 'content-type': 'text/html' })).toBe(503) // someone's error page
  expect(await status(400, json)).toBe(400) // a real refusal
})

it('answers when Supabase cannot be reached', async () => {
  vi.stubGlobal('fetch', async () => { throw new Error('down') })
  expect((await call('/api/auth/v1/user')).status).toBe(502)
})

it('the app ignores answers that did not come from here', async () => {
  upstream(() => new Response('<html>', { status: 200 }))
  await expect(apiFetch(true)('https://app.test/api/x')).rejects.toThrow()
  expect((await apiFetch(false)('https://app.test/api/x')).status).toBe(200)
  upstream(() => new Response('{}', { status: 400, headers: { 'content-type': 'application/json' } }))
  const fromUs = await call('/api/auth/v1/user')
  upstream(() => fromUs)
  expect((await apiFetch(true)('https://app.test/api/x')).status).toBe(400)
})
