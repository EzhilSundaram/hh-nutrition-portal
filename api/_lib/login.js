import { HttpError, mobileKey } from './members.js'

export const BAD_LOGIN = 'Incorrect email/mobile number or password.'

/**
 * Finds the login email for a 10-digit mobile number, or null.
 * If two members somehow share a number, nobody is matched: we never guess.
 */
export async function findEmailByMobile(admin, mobile) {
  // "%9%8%7…%" finds the digits however the number was typed; mobileKey then checks exactly.
  const { data, error } = await admin
    .from('profiles')
    .select('id, mobile')
    .ilike('mobile', `%${mobile.split('').join('%')}%`)
  if (error) throw new HttpError(500, 'Could not check the mobile number. Please try again.')

  const matches = data.filter((p) => mobileKey(p.mobile) === mobile)
  if (matches.length !== 1) return null

  const { data: found, error: userError } = await admin.auth.admin.getUserById(matches[0].id)
  if (userError && userError.status !== 404) {
    throw new HttpError(500, 'Could not check the mobile number. Please try again.')
  }
  return found?.user?.email ?? null
}

/** Signs in with mobile + password. Gives the same error for an unknown number as for a wrong password. */
export async function signInWithMobile(admin, publicClient, mobile, password) {
  const email = await findEmailByMobile(admin, mobile)
  // Unknown numbers still make a (failing) sign-in attempt, so response time doesn't give them away.
  const { data, error } = await publicClient.auth.signInWithPassword({
    email: email ?? 'unknown-mobile@invalid.example',
    password,
  })
  if (error?.status === 429) throw new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.')
  if (error && (!error.status || error.status >= 500)) {
    throw new HttpError(502, 'Could not reach the sign-in service. Please try again.')
  }
  if (error || !email || !data?.session) throw new HttpError(401, BAD_LOGIN)
  return { access_token: data.session.access_token, refresh_token: data.session.refresh_token }
}
