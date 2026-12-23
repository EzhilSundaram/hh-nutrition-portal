import { createClient } from '@supabase/supabase-js'
import { parseLoginId, realEmail } from '../src/lib/login-id.js'
import { adminClient, sendError, SITE_URL } from './_lib/admin.js'
import { findEmailByMobile, signInWithMobile } from './_lib/login.js'
import { HttpError } from './_lib/members.js'

// Lets members use their mobile number instead of their email. No SMS involved.
//   POST /api/login               { mobile, password }  sign in
//   POST /api/login?action=reset  { mobile }            email a reset link
// The matching email address is never sent back to the browser.

function publicClient() {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  if (!key) throw new HttpError(500, 'Server setup incomplete: add VITE_SUPABASE_ANON_KEY in Vercel, then redeploy.')
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed')

    const id = parseLoginId(req.body?.mobile)
    if (id?.type !== 'mobile') throw new HttpError(400, 'Enter a valid 10-digit mobile number.')
    const admin = adminClient()

    if (req.query?.action === 'reset') {
      // People without an email can't get a link; their coach sets a new password.
      const email = realEmail(await findEmailByMobile(admin, id.value))
      if (email) {
        const { error } = await publicClient().auth.resetPasswordForEmail(email, {
          redirectTo: `${SITE_URL}/set-password?reset=1`,
        })
        // Logged, not shown: an error here would reveal that the number is registered.
        if (error) console.error('Reset by mobile failed:', error.message)
      }
      return res.status(200).json({ ok: true })
    }

    const password = req.body?.password
    if (typeof password !== 'string' || !password) throw new HttpError(400, 'Password is required.')
    return res.status(200).json(await signInWithMobile(admin, publicClient(), id.value, password))
  } catch (error) {
    return sendError(res, error)
  }
}
