import { describe, expect, it } from 'vitest'
import { googleRequest, readAnswer, sha256 } from './google'

describe('Google sign-in', () => {
  it('asks Google for an ID token with the hashed nonce, never the raw one', async () => {
    const { url, waiting } = await googleRequest('client', 'https://app.test/')
    const q = new URL(url).searchParams
    expect(q.get('response_type')).toBe('id_token')
    expect(q.get('redirect_uri')).toBe('https://app.test/')
    expect(q.get('state')).toBe(waiting.state)
    expect(q.get('nonce')).toBe(await sha256(waiting.nonce))
    expect(url).not.toContain(waiting.nonce)
  })
  it('hashes as lowercase hex', async () => {
    expect(await sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  const saved = JSON.stringify({ state: 's', nonce: 'n' })
  it('accepts the answer it asked for', () => {
    expect(readAnswer('#state=s&id_token=t', saved)).toEqual({ token: 't', nonce: 'n' })
  })
  it('refuses an answer it did not ask for', () => {
    expect(readAnswer('#state=x&id_token=t', saved)).toEqual({ failed: true })
    expect(readAnswer('#id_token=t', saved)).toEqual({ failed: true })
    expect(readAnswer('#state=s&id_token=t', null)).toEqual({ failed: true })
    expect(readAnswer('#state=s&id_token=t', 'broken')).toEqual({ failed: true })
  })
  it('tells cancelling from failing, and ignores other addresses', () => {
    expect(readAnswer('#error=access_denied&state=s', saved)).toEqual({ failed: false })
    expect(readAnswer('#error=server_error&state=s', saved)).toEqual({ failed: true })
    expect(readAnswer('', saved)).toBeNull()
    expect(readAnswer('#today', saved)).toBeNull()
  })
})
