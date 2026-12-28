import { callApi } from './api'
import { supabase } from './supabase'
import { parseLoginId } from './login-id'
import { ENTERED_MEASURES } from './measures'

export { ENTERED_MEASURES, MEASURES, PROGRAMS } from './measures'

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
    return 'This page needs a database update: run 0008_hh_id_and_self_entry.sql in Supabase, then refresh.'
  }
  if (text.includes('body_measurements_one_per_day')) {
    return 'There is already a reading for this date. Edit that one, or choose another date.'
  }
  if (text.includes('profiles_hh_id_unique')) return 'This HH ID already belongs to another member.'
  if (text.includes('profiles_mobile')) return 'This mobile number already belongs to another member.'
  return error.message || 'Something went wrong. Please try again.'
}

async function run(query) {
  const { data, error } = await query
  if (error) throw new Error(explain(error))
  return data
}

const FIELDS =
  'id, full_name, email, mobile, role, referred_by_id, acquisition_method, profession, date_of_birth, walked_in_on, booked_program, counselled_by_id, counsellor_recommendation, hh_id, health_condition, created_at'
const HISTORY = 'body_measurements!body_measurements_profile_id_fkey'

/** Adds each person's referrer (name and role), where the signed-in person may see them. */
async function withReferrers(people) {
  const ids = [...new Set(people.map((p) => p.referred_by_id).filter(Boolean))]
  const rows = ids.length ? await run(supabase.from('profiles').select('id, full_name, role').in('id', ids)) : []
  const byId = new Map(rows.map((row) => [row.id, row]))
  return people.map((p) => ({ ...p, referrer: byId.get(p.referred_by_id) ?? null }))
}

/** Everyone the signed-in person may see (or only one role), with their latest reading. */
export async function listPeople(role) {
  let query = supabase
    .from('profiles')
    .select(`${FIELDS}, latest:${HISTORY}(measured_on, weight_kg, bmi)`)
    .order('created_at', { ascending: false })
    .order('measured_on', { referencedTable: 'latest', ascending: false })
    .limit(1, { referencedTable: 'latest' })
  if (role) query = query.eq('role', role)
  return withReferrers(await run(query))
}
export const listNewUsers = () => listPeople('nu')

/** One person with all readings (newest first) and their notes. Null if not found or not visible. */
export async function getPerson(id) {
  const [person, contacts, canRecord] = await Promise.all([
    run(
      supabase
        .from('profiles')
        .select(`${FIELDS}, readings:${HISTORY}(*, notes:body_notes(*))`)
        .eq('id', id)
        .order('measured_on', { referencedTable: 'readings', ascending: false })
        .maybeSingle(),
    ),
    run(supabase.rpc('person_contacts', { target: id })),
    run(supabase.rpc('can_record_body', { target: id })),
  ])
  if (!person) return null
  for (const r of person.readings) r.notes.sort((a, b) => a.created_at.localeCompare(b.created_at))
  return { ...person, ...contacts?.[0], can_record: canRecord === true }
}

/** Days since the last reading, or null if there is none. Readings are taken weekly. */
export function daysSince(day, on = today()) {
  return day ? Math.round((Date.parse(on) - Date.parse(day)) / 86_400_000) : null
}
export const isDue = (latest) => !latest || daysSince(latest.measured_on) >= 7

const cleanDetails = (v) => ({
  full_name: v.full_name.trim(),
  mobile: v.mobile.trim(),
  acquisition_method: v.acquisition_method,
  profession: v.profession.trim() || null,
  date_of_birth: v.date_of_birth || null,
  walked_in_on: v.walked_in_on,
  booked_program: v.booked_program,
  counselled_by_id: v.counselled_by_id || null,
  counsellor_recommendation: v.counsellor_recommendation.trim() || null,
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

/** Coaches, Associates and Super Admins who can be chosen as the counsellor. */
export const listCounsellors = () => run(supabase.rpc('counsellor_choices'))

export const saveCounselling = (id, counsellorId, recommendation) =>
  run(supabase.rpc('save_counselling', { target: id, p_counsellor: counsellorId || null, p_recommendation: recommendation }))

export const saveNote = (readingId, noteId, note) =>
  one(
    noteId
      ? supabase.from('body_notes').update({ note }).eq('id', noteId).select('id')
      : supabase.from('body_notes').insert({ measurement_id: readingId, note }).select('id'),
    NOT_ALLOWED,
  )

export const deleteNote = (id) => one(supabase.from('body_notes').delete().eq('id', id).select('id'), NOT_ALLOWED)

/** Creates their login, or re-sends the email if they already have one. */
export const enableLogin = (id, email) => callApi('/api/new-user-login', { method: 'POST', body: { id, email } })
/** For people without an email: sets the password they use with their mobile number. */
export const setLoginPassword = (id, password) => callApi('/api/new-user-login', { method: 'POST', body: { id, password } })

export const saveHhId = (id, hhId) => run(supabase.rpc('save_hh_id', { target: id, p_hh_id: hhId }))

/** What members may change about themselves. */
export const updateOwnDetails = (id, v) =>
  one(
    supabase
      .from('profiles')
      .update({
        full_name: v.full_name.trim(),
        profession: v.profession.trim() || null,
        date_of_birth: v.date_of_birth || null,
        health_condition: v.health_condition.trim() || null,
      })
      .eq('id', id)
      .select('id'),
    NOT_ALLOWED,
  )
