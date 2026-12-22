import { supabase } from './supabase'

/** Signs in with a mobile number and password; our server finds the matching account. */
export async function signInWithMobile(mobile, password) {
  const tokens = await request('/api/login', { method: 'POST', body: { mobile, password } })
  const { error } = await supabase.auth.setSession(tokens)
  if (error) throw error
}

/** Emails a reset link to the member with this mobile number, if there is one. */
export function requestResetByMobile(mobile) {
  return request('/api/login?action=reset', { method: 'POST', body: { mobile } })
}

/**
 * Calls one of our server services in /api with the signed-in user's token.
 * Returns the JSON reply, or throws an Error carrying the server's message.
 */
export async function callApi(path, { method = 'GET', body } = {}) {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error('Your session expired. Sign in again.')

  return request(path, { method, body, token: session.access_token })
}

async function request(path, { method, body, token }) {
  const response = await fetch(path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })

  const text = await response.text()
  let json = {}
  try {
    json = text ? JSON.parse(text) : {}
  } catch {
    // Not JSON: the server crashed before it could explain.
  }

  if (!response.ok) {
    if (json.error || json.message) throw new Error(json.error || json.message)
    if (response.status === 404) throw new Error('This service is not available yet.')
    throw new Error(`Server error ${response.status}: ${text.split('\n')[0].slice(0, 120)}`)
  }
  return json
}
