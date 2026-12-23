import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { realEmail } from '../src/lib/login-id.js'
import { HttpError } from './_lib/members.js'
import { setLoginPassword } from './_lib/new-user-login.js'

// Runs on Vercel's servers (never in the browser). Creates a member's login,
// saves their profile, and emails them a link to set a password. For someone without an
// email, send `password` instead of `email`: they sign in with their mobile number.
// Needs these Vercel environment variables:
//   VITE_SUPABASE_URL          the project URL (https://….supabase.co)
//   SUPABASE_SERVICE_ROLE_KEY  the Supabase secret key (sb_secret_… or legacy service_role)

const ROLES = ['coach', 'associate', 'pu', 'nu']
const SITE_URL = 'https://app.hhnutritioncenter.in'

function fail(res, status, error) {
  return res.status(status).json({ error })
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return fail(res, 405, 'Method not allowed')

  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const missing = [!url && 'VITE_SUPABASE_URL', !secretKey && 'SUPABASE_SERVICE_ROLE_KEY'].filter(Boolean)
  if (missing.length) {
    return fail(
      res,
      500,
      `Server setup incomplete: add ${missing.join(' and ')} in Vercel → Settings → Environment Variables, then redeploy.`,
    )
  }

  try {
    const supabaseAdmin = createClient(url, secretKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // 1. Confirm the caller is signed in and is a Super Admin.
    const token = req.headers.authorization?.replace('Bearer ', '')
    if (!token) return fail(res, 401, 'Missing auth token')

    const {
      data: { user: caller },
      error: authErr,
    } = await supabaseAdmin.auth.getUser(token)
    if (authErr || !caller) return fail(res, 401, 'Invalid session')

    const { data: callerProfile, error: callerErr } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', caller.id)
      .single()
    if (callerErr) return fail(res, 500, `Could not check your role: ${callerErr.message}`)
    if (callerProfile?.role !== 'super_admin') {
      return fail(res, 403, 'Only a Super Admin can create logins.')
    }

    // 2. Check the details.
    const {
      full_name,
      email,
      password,
      mobile,
      role,
      referred_by_id,
      acquisition_method,
      profession,
      health_condition,
      business_interest,
    } = req.body ?? {}

    if (!full_name?.trim()) return fail(res, 400, 'Full name is required.')
    const byPassword = password !== undefined
    if (byPassword && (typeof password !== 'string' || password.length < 8)) {
      return fail(res, 400, 'Use at least 8 characters for the password.')
    }
    if (!byPassword && !email?.trim()) return fail(res, 400, 'Email is required.')
    if (!ROLES.includes(role)) return fail(res, 400, 'Choose a valid role.')

    if (String(mobile ?? '').replace(/\D/g, '').length < 10) return fail(res, 400, 'Enter a 10-digit mobile number.')

    const address = byPassword ? null : email.trim().toLowerCase()

    // 3a. Already a member? Then only re-send the email; keep their profile as it is.
    const { data: existing, error: existingErr } = byPassword
      ? { data: null, error: null }
      : await supabaseAdmin.from('profiles').select('id, full_name, role').ilike('email', address).maybeSingle()
    if (existingErr) return fail(res, 500, `Could not check for an existing member: ${existingErr.message}`)
    if (existing) {
      const { error: resendErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(address, {
        redirectTo: `${SITE_URL}/set-password`,
      })
      if (resendErr) {
        return fail(
          res,
          400,
          `${existing.full_name} already has an account (${resendErr.message}). If they've set a password, they can use "Forgot password?" on the sign-in page.`,
        )
      }
      return res.status(200).json({
        message: `${existing.full_name} already has an account, so a fresh invite email was sent. Their role and details were not changed.`,
      })
    }

    // 3b. Each mobile number belongs to one member. Check before creating anything,
    //     so no login is made and no email is sent for a duplicate.
    const mobileKey = String(mobile ?? '').replace(/\D/g, '').slice(-10)
    if (mobileKey.length === 10) {
      const { data: withMobile, error: mobileErr } = await supabaseAdmin
        .from('profiles')
        .select('full_name, email, mobile')
        .not('mobile', 'is', null)
      if (mobileErr) return fail(res, 500, `Could not check the mobile number: ${mobileErr.message}`)
      const owner = withMobile.find((p) => p.mobile.replace(/\D/g, '').slice(-10) === mobileKey)
      if (owner) {
        return fail(
          res,
          400,
          realEmail(owner.email)
            ? `Mobile ${mobile} already belongs to ${owner.full_name} (${owner.email}). To re-send their invite, use that email.`
            : `Mobile ${mobile} already belongs to ${owner.full_name}, who has no email on record. Find them on the Members page.`,
        )
      }
    }

    const details = {
      full_name: full_name.trim(),
      mobile,
      role,
      referred_by_id: referred_by_id || caller.id,
      acquisition_method,
      profession,
      health_condition,
      business_interest,
    }

    // 3c. No email: save the profile, then its login with the given password. Both or neither.
    if (byPassword) {
      const id = randomUUID()
      const { error } = await supabaseAdmin.from('profiles').insert({ id, ...details })
      if (error) return fail(res, 400, `Could not save the profile: ${error.message}`)
      try {
        const message = await setLoginPassword(supabaseAdmin, { id: caller.id, role: callerProfile.role }, id, password)
        return res.status(200).json({ message })
      } catch (loginErr) {
        await supabaseAdmin.from('profiles').delete().eq('id', id)
        throw loginErr
      }
    }

    // 3d. With an email: create the login and send the "set your password" email.
    const { data: invited, error: inviteErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(address, {
      redirectTo: `${SITE_URL}/set-password`,
      data: { full_name, role },
    })
    if (inviteErr) return fail(res, 400, `Invite failed: ${inviteErr.message}`)

    // 4. Save the profile with role and referrer.
    const { error: profileErr } = await supabaseAdmin.from('profiles').insert({
      id: invited.user.id,
      email: address,
      ...details,
    })
    if (profileErr) {
      // Don't leave a just-created login without a profile behind.
      // (Never delete an older login that merely lacked a profile.)
      const justCreated = Date.now() - new Date(invited.user.created_at).getTime() < 5 * 60 * 1000
      if (justCreated) await supabaseAdmin.auth.admin.deleteUser(invited.user.id)
      return fail(res, 400, `Could not save the profile: ${profileErr.message}`)
    }

    return res.status(200).json({ message: `Login created for ${full_name} (${role}) and set-password email sent.` })
  } catch (error) {
    if (error instanceof HttpError) return fail(res, error.status, error.message)
    console.error('create-user failed', error)
    return fail(res, 500, `Unexpected server error: ${error?.message || 'unknown'}`)
  }
}
