/** Set by functions/api on every answer. */
const OURS = 'x-attendit'

/**
 * Fetch for the Supabase client. Gives up after 15 seconds, and when requests go through the site's
 * own /api, treats an answer that did not come from there as no answer. If the host is over its daily
 * limit it can send its own page instead, which must not be mistaken for saved or for refused data.
 */
export const apiFetch = (viaSite: boolean): typeof fetch => async (input, init) => {
  // By hand, because AbortSignal.any is missing on phones a few years old.
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 15_000)
  init?.signal?.addEventListener('abort', () => stop.abort())
  try {
    const res = await fetch(input, { ...init, signal: stop.signal })
    if (viaSite && !res.headers.has(OURS)) throw new TypeError('AttendIT could not be reached')
    return res
  } finally { clearTimeout(timer) }
}
