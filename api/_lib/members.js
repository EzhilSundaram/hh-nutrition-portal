// Member-list rules shared by the /api/members service.
// Pure functions only (no database calls), so they can be tested on their own.
// Files in api/_lib are helpers, not web addresses (Vercel skips names starting with _).

export const EDITABLE_ROLES = ['coach', 'associate', 'pu', 'nu']
export const ACQUISITION_METHODS = [
  'Invitation',
  'Afresh Party',
  'Wellness Camp',
  'Walk-In',
  'Referral',
  'Social Media / Other',
]
export const BUSINESS_INTERESTS = ['Yes', 'No', 'Maybe']

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

/** Last 10 digits, so "+91 98765 43210" and "9876543210" match. */
export function mobileKey(mobile) {
  return String(mobile ?? '').replace(/\D/g, '').slice(-10)
}

/**
 * invited    – invite sent, not accepted yet
 * active     – has signed in at least once
 * not_signed_in – login confirmed (e.g. made in the dashboard) but never used
 * no_login   – profile without a login
 * no_profile – login without a profile (left over from a failed invite)
 */
export function memberStatus(authUser, profile) {
  if (!authUser) return 'no_login'
  if (!profile) return 'no_profile'
  if (!authUser.email_confirmed_at) return 'invited'
  if (!authUser.last_sign_in_at) return 'not_signed_in'
  return 'active'
}

/** One row per person: every profile, plus logins that have no profile. */
export function buildMemberList(authUsers, profiles) {
  const authById = new Map(authUsers.map((u) => [u.id, u]))
  const profileById = new Map(profiles.map((p) => [p.id, p]))
  const referralCounts = new Map()
  for (const p of profiles) {
    if (p.referred_by_id) referralCounts.set(p.referred_by_id, (referralCounts.get(p.referred_by_id) ?? 0) + 1)
  }

  const rows = profiles.map((p) => {
    const auth = authById.get(p.id)
    const referrer = p.referred_by_id ? profileById.get(p.referred_by_id) : null
    return {
      id: p.id,
      full_name: p.full_name,
      email: p.email ?? auth?.email ?? null,
      mobile: p.mobile,
      role: p.role,
      referred_by_id: p.referred_by_id,
      referrer: referrer ? { id: referrer.id, full_name: referrer.full_name, role: referrer.role } : null,
      acquisition_method: p.acquisition_method,
      profession: p.profession,
      health_condition: p.health_condition,
      business_interest: p.business_interest,
      hh_id: p.hh_id,
      referral_count: referralCounts.get(p.id) ?? 0,
      status: memberStatus(auth, p),
      invited_at: auth?.invited_at ?? null,
      last_sign_in_at: auth?.last_sign_in_at ?? null,
      created_at: p.created_at ?? auth?.created_at ?? null,
    }
  })

  for (const u of authUsers) {
    if (profileById.has(u.id)) continue
    rows.push({
      id: u.id,
      full_name: u.user_metadata?.full_name ?? null,
      email: u.email,
      mobile: null,
      role: null,
      referred_by_id: null,
      referrer: null,
      acquisition_method: null,
      profession: null,
      health_condition: null,
      business_interest: null,
      hh_id: null,
      referral_count: 0,
      status: 'no_profile',
      invited_at: u.invited_at ?? null,
      last_sign_in_at: u.last_sign_in_at ?? null,
      created_at: u.created_at ?? null,
    })
  }

  return rows.sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))
}

/** Would making `referrerId` the referrer of `targetId` create a loop (A → B → A)? */
export function wouldCreateLoop(targetId, referrerId, profiles) {
  const byId = new Map(profiles.map((p) => [p.id, p]))
  let current = referrerId
  const seen = new Set()
  while (current && !seen.has(current)) {
    if (current === targetId) return true
    seen.add(current)
    current = byId.get(current)?.referred_by_id ?? null
  }
  return false
}

const clean = (value) => {
  const text = String(value ?? '').trim()
  return text === '' ? null : text
}

/** Checks an edit and returns only the fields that may be saved. Throws HttpError if invalid. */
export function validateMemberUpdate(input, target, profiles) {
  if (!target) throw new HttpError(404, 'That member no longer exists.')

  const full_name = clean(input.full_name)
  if (!full_name) throw new HttpError(400, 'Full name is required.')

  const mobile = clean(input.mobile)
  if (!mobile || mobileKey(mobile).length !== 10) throw new HttpError(400, 'Enter a 10-digit mobile number.')
  const sameMobile = profiles.find((p) => p.id !== target.id && p.mobile && mobileKey(p.mobile) === mobileKey(mobile))
  if (sameMobile) throw new HttpError(400, `Mobile ${mobile} already belongs to ${sameMobile.full_name}.`)

  let role = target.role
  if (target.role === 'super_admin') {
    if (input.role && input.role !== 'super_admin') {
      throw new HttpError(400, 'A Super Admin role can only be changed in Supabase.')
    }
  } else {
    if (!EDITABLE_ROLES.includes(input.role)) throw new HttpError(400, 'Choose a valid role.')
    role = input.role
  }

  const referred_by_id = clean(input.referred_by_id)
  if (referred_by_id) {
    if (referred_by_id === target.id) throw new HttpError(400, 'A member cannot refer themselves.')
    const referrer = profiles.find((p) => p.id === referred_by_id)
    if (!referrer) throw new HttpError(400, 'The chosen referrer no longer exists.')
    if (!['super_admin', 'coach', 'associate'].includes(referrer.role)) {
      throw new HttpError(400, 'The referrer must be a Super Admin, Coach or Associate.')
    }
    if (wouldCreateLoop(target.id, referred_by_id, profiles)) {
      throw new HttpError(400, `${referrer.full_name} is in ${target.full_name}'s own team, so can't be their referrer.`)
    }
  }

  const acquisition_method = clean(input.acquisition_method)
  if (acquisition_method && !ACQUISITION_METHODS.includes(acquisition_method)) {
    throw new HttpError(400, 'Choose a valid acquisition method.')
  }
  const business_interest = clean(input.business_interest)
  if (business_interest && !BUSINESS_INTERESTS.includes(business_interest)) {
    throw new HttpError(400, 'Business interest must be Yes, No or Maybe.')
  }

  // Left alone if the page didn't send it (e.g. an older page still open).
  const changes = {}
  if (input.hh_id !== undefined) {
    changes.hh_id = String(input.hh_id ?? '').replace(/\s/g, '').toUpperCase() || null
    if (changes.hh_id?.length > 40) throw new HttpError(400, 'The HH ID is too long.')
    const owner = changes.hh_id && profiles.find((p) => p.id !== target.id && p.hh_id === changes.hh_id)
    if (owner) throw new HttpError(400, `HH ID ${changes.hh_id} already belongs to ${owner.full_name}.`)
  }

  return {
    ...changes,
    full_name,
    mobile,
    role,
    referred_by_id,
    acquisition_method,
    business_interest,
    profession: clean(input.profession),
    health_condition: clean(input.health_condition),
  }
}
