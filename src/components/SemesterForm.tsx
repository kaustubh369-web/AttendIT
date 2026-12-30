import type { Rules, Semester } from '../types'

export function semesterProblem(s: Semester) {
  if (!s.start || !s.end) return 'Choose both dates.'
  if (s.end <= s.start) return 'The last class day must be after the first.'
  if (new Date(s.end).getTime() - new Date(s.start).getTime() > 366 * 864e5) return 'A semester can be up to one year long.'
  return ''
}
export function rulesProblem(r: Rules) {
  if (!(r.target > 0 && r.target <= 100)) return 'The attendance for full marks must be between 1 and 100%.'
  if (!(r.debar >= 0 && r.debar < r.target)) return 'The debar limit must be lower than the attendance for full marks.'
  if (!(r.marks >= 0 && r.marks <= 100)) return 'Attendance marks must be between 0 and 100.'
  return ''
}

export function SemesterFields({ value, onChange }: { value: Semester; onChange: (s: Semester) => void }) {
  return (
    <div className="fields">
      <label className="field">First day of classes<input type="date" value={value.start} onChange={(e) => onChange({ ...value, start: e.target.value })} /></label>
      <label className="field">Last day of classes before exams<input type="date" value={value.end} onChange={(e) => onChange({ ...value, end: e.target.value })} /></label>
    </div>
  )
}

export function RulesFields({ value, onChange }: { value: Rules; onChange: (r: Rules) => void }) {
  const num = (k: keyof Rules, label: string, unit: string) => (
    <label className="field">{label}
      <span className="unit"><input type="number" inputMode="decimal" min={0} max={100} value={Number.isFinite(value[k]) ? value[k] : ''} onChange={(e) => onChange({ ...value, [k]: e.target.valueAsNumber })} />{unit}</span>
    </label>
  )
  return (
    <div className="fields">
      {num('target', 'Attendance that earns the marks', '%')}
      {num('marks', 'Marks you get for it', 'marks')}
      {num('debar', 'Debarred below', '%')}
    </div>
  )
}
