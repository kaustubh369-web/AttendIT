/**
 * The app is kept on the device so that it opens without a connection. A new version is fetched in
 * the background, but a page that is already open keeps running the old one until it reloads. This
 * does that reload when it can't interrupt anything. Stamps are on the device already by then.
 */
const CHECK_EVERY = 60_000

/** `touched`: tapped since the page was last opened or returned to. `form`: something may be half filled in. */
export function maySwitch(page: { signingIn: boolean; touched: boolean; hidden: boolean; form: boolean }) {
  if (page.signingIn) return false
  return !page.form && (page.hidden || !page.touched)
}

export function keepUpdated() {
  const sw = navigator.serviceWorker
  if (!sw) return
  // Google's answer is only in memory after this moment, so a reload would lose the sign-in.
  const signingIn = /[#&]id_token=/.test(location.hash)
  let old = sw.controller !== null
  let ready = false
  let touched = false
  let used = false
  let typed = false
  let checked = Date.now()
  const touch = () => { touched = used = true }
  addEventListener('pointerdown', touch, { capture: true, passive: true })
  addEventListener('keydown', touch, { capture: true })

  addEventListener('input', () => { typed = true }, { capture: true })

  // Setup and the timetable editor also change by taps alone. Other forms only by typing or choosing.
  const form = () => (used && document.querySelector('.setup, .editor') !== null)
    || (typed && document.querySelector('input, select, textarea') !== null)
  const reload = () => { ready = false; location.reload() }
  const trySwitch = () => {
    if (ready && maySwitch({ signingIn, touched, hidden: document.hidden, form: form() })) reload()
  }
  sw.addEventListener('controllerchange', () => {
    // The very first visit gets a controller too, but it already runs the newest version.
    if (old) { ready = true; trySwitch() }
    old = true
  })
  document.addEventListener('visibilitychange', () => {
    // Coming back to the app counts as opening it.
    if (!document.hidden) touched = false
    trySwitch()
    // Browsers only look for a new version when a page opens, and phones keep the app open for days.
    if (document.hidden || Date.now() - checked < CHECK_EVERY) return
    checked = Date.now()
    sw.getRegistration().then((r) => r?.update()).catch(() => { /* no connection: next time */ })
  })
  // A part of the old version that was not loaded yet is gone from the site.
  addEventListener('vite:preloadError', () => { if (ready && !signingIn) reload() })
}
