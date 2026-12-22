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
