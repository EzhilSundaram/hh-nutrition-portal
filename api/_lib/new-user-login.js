import { isPlaceholderEmail, parseLoginId, placeholderEmail, realEmail } from '../../src/lib/login-id.js'
import { HttpError, mobileKey } from './members.js'

/** Super Admin: anyone. Coach: only New Users they referred directly. */
export function mayEnableLogin(caller, target) {
  if (caller.role === 'super_admin') return true
  return caller.role === 'coach' && target.role === 'nu' && target.referred_by_id === caller.id
}

/** The person (if the caller may manage their login) and their current login, if any. */
async function loadPerson(admin, caller, id) {
  const { data: target, error: targetErr } = await admin
    .from('profiles')
    .select('id, full_name, email, mobile, role, referred_by_id')
    .eq('id', id)
    .maybeSingle()
  if (targetErr) throw new HttpError(500, `Could not load this person: ${targetErr.message}`)
  // Same reply for "not found" and "not yours", so ids can't be probed.
  if (!target || !mayEnableLogin(caller, target)) {
    throw new HttpError(403, 'You can only enable a login for New Users you referred directly.')
  }
  const { data: found, error: findErr } = await admin.auth.admin.getUserById(id)
  if (findErr && findErr.status !== 404) throw new HttpError(500, `Could not check their login: ${findErr.message}`)
  return { target, existing: found?.user ?? null }
}

/**
 * Creates the login with the same id as the profile, then runs `finish` (e.g. send the invite).
 * If anything fails, it is undone, so no half-made login is left behind.
 */
async function createLogin(admin, target, existing, attributes, finish) {
  const { id } = target
  if (existing) {
    const { error } = await admin.auth.admin.deleteUser(id)
    if (error) throw new HttpError(400, `Could not replace the old login: ${error.message}`)
  }
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    id,
    ...attributes,
    user_metadata: { full_name: target.full_name, role: target.role },
  })
  if (createErr) {
    if (existing) await admin.from('profiles').update({ email: null }).eq('id', id)
    throw new HttpError(400, `Could not create the login: ${createErr.message}`)
  }

  let problem = created.user.id === id ? null : 'the login did not match this person'
  if (!problem) {
    const { error } = await admin.from('profiles').update({ email: attributes.email }).eq('id', id)
    problem = error?.message
  }
  if (!problem && finish) {
    const { error } = await finish()
    problem = error?.message
  }
  if (problem) {
    await admin.auth.admin.deleteUser(created.user.id)
    await admin.from('profiles').update({ email: null }).eq('id', id)
    throw new HttpError(400, `The login was not enabled: ${problem}`)
  }
}

/**
 * For people without an email: the Coach or Super Admin sets the password, and the person
 * signs in with their mobile number. Used again, it changes a forgotten password.
 * Never for someone who has joined with their own email: they reset it themselves.
 */
export async function setLoginPassword(admin, caller, id, password) {
  const { target, existing } = await loadPerson(admin, caller, id)
  if (typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'Use at least 8 characters.')
  if (mobileKey(target.mobile).length !== 10) throw new HttpError(400, 'Save their 10-digit mobile number first. They sign in with it.')

  if (existing && isPlaceholderEmail(existing.email)) {
    const { error } = await admin.auth.admin.updateUserById(id, { password })
    if (error) throw new HttpError(400, `Could not change the password: ${error.message}`)
    return `New password set for ${target.full_name}. They sign in with mobile ${target.mobile}.`
  }
  if (existing?.email_confirmed_at) {
    throw new HttpError(400, `${target.full_name} signs in with their own email, so only they can choose the password. Send them an email link instead.`)
  }
  await createLogin(admin, target, existing, { email: placeholderEmail(id), password, email_confirm: true })
  return `Login enabled for ${target.full_name}. They sign in with mobile ${target.mobile} and the password you set.`
}

/**
 * Gives a person added without a login their own portal login, and emails them a link to set a password.
 * The login gets the same id as their profile, so their body history stays theirs.
 * Used again, it re-sends the invite (or a password link once they've joined).
 * An email typed wrongly can be replaced until the invite is accepted. Someone who had no
 * email can move to one: their old password stops working and they choose a new one.
 */
export async function enableLogin(admin, caller, id, emailInput, siteUrl) {
  const { target, existing } = await loadPerson(admin, caller, id)

  const typed = String(emailInput ?? '').trim()
  const parsed = typed ? parseLoginId(typed) : null
  if (typed && (parsed?.type !== 'email' || isPlaceholderEmail(typed))) throw new HttpError(400, 'Enter a valid email address.')
  const email = parsed?.value ?? realEmail(existing?.email)
  if (!email) throw new HttpError(400, 'Enter their email address.')
  const sameEmail = existing?.email?.toLowerCase() === email.toLowerCase()

  if (existing?.email_confirmed_at && !isPlaceholderEmail(existing.email)) {
    if (!sameEmail) throw new HttpError(400, `${target.full_name} already signs in with ${existing.email}.`)
    const { error } = await admin.auth.resetPasswordForEmail(existing.email, {
      redirectTo: `${siteUrl}/set-password?reset=1`,
    })
    if (error) throw new HttpError(400, `Could not send the link: ${error.message}`)
    return `${target.full_name} has already joined, so a link to choose a new password was sent to ${existing.email}.`
  }

  const invite = () => admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${siteUrl}/set-password` })

  if (existing && sameEmail) {
    const { error } = await invite()
    if (error) throw new HttpError(400, `Could not re-send the invite: ${error.message}`)
    return `A fresh invite was sent to ${target.full_name} (${email}).`
  }

  const { data: taken, error: takenErr } = await admin.from('profiles').select('id').eq('email', email).neq('id', id).limit(1)
  if (takenErr) throw new HttpError(500, `Could not check the email: ${takenErr.message}`)
  if (taken.length) throw new HttpError(400, 'Another member already uses this email.')

  await createLogin(admin, target, existing, { email }, invite)
  return `Login enabled for ${target.full_name}. An email to choose a password was sent to ${email}.`
}
