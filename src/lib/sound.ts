import type { Mark } from '../types'

const files = import.meta.glob<string>('../sounds/**/*.{mp3,wav,ogg,m4a}', { eager: true, query: '?url', import: 'default' })
const names: Record<Mark, string> = { P: 'present', A: 'absent', S: 'suspended' }
/** Every sound of an action: `present.mp3`, then `present-2.mp3` and so on. */
export const soundsIn = (all: Record<string, string>, start: string) =>
  Object.entries(all).filter(([path]) => new RegExp(`^\\.\\./sounds/${start}(-\\d+)?\\.\\w+$`).test(path))
    .map(([, url]) => url)
/** The sounds were still too loud on an iPhone, which ignores a volume set by a web page, so iPhones have quieter files of their own. */
const iPhone = typeof navigator !== 'undefined' && /iPhone|iPod/.test(navigator.userAgent)
const custom = (m: Mark) => {
  const quiet = iPhone ? soundsIn(files, `iphone/${names[m]}`) : []
  return quiet.length ? quiet : soundsIn(files, names[m])
}

/**
 * Takes turns between the sounds of one action: a random one each time, never the same twice in a row, not even
 * after the app was closed. Only the next sound is loaded, ahead of time, so the tap is not late.
 */
export function rotate(urls: string[], key: string) {
  let pool = [...urls]
  let last: string | null = null
  try { last = localStorage.getItem(key) } catch { /* not saved */ }
  let next: { url: string; clip: HTMLAudioElement } | undefined
  const drop = (url: string) => {
    pool = pool.filter((u) => u !== url)
    if (next?.url === url) load()
  }
  function load() {
    const others = pool.filter((u) => u !== last)
    const from = others.length ? others : pool
    if (!from.length) { next = undefined; return }
    const url = from[Math.floor(Math.random() * from.length)]
    const clip = new Audio(url)
    clip.preload = 'auto'
    next = { url, clip }
    // A sound that cannot be loaded leaves the rotation until the app is opened again.
    clip.addEventListener('error', () => drop(url))
  }
  load()
  /** The sound for this tap, or nothing when none could be loaded. */
  return () => {
    const now = next
    if (!now) return undefined
    last = now.url
    try { localStorage.setItem(key, last) } catch { /* not saved */ }
    load()
    return now.clip
  }
}

const turns: Partial<Record<Mark, () => HTMLAudioElement | undefined>> = {}
if (typeof Audio !== 'undefined')
  for (const m of ['P', 'A', 'S'] as const) turns[m] = rotate(custom(m), `attendit:last-sound:${m}`)
let playing: HTMLAudioElement | undefined

const KEY = 'attendit:muted'
export const isMuted = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
export const setMuted = (v: boolean) => { try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* not saved */ } }

let ctx: AudioContext | undefined
let out: GainNode

function tone(freq: number, at: number, len: number, o: { type?: OscillatorType; gain?: number; to?: number; wobble?: number } = {}) {
  const t = ctx!.currentTime + at
  const osc = ctx!.createOscillator()
  const g = ctx!.createGain()
  osc.type = o.type ?? 'triangle'
  osc.frequency.setValueAtTime(freq, t)
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + len)
  if (o.wobble) {
    const lfo = ctx!.createOscillator()
    const depth = ctx!.createGain()
    lfo.frequency.value = 6
    depth.gain.value = o.wobble
    lfo.connect(depth).connect(osc.frequency)
    lfo.start(t); lfo.stop(t + len)
  }
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.3, t + 0.015)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  osc.connect(g).connect(out)
  osc.start(t); osc.stop(t + len + 0.02)
}

function noise(at: number, len: number, gain: number, freq: number, q = 1) {
  const t = ctx!.currentTime + at
  const buf = ctx!.createBuffer(1, Math.ceil(ctx!.sampleRate * len), ctx!.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2
  const src = ctx!.createBufferSource()
  const f = ctx!.createBiquadFilter()
  const g = ctx!.createGain()
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain
  src.connect(f).connect(g).connect(out)
  src.start(t)
}

/** The rubber stamp hitting paper. */
const thump = () => { tone(150, 0, 0.12, { type: 'sine', to: 50, gain: 0.7 }); noise(0, 0.05, 0.5, 900) }

const builtIn: Record<Mark, () => void> = {
  // A rising fanfare.
  P: () => { thump(); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.09 + i * 0.075, i === 3 ? 0.5 : 0.16)); tone(1319, 0.32, 0.45, { gain: 0.15 }) },
  // Sad trombone.
  A: () => { thump(); [311, 294, 277].forEach((f, i) => tone(f, 0.12 + i * 0.26, 0.26, { type: 'sawtooth', gain: 0.13 })); tone(262, 0.9, 0.85, { type: 'sawtooth', gain: 0.14, to: 220, wobble: 7 }) },
  // The school bell, then a little cheer.
  S: () => {
    thump()
    for (let i = 0; i < 7; i++) { tone(1568, 0.08 + i * 0.065, 0.12, { type: 'square', gain: 0.045 }); tone(2093, 0.11 + i * 0.065, 0.12, { type: 'square', gain: 0.035 }) }
    ;[659, 784, 988, 1319].forEach((f, i) => tone(f, 0.6 + i * 0.06, 0.4, { gain: 0.18 }))
    noise(0.6, 0.7, 0.18, 2400, 0.6)
  },
}

/** Must be called from a tap or click: browsers block sound otherwise. */
export function play(mark: Mark, evenIfMuted = false) {
  navigator.vibrate?.(mark === 'A' ? [40, 60, 120] : 25)
  if (isMuted() && !evenIfMuted) return
  // Quick taps replace the sound rather than piling up.
  playing?.pause()
  const clip = playing = turns[mark]?.()
  if (!clip) { playBuiltIn(mark); return }
  // A sound that turns out to be broken is replaced by the built-in one, unless the next tap has already come.
  clip.play().catch((e: unknown) => { if (clip === playing && (e as Error)?.name === 'NotSupportedError') playBuiltIn(mark) })
}

function playBuiltIn(mark: Mark) {
  try {
    if (!ctx) {
      ctx = new AudioContext()
      out = ctx.createGain()
      out.gain.value = 0.6
      out.connect(ctx.destination)
    }
    void ctx.resume()
    builtIn[mark]()
  } catch { /* no audio on this device */ }
}
