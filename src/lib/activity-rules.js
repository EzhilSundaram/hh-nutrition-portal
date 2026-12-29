import { ENTERED_MEASURES } from './measures.js'

const ALL = ENTERED_MEASURES.map((m) => m.key)

// Must match the allowed values in supabase/migrations/0012_activities.sql
export const ACTIVITY_KINDS = [
  { value: 'Standup Invite', asks: 'Name and phone', measures: [] },
  { value: 'Walk and Talk', asks: 'Name and phone', measures: [] },
  { value: 'Umbrella', asks: 'Name, phone, height and weight', measures: ['height_cm', 'weight_kg'] },
  { value: 'Camp', asks: 'Name, phone and all body parameters', measures: ALL },
  { value: 'Afresh/Shake Party', asks: 'Name, phone and all body parameters', measures: ALL, party: true },
]
export const kindOf = (value) => ACTIVITY_KINDS.find((k) => k.value === value) ?? ACTIVITY_KINDS[0]

/** The parameter boxes to show: what this activity asks for, plus anything already saved. */
export function measuresFor(kind, contact) {
  const asked = kindOf(kind).measures
  return ENTERED_MEASURES.filter((m) => asked.includes(m.key) || contact?.[m.key] != null)
}
export const hasMeasures = (contact) => ENTERED_MEASURES.some((m) => contact[m.key] != null)

const CLOSED = ['Converted', 'Not Interested']
export const isOpen = (contact) => !CLOSED.includes(contact.status)

/** 'due' (today or earlier), 'upcoming', 'undated', or 'closed'. */
export function followUpState(contact, today) {
  if (!isOpen(contact)) return 'closed'
  if (!contact.next_follow_up_date) return 'undated'
  return contact.next_follow_up_date <= today ? 'due' : 'upcoming'
}
