import { createClient } from '@supabase/supabase-js'
import { beforeAll, expect, it } from 'vitest'

// Runs against a local Supabase (supabase start). See the README.
const url = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321'
const key = process.env.VITE_SUPABASE_KEY!
const client = () => createClient(url, key, { auth: { persistSession: false } })
const row = { semester: { start: '2026-07-20', end: '2026-11-14' }, rules: { target: 75, marks: 5, debar: 40 }, slots: [], marks: {} }

async function student(name: string) {
  const c = client()
  const { data, error } = await c.auth.signUp({ email: `${name}-${Date.now()}@example.com`, password: 'test-only-1234' })
  if (error) throw error
  return { c, id: data.user!.id }
}
let asha: Awaited<ReturnType<typeof student>>
let ravi: typeof asha
beforeAll(async () => { asha = await student('asha'); ravi = await student('ravi') })

const table = (c: typeof asha.c) => c.from('registers')

it('keeps each register private to its student', async () => {
  expect((await table(asha.c).insert(row)).error).toBeNull()
  expect((await table(asha.c).select()).data).toHaveLength(1)
  expect((await table(ravi.c).select()).data).toEqual([])
  expect((await table(ravi.c).update({ slots: [1] }).eq('user_id', asha.id).select()).data).toEqual([])
  expect((await table(ravi.c).delete().eq('user_id', asha.id).select()).data).toEqual([])
  expect((await table(ravi.c).insert({ ...row, user_id: asha.id })).error).not.toBeNull()
  expect((await table(asha.c).update({ user_id: ravi.id }).eq('user_id', asha.id)).error).not.toBeNull()
  expect((await table(client()).select()).error).not.toBeNull()
  expect((await client().rpc('set_marks', { changes: {} })).error).not.toBeNull()
  expect((await client().rpc('delete_my_account')).error).not.toBeNull()
})

it('merges and clears stamps, for the caller only', async () => {
  await table(ravi.c).insert(row)
  await Promise.all([asha.c.rpc('set_marks', { changes: { a: 'P' } }), asha.c.rpc('set_marks', { changes: { b: 'A' } })])
  await asha.c.rpc('set_marks', { changes: { a: null, c: 'S' } })
  expect((await table(asha.c).select('marks').single()).data).toEqual({ marks: { b: 'A', c: 'S' } })
  expect((await table(ravi.c).select('marks').single()).data).toEqual({ marks: {} })
})

it('refuses data of the wrong shape or size', async () => {
  expect((await table(asha.c).update({ slots: 'x' }).eq('user_id', asha.id)).error?.code).toBe('23514')
  expect((await table(asha.c).update({ slots: Array(401).fill(0) }).eq('user_id', asha.id)).error?.code).toBe('23514')
})

it('deletes only the caller’s account and data', async () => {
  expect((await asha.c.rpc('delete_my_account')).error).toBeNull()
  expect((await table(ravi.c).select()).data).toHaveLength(1)
  expect((await table(asha.c).select()).data).toEqual([])
})
