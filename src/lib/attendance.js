import { supabase } from './supabase'

export { parseWeight, shiftDay, trialProgress, weightChange } from './attendance-rules'

async function run(query) {
  const { data, error } = await query
  if (error) {
    if (['42P01', '42703', 'PGRST202', 'PGRST204', 'PGRST205'].includes(error.code)) {
      throw new Error('Attendance needs a database update: run 0010_attendance.sql in Supabase, then refresh.')
    }
    throw new Error(error.message || 'Something went wrong. Please try again.')
  }
  return data
}

/** Everyone the signed-in person can see, with their mark for the day. Recent visitors first. */
export async function getSheet(day) {
  const rows = await run(supabase.rpc('attendance_sheet', { p_day: day }))
  return rows.sort(
    (a, b) => (b.last_visit ?? '').localeCompare(a.last_visit ?? '') || (a.full_name ?? '').localeCompare(b.full_name ?? ''),
  )
}

/** place: 'club', 'home', or null to remove the mark. */
export const markAttendance = (id, day, place, weight) =>
  run(supabase.rpc('mark_attendance', { target: id, p_day: day, p_place: place, p_weight: weight }))

/** One person's days, newest first. */
export const getAttendance = (id) =>
  run(supabase.from('daily_checkins').select('day, place, weight_kg, marked_by_name').eq('profile_id', id).order('day', { ascending: false }))
