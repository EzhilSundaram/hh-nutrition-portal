import { supabase } from './supabase'
import { ENTERED_MEASURES } from './measures'

async function run(query) {
  const { data, error } = await query
  if (error) {
    if (['42P01', '42703', 'PGRST200', 'PGRST202', 'PGRST204', 'PGRST205'].includes(error.code)) {
      throw new Error('Activities need a database update: run 0012_activities.sql in Supabase, then refresh.')
    }
    if (error.code === '23503') throw new Error('This activity still has contacts. Delete them first, or keep the activity.')
    if (error.code === '23505') throw new Error('This number is already registered.')
    throw new Error(error.message || 'Something went wrong. Please try again.')
  }
  return data
}
/** The database silently skips rows you may not change, so check that one came back. */
async function one(query) {
  const rows = await run(query)
  if (!rows?.length) throw new Error('Nothing was changed: it may have been removed, or it is not yours to edit.')
  return rows[0]
}

// Coach names come from the activity itself: coaches in different teams can't read each other's profiles.
const ACTIVITY = 'id, kind, held_on, place, host_id, host_name, created_by_id, team:activity_coaches(coach_id, coach_name)'
const CONTACT = `id, full_name, mobile, acquisition_method, status, next_follow_up_date, logged_by_id, activity_id, created_at, bmi,
  ${ENTERED_MEASURES.map((m) => m.key).join(', ')},
  logger:profiles!prospects_logged_by_id_fkey(full_name),
  member:profiles!profiles_prospect_id_fkey(id),
  calls:follow_ups(id, note, status_after, next_follow_up_date, created_at, author:profiles!follow_ups_author_id_fkey(full_name))`

export const listActivities = () =>
  run(
    supabase
      .from('activities')
      .select(`${ACTIVITY}, contacts:prospects(status)`)
      .order('held_on', { ascending: false })
      .order('created_at', { ascending: false }),
  )

const newestCallFirst = (rows) => {
  for (const c of rows) c.calls.sort((a, b) => b.created_at.localeCompare(a.created_at))
  return rows
}

/** One activity with its contacts, or null if not found or not visible. */
export async function getActivity(id) {
  const [activity, contacts] = await Promise.all([
    run(supabase.from('activities').select(ACTIVITY).eq('id', id).maybeSingle()),
    run(supabase.from('prospects').select(CONTACT).eq('activity_id', id).order('created_at', { ascending: false })),
  ])
  return activity && { ...activity, contacts: newestCallFirst(contacts).map((c) => ({ ...c, activity })) }
}

/** Every contact the signed-in person can see, with the activity they came from. */
export const listContacts = async () =>
  newestCallFirst(
    await run(supabase.from('prospects').select(`${CONTACT}, activity:activities(${ACTIVITY})`).order('created_at', { ascending: false })),
  )

/** Saves the activity and who shared it. Returns its id. */
export const saveActivity = (id, details, coachIds) => run(supabase.rpc('save_activity', { p_id: id ?? null, p: details, p_coaches: coachIds }))
export const deleteActivity = (id) => one(supabase.from('activities').delete().eq('id', id).select('id'))

export const saveContact = (id, activityId, values) => run(supabase.rpc('save_contact', { p_id: id ?? null, p_activity: activityId, p: values }))
export const deleteContact = (id) => one(supabase.from('prospects').delete().eq('id', id).select('id'))

/** Hands a contact to another coach at the same activity, who then calls them. */
export const giveContact = (id, coachId) => run(supabase.rpc('give_contact', { p_id: id, p_coach: coachId }))

/** Logs a call. An empty status keeps the one they have. */
export const logCall = (contactId, { note, status, next }) =>
  run(
    supabase.from('follow_ups').insert({
      prospect_id: contactId,
      note: note.trim() || 'Called',
      status_after: status || null,
      next_follow_up_date: status === 'Not Interested' ? null : next || null,
    }),
  )
