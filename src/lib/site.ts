import { useSyncExternalStore } from 'react'
import { supabaseConfig } from '../supabaseConfig'
import { apiFetch } from './apiFetch'
import type { Rules } from '../types'

/** What a student sends from "Report a problem". */
export interface Report { kind: 'problem' | 'idea'; message: string; reply: boolean }

/** `until` is the last day it shows (YYYY-MM-DD). `first` also shows it before signing in. */
export interface Announcement { id: string; text: string; until?: string; first?: boolean }
export interface Site {
  tagline: string
  example: Rules & { name: string }
  notice?: Announcement
  /** Asks the server less often, for days when the free limits are close. */
  saving: boolean
}

/** Shown until the admin page changes them. */
export const original: Site = {
  tagline: 'Stamp every class. Know exactly how many you can miss before it costs you marks.',
  example: { name: 'ITER, SOA', target: 75, marks: 5, debar: 40 },
  saving: false,
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const text = (x: unknown, max: number) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : undefined)
const percent = (x: unknown) => typeof x === 'number' && x >= 0 && x <= 100

/** Whatever the server sent, the app gets something it can show. */
export function tidySite(x: unknown): Site {
  const s = isObject(x) ? x : {}
  const e = isObject(s.example) ? s.example : {}
  const n = isObject(s.notice) ? s.notice : {}
  const name = text(e.name, 60), id = text(n.id, 40), says = text(n.text, 300)
  return {
    tagline: text(s.tagline, 160) ?? original.tagline,
    example: name && percent(e.target) && percent(e.marks) && percent(e.debar) ? { name, target: e.target as number, marks: e.marks as number, debar: e.debar as number } : original.example,
    ...(id && says ? { notice: { id, text: says, until: text(n.until, 10), first: n.first === true } } : {}),
    saving: s.saving === true,
  }
}

const KEY = 'attendit:site'
const HOUR = 3600_000
let at = 0
let site = original
try {
  const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null')
  if (kept) { site = tidySite(kept.body); at = Number(kept.at) || 0 }
} catch { /* the original texts */ }

const subs = new Set<() => void>()
export const isSaving = () => site.saving

export function keepSite(body: unknown) {
  site = tidySite(body)
  at = Date.now()
  try { localStorage.setItem(KEY, JSON.stringify({ body, at })) } catch { /* this visit only */ }
  subs.forEach((cb) => cb())
}

let asking = false
async function ask() {
  if (asking || !supabaseConfig) return
  asking = true
  const { url, key } = supabaseConfig
  try {
    const res = await apiFetch(url.endsWith('/api'))(`${url}/rest/v1/site?select=body`, { headers: { apikey: key } })
    if (res.ok) keepSite((await res.json())[0]?.body)
  } catch { /* what is known is good enough */ } finally { asking = false }
}

/** Once every few hours is enough. Reloading the page always asks, like it does for attendance. */
const askIfDue = () => { const age = Date.now() - at; if (!document.hidden && (age < 0 || age > (site.saving ? 8 : 3) * HOUR)) void ask() }
let started = false
function start() {
  if (started) return
  started = true
  const reloaded = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload'
  if (reloaded) void ask(); else askIfDue()
  document.addEventListener('visibilitychange', askIfDue)
}

export const useSite = () => useSyncExternalStore((cb) => { subs.add(cb); start(); return () => subs.delete(cb) }, () => site)
