import { supabase } from './supabase'
import { parseLoginId } from './login-id'

// Must match the allowed values in supabase/migrations/0005_new_users_and_body_history.sql
export const PROGRAMS = ['3 Days Trial', '9 Days Trial', '1 Month UMS']

export const MEASURES = [
  { key: 'height_cm', label: 'Height', unit: 'cm', min: 50, max: 250, step: 0.1 },
  { key: 'weight_kg', label: 'Weight', unit: 'kg', min: 10, max: 400, step: 0.1 },
  { key: 'bmi', label: 'BMI', unit: '', calculated: true },
  { key: 'body_fat_pct', label: 'Body fat', unit: '%', min: 1, max: 80, step: 0.1 },
  { key: 'visceral_fat', label: 'Visceral fat', unit: '', min: 0, max: 60, step: 0.1 },
  { key: 'bmr_kcal', label: 'BMR', unit: 'kcal', min: 300, max: 6000, step: 1 },
  { key: 'body_age', label: 'Body age', unit: 'yrs', min: 5, max: 120, step: 1 },
  { key: 'tsf_pct', label: 'TSF', unit: '%', min: 0, max: 80, step: 0.1 },
  { key: 'muscle_pct', label: 'Muscle', unit: '%', min: 1, max: 80, step: 0.1 },
]
export const ENTERED_MEASURES = MEASURES.filter((m) => !m.calculated)

/** Today in the person's own time zone, as YYYY-MM-DD. */
export function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
export const formatDay = (day) => (day ? dateFormat.format(new Date(`${day}T00:00:00`)) : '—')

export function ageFrom(dob, on = today()) {
  if (!dob || dob > on) return null
  const [y, m, d] = dob.split('-').map(Number)
  const [ty, tm, td] = on.split('-').map(Number)
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0)
}

export function bmiFrom(heightCm, weightKg) {
  const h = Number(heightCm) / 100
  const w = Number(weightKg)
  return h > 0 && w > 0 ? Math.round((w / (h * h)) * 10) / 10 : null
}

/** Text boxes → numbers. Returns { reading, errors }; empty boxes become null. */
export function parseReading(values) {
  const reading = {}
  const errors = {}
  for (const m of ENTERED_MEASURES) {
    const text = String(values[m.key] ?? '').trim()
    const number = text === '' ? null : Number(text)
    if (number !== null && !(number >= m.min && number <= m.max)) {
      errors[m.key] = `Enter ${m.min} to ${m.max}.`
    } else if (number !== null && m.step === 1 && !Number.isInteger(number)) {
      errors[m.key] = 'Enter a whole number.'
    }
    reading[m.key] = number
  }
  return { reading, errors, empty: Object.values(reading).every((v) => v === null) }
}

export function validateDetails(values) {
  const errors = {}
  if (!values.full_name.trim()) errors.full_name = 'Name is required.'
  if (parseLoginId(values.mobile)?.type !== 'mobile') errors.mobile = 'Enter a 10-digit mobile number.'
  if (!values.acquisition_method) errors.acquisition_method = 'Choose how they came to you.'
  if (!values.booked_program) errors.booked_program = 'Choose a programme.'
  if (values.date_of_birth && (values.date_of_birth > today() || values.date_of_birth < '1900-01-01')) {
    errors.date_of_birth = 'Check the date of birth.'
  }
  if (!values.walked_in_on) errors.walked_in_on = 'Date is required.'
  else if (values.walked_in_on > today()) errors.walked_in_on = "This date can't be in the future."
  return errors
}

function explain(error) {
  const text = `${error.message ?? ''} ${error.details ?? ''}`
  if (['42P01', '42703', 'PGRST200', 'PGRST202', 'PGRST204', 'PGRST205'].includes(error.code)) {
    return 'This page needs a database update: run 0005_new_users_and_body_history.sql in Supabase, then refresh.'
  }
  if (text.includes('body_measurements_one_per_day')) {
    return 'There is already a reading for this date. Edit that one, or choose another date.'
  }
  if (text.includes('profiles_mobile')) return 'This mobile number already belongs to another member.'
  return error.message || 'Something went wrong. Please try again.'
}

async function run(query) {
  const { data, error } = await query
  if (error) throw new Error(explain(error))
  return data
}

const FIELDS =
  'id, full_name, mobile, role, referred_by_id, acquisition_method, profession, date_of_birth, walked_in_on, booked_program, created_at'
const HISTORY = 'body_measurements!body_measurements_profile_id_fkey'

/** Adds each person's referrer (name and role), where the signed-in person may see them. */
async function withReferrers(people) {
  const ids = [...new Set(people.map((p) => p.referred_by_id).filter(Boolean))]
  const rows = ids.length ? await run(supabase.from('profiles').select('id, full_name, role').in('id', ids)) : []
  const byId = new Map(rows.map((row) => [row.id, row]))
  return people.map((p) => ({ ...p, referrer: byId.get(p.referred_by_id) ?? null }))
}

/** Every New User the signed-in person may see, with their latest reading. */
export async function listNewUsers() {
  const people = await run(
    supabase
      .from('profiles')
      .select(`${FIELDS}, latest:${HISTORY}(measured_on, weight_kg, bmi)`)
      .eq('role', 'nu')
      .order('created_at', { ascending: false })
      .order('measured_on', { referencedTable: 'latest', ascending: false })
      .limit(1, { referencedTable: 'latest' }),
  )
  return withReferrers(people)
}

/** One New User with all readings, newest first. Null if not found or not visible. */
export async function getNewUser(id) {
  const person = await run(
    supabase
      .from('profiles')
      .select(`${FIELDS}, readings:${HISTORY}(*)`)
      .eq('id', id)
      .eq('role', 'nu')
      .order('measured_on', { referencedTable: 'readings', ascending: false })
      .maybeSingle(),
  )
  return person ? (await withReferrers([person]))[0] : null
}

const cleanDetails = (v) => ({
  full_name: v.full_name.trim(),
  mobile: v.mobile.trim(),
  acquisition_method: v.acquisition_method,
  profession: v.profession.trim() || null,
  date_of_birth: v.date_of_birth || null,
  walked_in_on: v.walked_in_on,
  booked_program: v.booked_program,
})

export const addNewUser = (details, reading) =>
  run(supabase.rpc('add_new_user', { p_profile: cleanDetails(details), p_measurement: reading }))

/** The database silently skips rows you may not change, so check that one came back. */
async function one(query, message) {
  const rows = await run(query)
  if (!rows?.length) throw new Error(message)
}
const NOT_ALLOWED = 'Nothing was changed: it may have been removed, or it is not yours to edit.'

export const updateNewUser = (id, details) =>
  one(supabase.from('profiles').update(cleanDetails(details)).eq('id', id).select('id'), NOT_ALLOWED)

export const deleteNewUser = (id) => run(supabase.rpc('delete_new_user', { target: id }))

export const saveReading = (profileId, readingId, values) =>
  one(
    readingId
      ? supabase.from('body_measurements').update(values).eq('id', readingId).select('id')
      : supabase.from('body_measurements').insert({ ...values, profile_id: profileId }).select('id'),
    NOT_ALLOWED,
  )

export const deleteReading = (id) =>
  one(supabase.from('body_measurements').delete().eq('id', id).select('id'), NOT_ALLOWED)
