/**
 * The app is kept on the device so that it opens without a connection. A new version is fetched in
 * the background, but a page that is already open keeps running the old one until it reloads. This
 * does that reload when it can't interrupt anything. Stamps are on the device already by then.
 */
const CHECK_EVERY = 30 * 60_000

/** `form`: the page has fields, so something may be half filled in. */
export function maySwitch(page: { signingIn: boolean; touched: boolean; hidden: boolean; form: boolean }) {
  if (page.signingIn) return false
  return !page.touched || (page.hidden && !page.form)
}

export function keepUpdated() {
  const sw = navigator.serviceWorker
  if (!sw) return
  // Google's answer is only in memory after this moment, so a reload would lose the sign-in.
  const signingIn = /[#&]id_token=/.test(location.hash)
  let old = sw.controller !== null
  let ready = false
  let touched = false
  let checked = Date.now()
  const touch = () => { touched = true }
  addEventListener('pointerdown', touch, { capture: true, passive: true })
  addEventListener('keydown', touch, { capture: true })

  const reload = () => { ready = false; location.reload() }
  const trySwitch = () => {
    if (ready && maySwitch({ signingIn, touched, hidden: document.hidden, form: document.querySelector('input, select, textarea') !== null })) reload()
  }
  sw.addEventListener('controllerchange', () => {
    // The very first visit gets a controller too, but it already runs the newest version.
    if (old) { ready = true; trySwitch() }
    old = true
  })
  document.addEventListener('visibilitychange', () => {
    trySwitch()
    // Browsers only look for a new version when a page opens, and an installed app can stay open for days.
    if (document.hidden || Date.now() - checked < CHECK_EVERY) return
    checked = Date.now()
    sw.getRegistration().then((r) => r?.update()).catch(() => { /* no connection: next time */ })
  })
  // A part of the old version that was not loaded yet is gone from the site.
  addEventListener('vite:preloadError', () => { if (ready && !signingIn) reload() })
}
