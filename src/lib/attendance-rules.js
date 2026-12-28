/** Weight box → { weight, error }. An empty box is fine: weight is optional at the club. */
export function parseWeight(text) {
  const clean = String(text ?? '').trim().replace(',', '.')
  if (!clean) return { weight: null }
  const n = Number(clean)
  if (!(n >= 10 && n <= 400)) return { weight: null, error: 'Enter a weight from 10 to 400 kg.' }
  return { weight: Math.round(n * 10) / 10 }
}

/** "−0.4 kg", "+1.2 kg" or "No change"; null if either weight is missing. */
export function weightChange(now, before) {
  if (now == null || before == null) return null
  const diff = Math.round((now - before) * 10) / 10
  if (diff === 0) return 'No change'
  return `${diff > 0 ? '+' : '−'}${Math.abs(diff)} kg`
}

/** Trial progress for a New User, e.g. "Visit 4 of 9". Null when not on a counted trial. */
export function trialProgress(role, program, visits) {
  const days = role === 'nu' ? Number(/^(\d+) Days/.exec(program ?? '')?.[1]) : NaN
  if (!days || !visits) return null
  return visits < days ? `Visit ${visits} of ${days}` : visits === days ? `Trial complete: ${days} visits` : `${visits} visits (${days}-day trial over)`
}

/** YYYY-MM-DD moved by whole days, without time-zone surprises. */
export function shiftDay(day, by) {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + by)
  return d.toISOString().slice(0, 10)
}
