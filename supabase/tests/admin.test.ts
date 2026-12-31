import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import { beforeAll, expect, it } from 'vitest'

// Runs against a local Supabase (supabase start), like access.test.ts. Needs psql.
const url = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321'
const key = process.env.VITE_SUPABASE_KEY!
const sql = (q: string) => execFileSync('psql', ['postgresql://postgres:postgres@127.0.0.1:54322/postgres', '-qAtc', q], { encoding: 'utf8' }).trim()
const client = () => createClient(url, key, { auth: { persistSession: false } })

async function person(name: string, provider: 'google' | 'email', verified = true) {
  const c = client()
  const email = `${name}-${Date.now()}@example.com`
  const { data, error } = await c.auth.signUp({ email, password: 'test-only-1234' })
  if (error) throw error
  const id = data.user!.id
  if (provider === 'google') sql(`insert into auth.identities (user_id, provider, provider_id, identity_data) values ('${id}', 'google', '${id}', '{"email":"${email}","email_verified":${verified}}')`)
  return { c, id, email }
}
let raj: Awaited<ReturnType<typeof person>>, asha: typeof raj, fake: typeof raj, unverified: typeof raj
beforeAll(async () => {
  sql('delete from private.reports; delete from private.health')
  raj = await person('Raj', 'google'); asha = await person('asha', 'google')
  fake = await person('fake', 'email'); unverified = await person('unverified', 'google', false)
  // The last two have an admin's email, but Google never vouched for it.
  for (const p of [raj, fake, unverified]) sql(`insert into private.admins values (lower('${p.email}'))`)
})

it('opens for the admin only', async () => {
  expect((await raj.c.rpc('admin_overview')).error).toBeNull()
  for (const c of [asha.c, fake.c, unverified.c, client()]) {
    expect((await c.rpc('admin_overview')).error?.code).toBe('42501')
    expect((await c.rpc('admin_save_site', { changes: { tagline: 'hacked' } })).error?.code).toBe('42501')
    expect((await c.rpc('admin_report', { report: 1, action: 'delete' })).error?.code).toBe('42501')
    expect((await c.from('site').update({ body: {} }).eq('id', true)).error?.code).toBe('42501')
  }
  for (const table of ['admins', 'reports', 'health']) expect((await raj.c.schema('private' as 'public').from(table).select()).error).not.toBeNull()
})

it('gives totals and never a register', async () => {
  await asha.c.from('registers').insert({ semester: { start: 'SECRET' }, rules: {}, slots: [], marks: { SECRET: 'A' } })
  const before = (await raj.c.rpc('admin_overview')).data
  expect(before.joined).toHaveLength(30)
  expect(before.joined[29].day).toBe(before.today)
  expect(before.students.total).toBe(Number(sql('select count(*) from auth.users')))
  expect(before.students.ready).toBe(Number(sql('select count(*) from public.registers')))
  expect(JSON.stringify(before)).not.toMatch(new RegExp(`SECRET|${asha.id}|${asha.email}`))
  // Last seen nine days ago, then a renewed session today.
  sql(`update auth.users set created_at = now() - interval '40 days', last_sign_in_at = now() - interval '9 days' where id = '${asha.id}'; update public.registers set updated_at = now() - interval '9 days' where user_id = '${asha.id}'; update auth.sessions set created_at = now() - interval '9 days', refreshed_at = null where user_id = '${asha.id}'`)
  const away = (await raj.c.rpc('admin_overview')).data.students
  expect([away.today, away.week, away.month]).toEqual([before.students.today - 1, before.students.week - 1, before.students.month])
  sql(`update auth.sessions set refreshed_at = now() at time zone 'UTC' where user_id = '${asha.id}'`)
  expect((await raj.c.rpc('admin_overview')).data.students).toEqual(before.students)
})

it('takes reports, keeps the email only when a reply is wanted, and stops at five a day', async () => {
  const send = (message: string, reply = false, kind = 'problem') => asha.c.rpc('send_report', { kind, message, device: 'phone', reply })
  expect((await send('no')).error?.code).toBe('23514')
  expect((await send('something', false, 'other')).error?.code).toBe('23514')
  expect((await client().rpc('send_report', { kind: 'idea', message: 'hello', device: '', reply: false })).error?.code).toBe('42501')
  await send('The sound is loud'); await send('Please write back', true)
  const { reports, open } = (await raj.c.rpc('admin_overview')).data
  expect(open).toBe(2)
  expect(reports.map((r: { email: string | null }) => r.email)).toEqual([asha.email, null])
  await raj.c.rpc('admin_report', { report: reports[0].id, action: 'done' })
  await raj.c.rpc('admin_report', { report: reports[1].id, action: 'delete' })
  const after = (await raj.c.rpc('admin_overview')).data
  expect([after.open, after.reports.length, after.reports[0].done]).toEqual([0, 1, true])
  const rest = await Promise.all(Array.from({ length: 6 }, (_, i) => send(`again ${i}`)))
  expect(rest.filter((r) => !r.error)).toHaveLength(4)
  expect(rest.find((r) => r.error)?.error?.hint).toBe('limit')
  await asha.c.rpc('delete_my_account')
  expect(sql('select count(*) from private.reports')).toBe('0')
})

it('changes only the part of the site that was sent, for everyone', async () => {
  await raj.c.rpc('admin_save_site', { changes: { tagline: 'Hi', notice: { id: '1', text: 'Exam week' } } })
  await raj.c.rpc('admin_save_site', { changes: { notice: null } })
  expect((await client().from('site').select('body').single()).data).toEqual({ body: { tagline: 'Hi' } })
  await raj.c.rpc('admin_save_site', { changes: { tagline: null } })
  expect((await raj.c.rpc('admin_save_site', { changes: [1] })).error).not.toBeNull()
})

it('adds up health counts and ignores nonsense', async () => {
  for (const [kind, n] of [['calls', 50], ['calls', 50], ['calls', 5000], ['calls', -5], ['x', 1]]) await client().rpc('count_health', { kind, n })
  expect((await raj.c.rpc('admin_overview')).data.health).toMatchObject([{ kind: 'calls', n: 100 }])
})
