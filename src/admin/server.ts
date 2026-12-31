import { supabase } from '../lib/supabase'
import { keepSite } from '../lib/site'

export interface SentReport { id: number; kind: 'problem' | 'idea'; message: string; email: string | null; device: string; done: boolean; created_at: string }
export type HealthKind = 'calls' | 'busy' | 'down' | 'signin_ok' | 'signin_failed'
export interface Overview {
  today: string
  students: { total: number; ready: number; today: number; week: number; month: number }
  joined: { day: string; n: number }[]
  bytes: number
  /** Cloudflare's day, which starts at 5:30 AM in India. */
  utc_day: string
  health: { day: string; kind: HealthKind; n: number }[]
  open: number
  reports: SentReport[]
  site: Record<string, unknown>
}

async function call<T>(name: string, args?: object): Promise<T> {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  return data as T
}

/** Null when this Google account is not an admin. */
export async function overview(): Promise<Overview | null> {
  try { return await call<Overview>('admin_overview') } catch (e) {
    if ((e as { code?: string }).code === '42501') return null
    throw e
  }
}

/** Changes only the parts given. Null puts a part back to the original. */
export async function saveSite(changes: Record<string, unknown>) {
  const body = await call<Record<string, unknown>>('admin_save_site', { changes })
  keepSite(body)
  return body
}

export const setReport = (report: number, action: 'done' | 'open' | 'delete') => call<null>('admin_report', { report, action })
