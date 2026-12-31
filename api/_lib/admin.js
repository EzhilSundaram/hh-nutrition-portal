import { createClient } from '@supabase/supabase-js'
import { siteUrl } from '../../src/lib/site.js'
import { HttpError } from './members.js'

export const SITE_URL = siteUrl(process.env)

/** Supabase client with the secret key. Server only. */
export function adminClient() {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const missing = [!url && 'VITE_SUPABASE_URL', !secretKey && 'SUPABASE_SERVICE_ROLE_KEY'].filter(Boolean)
  if (missing.length) {
    throw new HttpError(
      500,
      `Server setup incomplete: add ${missing.join(' and ')} in Vercel → Settings → Environment Variables, then redeploy.`,
    )
  }
  return createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } })
}

/** Confirms the request comes from a signed-in person with one of these roles, and returns their login and role. */
export async function requireRole(req, admin, roles, message) {
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) throw new HttpError(401, 'Missing auth token')

  const {
    data: { user },
    error,
  } = await admin.auth.getUser(token)
  if (error || !user) throw new HttpError(401, 'Your session expired. Sign in again.')

  const { data: profile, error: profileErr } = await admin.from('profiles').select('role').eq('id', user.id).single()
  if (profileErr) throw new HttpError(500, `Could not check your role: ${profileErr.message}`)
  if (!roles.includes(profile?.role)) throw new HttpError(403, message)
  return { ...user, role: profile.role }
}

export const requireSuperAdmin = (req, admin) =>
  requireRole(req, admin, ['super_admin'], 'Only a Super Admin can manage members.')

export function sendError(res, error) {
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message })
  console.error(error)
  return res.status(500).json({ error: `Unexpected server error: ${error?.message || 'unknown'}` })
}
