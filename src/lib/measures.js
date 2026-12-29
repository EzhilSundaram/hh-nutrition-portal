// Shared by the New User screens and the Tamil voice filling.
// Must match the allowed values in supabase/migrations/0005_new_users_and_body_history.sql
export const PROGRAMS = ['3 Days Trial', '9 Days Trial', '1 Month UMS']

export const MEASURES = [
  { key: 'height_cm', label: 'Height', ta: 'உயரம்', unit: 'cm', min: 50, max: 250, step: 0.1 },
  { key: 'weight_kg', label: 'Weight', ta: 'எடை', unit: 'kg', min: 10, max: 400, step: 0.1 },
  { key: 'bmi', label: 'BMI', unit: '', calculated: true },
  { key: 'body_fat_pct', label: 'Body fat', ta: 'உடல் கொழுப்பு', unit: '%', min: 1, max: 80, step: 0.1 },
  { key: 'visceral_fat', label: 'Visceral fat', ta: 'உள்ளுறுப்பு கொழுப்பு', unit: '', min: 0, max: 60, step: 0.1 },
  { key: 'bmr_kcal', label: 'BMR', ta: 'பி.எம்.ஆர்', unit: 'kcal', min: 300, max: 6000, step: 1 },
  { key: 'body_age', label: 'Body age', ta: 'உடல் வயது', unit: 'yrs', min: 5, max: 120, step: 1 },
  { key: 'tsf_pct', label: 'TSF', ta: 'டி.எஸ்.எஃப்', unit: '%', min: 0, max: 80, step: 0.1 },
  { key: 'muscle_pct', label: 'Muscle', ta: 'தசை', unit: '%', min: 1, max: 80, step: 0.1 },
]
export const ENTERED_MEASURES = MEASURES.filter((m) => !m.calculated)

/** Difference from an earlier value, e.g. "+1.2" or "−2", or null if either is missing. */
export function change(now, before) {
  if (now == null || before == null) return null
  const diff = Math.round((now - before) * 10) / 10
  if (diff === 0) return 'No change'
  return `${diff > 0 ? '+' : '−'}${Math.abs(diff)}`
}

/** First and latest recorded value of each measure (readings newest first), even if some readings skipped it. */
export function summarise(readings) {
  return MEASURES.map((m) => {
    const taken = readings.filter((r) => r[m.key] != null)
    return { ...m, latest: taken[0]?.[m.key], first: taken.at(-1)?.[m.key], count: taken.length }
  }).filter((m) => m.count > 0)
}
