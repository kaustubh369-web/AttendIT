/**
 * Where the app keeps accounts and attendance. These values are meant to be public: the row
 * level security policies in supabase/migrations are what keep each student's data private.
 *
 * Requests go to this site's own /api, which functions/api passes on to Supabase, because some
 * networks do not resolve supabase.co. The dev server has no such function and goes there directly.
 */
const hosted = {
  url: import.meta.env.DEV ? 'https://uauhbqlgtpagusupduoc.supabase.co' : `${location.origin}/api`,
  key: 'sb_publishable_RxH0ywc8xhi8CGl5rPdXKQ_wVMAo3SF',
}

export const googleClientId = '850394872991-ue22hv63eonmna9st6ajv01itnvj5eu0.apps.googleusercontent.com'

/** Set in the environment to use a local Supabase instead. */
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_KEY: key, VITE_TRYOUT } = import.meta.env

/** Null in try-out builds, which have no accounts and save on the device only. */
export const supabaseConfig = VITE_TRYOUT === '1' ? null : url && key ? { url, key } : hosted
