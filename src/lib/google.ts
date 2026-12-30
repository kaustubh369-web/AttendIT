/**
 * Google sign-in without a stop at supabase.co, which some networks do not resolve. The student
 * goes to Google and comes straight back here with a signed ID token in the address.
 */
const WAITING = 'attendit:google'

const random = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('')
export async function sha256(text: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** The address of Google's sign-in page, and what must be remembered until the student is back. */
export async function googleRequest(clientId: string, redirect: string) {
  const waiting = { state: random(), nonce: random() }
  const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: clientId, redirect_uri: redirect, response_type: 'id_token', scope: 'openid email',
    state: waiting.state, nonce: await sha256(waiting.nonce), prompt: 'select_account',
  })}`
  return { url, waiting }
}

export type Answer = { token: string; nonce: string } | { failed: boolean } | null

/** Reads Google's answer. Null when the address holds none; `failed` is false if the student cancelled. */
export function readAnswer(hash: string, saved: string | null): Answer {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  if (!p.has('id_token') && !p.has('error')) return null
  if (p.get('error') === 'access_denied') return { failed: false }
  let waiting: { state?: string; nonce?: string } | null = null
  try { waiting = JSON.parse(saved ?? 'null') } catch { /* treated as missing */ }
  const token = p.get('id_token')
  // An answer this tab did not ask for could sign the student in to someone else's account.
  if (!token || !waiting?.nonce || !waiting.state || p.get('state') !== waiting.state) return { failed: true }
  return { token, nonce: waiting.nonce }
}

export async function openGoogle(clientId: string) {
  const { url, waiting } = await googleRequest(clientId, `${location.origin}/`)
  sessionStorage.setItem(WAITING, JSON.stringify(waiting))
  location.assign(url)
}

/** Takes the answer out of the address, so a reload or a shared link never repeats it. */
export function takeAnswer(): Answer {
  let saved: string | null = null
  try { saved = sessionStorage.getItem(WAITING) } catch { /* storage is blocked, so nothing was asked */ }
  const answer = readAnswer(location.hash, saved)
  if (answer) {
    if (saved) sessionStorage.removeItem(WAITING)
    history.replaceState(null, '', location.pathname)
  }
  return answer
}
