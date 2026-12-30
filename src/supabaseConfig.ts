/**
 * Where the app keeps accounts and attendance. Both values are meant to be public: the row
 * level security policies in supabase/migrations are what keep each student's data private.
 */
const hosted = {
  url: 'https://uauhbqlgtpagusupduoc.supabase.co',
  key: 'sb_publishable_RxH0ywc8xhi8CGl5rPdXKQ_wVMAo3SF',
}

/** Set in the environment to use a local Supabase instead. */
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_KEY: key, VITE_TRYOUT } = import.meta.env

/** Null in try-out builds, which have no accounts and save on the device only. */
export const supabaseConfig = VITE_TRYOUT === '1' ? null : url && key ? { url, key } : hosted
