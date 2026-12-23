import { adminClient, requireRole, sendError, SITE_URL } from './_lib/admin.js'
import { HttpError } from './_lib/members.js'
import { enableLogin, setLoginPassword } from './_lib/new-user-login.js'

// Gives a New User a portal login, or re-sends their email.
//   POST /api/new-user-login  { id, email }     email them a link to choose a password
//   POST /api/new-user-login  { id, password }  no email: set the password for them
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed')
    const admin = adminClient()
    const caller = await requireRole(req, admin, ['coach', 'super_admin'], 'Only a Coach or Super Admin can enable logins.')
    const { id, email, password } = req.body ?? {}
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, 'Missing person id.')
    const message =
      password !== undefined
        ? await setLoginPassword(admin, caller, id, password)
        : await enableLogin(admin, caller, id, email, SITE_URL)
    return res.status(200).json({ message })
  } catch (error) {
    return sendError(res, error)
  }
}
