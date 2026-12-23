// Works out whether someone typed an email or a mobile number.
// Shared by the sign-in pages and the /api/login service.

/**
 * Returns { type: 'email', value } or { type: 'mobile', value: last 10 digits },
 * or null if it is neither.
 */
export function parseLoginId(input) {
  const text = String(input ?? '').trim()

  if (text.includes('@')) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? { type: 'email', value: text.toLowerCase() } : null
  }

  if (!/^\+?[\d\s().-]+$/.test(text)) return null
  // Accepts 98765 43210, 098765 43210, +91 98765 43210 and 0091 98765 43210.
  const match = text.replace(/\D/g, '').match(/^(?:0|91|0091)?(\d{10})$/)
  return match ? { type: 'mobile', value: match[1] } : null
}

export function loginIdError(input) {
  if (!String(input ?? '').trim()) return 'Enter your email or mobile number.'
  return parseLoginId(input) ? undefined : 'Enter a valid email or 10-digit mobile number.'
}

// Supabase needs an email for every login. People without one get this made-up
// address, which can never receive mail (".invalid" is reserved for that).
// They sign in with their mobile number and never see it.
const NO_EMAIL = '@no-email.invalid'
export const placeholderEmail = (id) => `${id}${NO_EMAIL}`
export const isPlaceholderEmail = (email) => String(email ?? '').toLowerCase().endsWith(NO_EMAIL)
/** The person's own email, or null if they have none. */
export const realEmail = (email) => (email && !isPlaceholderEmail(email) ? email : null)
