import { useState } from 'react'

/** Runs one change at a time and says how it went. */
export function useSave() {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>()
  const run = async (job: () => Promise<unknown>, done: string) => {
    setBusy(true); setMsg(undefined)
    try { await job(); setMsg({ ok: true, text: done }) }
    catch { setMsg({ ok: false, text: 'That was not saved. Check your connection and try again.' }) }
    finally { setBusy(false) }
  }
  return { busy, msg, setMsg, run }
}
