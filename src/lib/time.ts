export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const DAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar date as YYYY-MM-DD. Never via toISOString, which shifts the day in India. */
export const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const fromKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (key: string, n: number) => {
  const d = fromKey(key)
  d.setDate(d.getDate() + n)
  return toKey(d)
}
/** 0 for Monday to 6 for Sunday. */
export const weekday = (key: string) => (fromKey(key).getDay() + 6) % 7
export const weekStart = (key: string) => addDays(key, -weekday(key))
export const daysBetween = (a: string, b: string) => Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 864e5)

export const fmtDate = (key: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  fromKey(key).toLocaleDateString('en-IN', opts)

/** 540 -> "9:00 AM" */
export const fmtTime = (min: number) => {
  const h = Math.floor(min / 60) % 24
  return `${h % 12 || 12}:${pad(min % 60)} ${h < 12 ? 'AM' : 'PM'}`
}
/** 540 -> "09:00", the value format of <input type="time"> */
export const toInput = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`
export const fromInput = (v: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(v)
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN
}
