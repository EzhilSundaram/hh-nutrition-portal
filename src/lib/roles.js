import { realEmail } from './login-id'

export const ROLE_LABELS = {
  super_admin: 'Super Admin',
  coach: 'Coach',
  associate: 'Associate',
  pu: 'PU',
  nu: 'NU',
}

export const CREATABLE_ROLES = [
  { value: 'coach', label: 'Coach' },
  { value: 'associate', label: 'Associate' },
  { value: 'pu', label: 'PU' },
  { value: 'nu', label: 'NU' },
]

export const REFERRER_ROLES = ['super_admin', 'coach', 'associate']

// Must match the allowed values in supabase/migrations/0001_core_tables.sql
export const ACQUISITION_METHODS = [
  'Invitation',
  'Afresh Party',
  'Wellness Camp',
  'Walk-In',
  'Referral',
  'Social Media / Other',
]

export const BUSINESS_INTERESTS = ['Yes', 'No', 'Maybe']

export const REFERENCE_STATUSES = [
  'New Lead',
  'Contacted',
  'Trial Scheduled',
  'Visited Club',
  'Converted',
  'Not Interested',
]

// Suggestions only; the fields accept any text.
export const PROFESSION_SUGGESTIONS = [
  'IT Professional',
  'Homemaker',
  'Student',
  'Business Owner',
  'Retired',
]

export const HEALTH_FOCUS_SUGGESTIONS = [
  'Weight Management',
  'Energy & Stamina',
  'Digestive Health',
  'General Fitness',
  'Lifestyle Habit Support',
]

export function displayName(profile, user) {
  const name = profile?.full_name?.trim()
  if (name) return name
  if (realEmail(user?.email)) return user.email
  return 'Member'
}
