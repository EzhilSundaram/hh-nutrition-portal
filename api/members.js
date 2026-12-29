import { isPlaceholderEmail } from '../src/lib/login-id.js'
import { adminClient, requireSuperAdmin, sendError, SITE_URL } from './_lib/admin.js'
import { buildMemberList, HttpError, validateMemberUpdate } from './_lib/members.js'

// Super Admin member management. Runs on Vercel's servers with the secret key.
//   GET    /api/members                     list everyone with their login status
//   PATCH  /api/members?id=…                edit a member's profile
//   DELETE /api/members?id=…                delete a member's login and profile
//   POST   /api/members?id=…&action=resend  re-send the invite (or a reset link once they've joined)

const PROFILE_FIELDS =
  'id, full_name, email, mobile, role, referred_by_id, acquisition_method, profession, health_condition, business_interest, hh_id, created_at'

async function listAuthUsers(admin) {
  const users = []
  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw new HttpError(500, `Could not list logins: ${error.message}`)
    users.push(...data.users)
    if (data.users.length < 1000) return users
  }
}

async function loadProfiles(admin) {
  const { data, error } = await admin.from('profiles').select(PROFILE_FIELDS)
  if (error) throw new HttpError(500, `Could not load profiles: ${error.message}`)
  return data
}

async function countRows(admin, table, column, id) {
  const { count, error, status } = await admin.from(table).select('id', { count: 'exact', head: true }).eq(column, id)
  if (status === 404) return 0 // the table's SQL file hasn't been run yet
  if (error) throw new HttpError(500, `Could not check ${table}: ${error.message}`)
  return count ?? 0
}

async function findAuthUser(admin, id) {
  const { data, error } = await admin.auth.admin.getUserById(id)
  if (error && error.status !== 404) throw new HttpError(500, `Could not load the login: ${error.message}`)
  return data?.user ?? null
}

export default async function handler(req, res) {
  try {
    const admin = adminClient()
    const caller = await requireSuperAdmin(req, admin)
    const id = typeof req.query?.id === 'string' ? req.query.id : null

    if (req.method === 'GET') {
      const [authUsers, profiles] = await Promise.all([listAuthUsers(admin), loadProfiles(admin)])
      return res.status(200).json({ members: buildMemberList(authUsers, profiles) })
    }

    if (!id) throw new HttpError(400, 'Missing member id.')

    if (req.method === 'PATCH') {
      const profiles = await loadProfiles(admin)
      const target = profiles.find((p) => p.id === id)
      const updates = validateMemberUpdate(req.body ?? {}, target, profiles)
      const { error } = await admin.from('profiles').update(updates).eq('id', id)
      if (error) throw new HttpError(400, `Could not save: ${error.message}`)
      return res.status(200).json({ message: `Saved changes for ${updates.full_name}.` })
    }

    if (req.method === 'DELETE') {
      if (id === caller.id) throw new HttpError(400, "You can't delete your own account.")

      const { data: profile } = await admin.from('profiles').select('full_name, role').eq('id', id).maybeSingle()
      if (profile?.role === 'super_admin') {
        throw new HttpError(400, 'Super Admin accounts can only be removed in Supabase.')
      }
      const name = profile?.full_name || 'This member'

      // Their work stays on record, so it must be reassigned before deleting them.
      const [references, notes, activities, requested, decided] = await Promise.all([
        countRows(admin, 'prospects', 'logged_by_id', id),
        countRows(admin, 'follow_ups', 'author_id', id),
        countRows(admin, 'activities', 'created_by_id', id),
        countRows(admin, 'role_change_requests', 'requested_by_id', id),
        countRows(admin, 'role_change_requests', 'decided_by_id', id),
      ])
      const blockers = [
        references && `${references} Reference(s)`,
        notes && `${notes} follow-up note(s)`,
        activities && `${activities} activity record(s)`,
        requested + decided && `${requested + decided} promotion request(s)`,
      ].filter(Boolean)
      if (blockers.length) {
        throw new HttpError(
          400,
          `${name} can't be deleted because they have ${blockers.join(', ')} on record. Change their role or reassign their References instead.`,
        )
      }

      const authUser = await findAuthUser(admin, id)
      if (authUser) {
        const { error } = await admin.auth.admin.deleteUser(id)
        if (error) throw new HttpError(400, `Could not delete: ${error.message}`)
      }
      const { error } = await admin.from('profiles').delete().eq('id', id)
      if (error) throw new HttpError(400, `Could not delete the profile: ${error.message}`)
      return res.status(200).json({ message: `${name} was deleted.` })
    }

    if (req.method === 'POST' && req.query?.action === 'resend') {
      const authUser = await findAuthUser(admin, id)
      if (!authUser?.email) throw new HttpError(400, 'This member has no login to send an email to.')
      if (isPlaceholderEmail(authUser.email)) throw new HttpError(400, 'This member has no email. Set a new password for them instead.')
      const { data: profile } = await admin.from('profiles').select('full_name').eq('id', id).maybeSingle()
      const name = profile?.full_name || authUser.email

      if (!authUser.email_confirmed_at) {
        const { error } = await admin.auth.admin.inviteUserByEmail(authUser.email, {
          redirectTo: `${SITE_URL}/set-password`,
        })
        if (error) throw new HttpError(400, `Could not re-send the invite: ${error.message}`)
        return res.status(200).json({ message: `A fresh invite was sent to ${name} (${authUser.email}).` })
      }

      // Already joined: an invite no longer applies, so send a password reset link instead.
      const { error } = await admin.auth.resetPasswordForEmail(authUser.email, {
        redirectTo: `${SITE_URL}/set-password?reset=1`,
      })
      if (error) throw new HttpError(400, `Could not send the reset link: ${error.message}`)
      return res
        .status(200)
        .json({ message: `${name} has already joined, so a password reset link was sent to ${authUser.email}.` })
    }

    throw new HttpError(405, 'Method not allowed')
  } catch (error) {
    return sendError(res, error)
  }
}
