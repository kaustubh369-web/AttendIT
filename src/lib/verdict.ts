import type { Rules } from '../types'
import type { Forecast } from './attendance'

export const pctText = (n: number | null) => (n === null ? '–' : `${Math.round(n * 10) / 10}%`)
export const classes = (n: number) => `${n} ${n === 1 ? 'class' : 'classes'}`
const marksText = (r: Rules) => (r.marks === 1 ? '1 mark' : `${r.marks} marks`)

/** One plain sentence on where the student stands. */
export function verdict(f: Forecast, r: Rules): string {
  if (f.total === 0) return 'There are no classes to count yet.'
  if (f.unmarked === 0) {
    if (f.level === 'debarred') return `The semester ended below ${r.debar}%, which means debarred.`
    return f.targetReachable ? `Semester done. You earned the ${marksText(r)}.` : `Semester done, short of the ${r.target}% needed for ${marksText(r)}.`
  }
  const debarLine = f.debarMissesLeft === 0 ? 'Miss one more and you are debarred.' : `Miss more than ${f.debarMissesLeft} and you are debarred.`
  switch (f.level) {
    case 'debarred': return `Even attending everything left gives ${pctText(f.best)}, which is under the ${r.debar}% debar limit. Talk to your department now.`
    case 'danger': return `You are under the ${r.debar}% debar limit right now. ${debarLine}`
    case 'lost': return `${r.target}% is out of reach, so the ${marksText(r)} are gone. ${debarLine}`
    case 'behind': return `You’re under ${r.target}% right now. Attend at least ${f.mustAttend} of the ${classes(f.unmarked)} left to get your ${marksText(r)}.`
    default:
      if (f.mustAttend === 0) return `The ${marksText(r)} are already yours, even if you miss the rest.`
      return f.canMiss === 0
        ? `Attend all ${classes(f.unmarked)} left to get your ${marksText(r)}.`
        : `You can miss ${f.canMiss} more and still get your ${marksText(r)}.`
  }
}

export const headline = (f: Forecast) => ({
  start: 'Fresh register', safe: 'You’re safe', behind: 'Catch-up time', lost: 'Marks are gone', danger: 'Debar zone', debarred: 'Debarred',
}[f.level])

const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)]
export const quip = {
  P: () => pick(['Present, sir!', 'Front bench energy.', 'Your parents would be proud.', 'Seat warmed, mark earned.', 'Attendance: secured.']),
  A: () => pick(['The bench missed you.', 'Hope the nap was worth it.', 'Your friend could not shout proxy in time.', 'The canteen says hi.', 'Noted. Sadly.']),
  S: () => pick(['Class off! Canteen on.', 'Free period unlocked.', 'The best kind of announcement.', 'No class, no loss.']),
}
