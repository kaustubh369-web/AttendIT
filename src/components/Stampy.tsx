import type { Level } from '../lib/attendance'

export type Mood = 'happy' | 'okay' | 'worried' | 'panic'
export const moodFor: Record<Level, Mood> = {
  start: 'happy', safe: 'happy', behind: 'okay', lost: 'worried', danger: 'panic', debarred: 'panic',
}

const mouths: Record<Mood, string> = {
  happy: 'M44 66 Q60 84 76 66 Z', okay: 'M48 71 L72 71', worried: 'M47 75 Q60 64 73 75', panic: 'M52 74 a8 7 0 1 0 16 0 a8 7 0 1 0 -16 0',
}

/** The mascot: a rubber stamp whose face follows the student's attendance. */
export function Stampy({ mood, size = 96 }: { mood: Mood; size?: number }) {
  return (
    <svg className={`stampy ${mood}`} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <path d="M47 34 V22 a13 13 0 0 1 26 0 V34 Z" fill="#ffd92e" />
      <path d="M32 40 Q34 30 46 30 H74 Q86 30 88 40 L93 90 H27 Z" fill="#ffd92e" />
      <rect x="18" y="88" width="84" height="13" rx="4" fill="#17132e" />
      <rect x="23" y="101" width="74" height="8" rx="2" fill="#ec4a3f" />
      <g fill="#17132e">
        <ellipse cx="48" cy="53" rx="4.5" ry={mood === 'panic' ? 7 : 5.5} />
        <ellipse cx="72" cy="53" rx="4.5" ry={mood === 'panic' ? 7 : 5.5} />
        <path d={mouths[mood]} stroke="#17132e" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill={mood === 'happy' || mood === 'panic' ? '#17132e' : 'none'} />
      </g>
      {(mood === 'worried' || mood === 'panic') && <path className="sweat" d="M90 40 q7 10 0 14 q-7 -4 0 -14" fill="#8fd0ff" />}
    </svg>
  )
}
