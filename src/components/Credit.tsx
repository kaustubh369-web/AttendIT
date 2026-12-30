/** Who made AttendIT. The logo has near-white letters, so it always sits on a dark plate. */
export function Credit({ big }: { big?: boolean }) {
  return (
    <a className={big ? 'credit big' : 'credit'} href="https://www.instagram.com/devmadefun/" target="_blank" rel="noopener" aria-label="Made by DevMadeFun. Open @devmadefun on Instagram">
      <img src="./devmadefun.png" alt="" width="579" height="112" />
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5.5" /><circle cx="12" cy="12" r="4.2" /><circle cx="17.3" cy="6.7" r=".7" fill="currentColor" /></svg>
      {big && <span>@devmadefun</span>}
    </a>
  )
}
