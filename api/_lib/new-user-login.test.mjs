// Tests for enabling a New User's login. Run with: npm run test:api
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isPlaceholderEmail } from '../../src/lib/login-id.js'
import { enableLogin, setLoginPassword } from './new-user-login.js'

const coach = { id: 'coach', role: 'coach' }
const admin = { id: 'admin', role: 'super_admin' }

/** A tiny pretend Supabase that remembers profiles, logins and emails sent. */
function fake({ logins = {}, inviteError, wrongId } = {}) {
  const profiles = [
    { id: 'nu', full_name: 'Asha', email: logins.nu?.email ?? null, role: 'nu', referred_by_id: 'coach', mobile: '98111 00001' },
    { id: 'pu', full_name: 'Pu', email: null, role: 'pu', referred_by_id: 'coach' },
    { id: 'other', full_name: 'Other', email: 'taken@x.in', role: 'nu', referred_by_id: 'coach2' },
  ]
  const sent = []
  const from = () => {
    const filters = []
    let patch
    const rows = () => profiles.filter((p) => filters.every((f) => f(p)))
    const q = {
      select: () => q,
      update: (values) => ((patch = values), q),
      eq: (k, v) => (filters.push((p) => p[k] === v), q),
      neq: (k, v) => (filters.push((p) => p[k] !== v), q),
      limit: () => q,
      maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
      then: (done) => {
        if (patch) rows().forEach((p) => Object.assign(p, patch))
        return Promise.resolve({ data: rows(), error: null }).then(done)
      },
    }
    return q
  }
  const client = {
    from,
    auth: {
      resetPasswordForEmail: async (email) => (sent.push(`reset ${email}`), { error: null }),
      admin: {
        getUserById: async (id) => (logins[id] ? { data: { user: logins[id] }, error: null } : { data: { user: null }, error: { status: 404 } }),
        createUser: async ({ id, email, password, email_confirm }) => {
          const user = { id: wrongId ?? id, email, ...(password && { password }), ...(email_confirm && { email_confirmed_at: 'now' }) }
          logins[user.id] = user
          return { data: { user }, error: null }
        },
        updateUserById: async (id, values) => (Object.assign(logins[id], values), { error: null }),
        deleteUser: async (id) => (delete logins[id], { error: null }),
        inviteUserByEmail: async (email) => (inviteError ? { error: { message: inviteError } } : (sent.push(`invite ${email}`), { error: null })),
      },
    },
  }
  return { client, profiles, logins, sent, email: (id) => profiles.find((p) => p.id === id).email }
}
const enable = (db, caller, id, email) => enableLogin(db.client, caller, id, email, 'https://site')

test('coach enables a login with the same id as the profile', async () => {
  const db = fake()
  await enable(db, coach, 'nu', ' Asha@X.in ')
  assert.equal(db.logins.nu.email, 'asha@x.in')
  assert.equal(db.email('nu'), 'asha@x.in')
  assert.deepEqual(db.sent, ['invite asha@x.in'])
})

test('coach cannot do it for others; Super Admin can', async () => {
  const db = fake()
  await assert.rejects(enable(db, coach, 'other', 'a@x.in'), { status: 403 })
  await assert.rejects(enable(db, coach, 'pu', 'a@x.in'), { status: 403 })
  await assert.rejects(enable(db, coach, 'missing', 'a@x.in'), { status: 403 })
  await assert.rejects(enable(db, { id: 'coach2', role: 'associate' }, 'other', 'a@x.in'), { status: 403 })
  assert.deepEqual(db.logins, {})
  await enable(db, admin, 'pu', 'pu@x.in')
  assert.equal(db.email('pu'), 'pu@x.in')
})

test('bad, missing or taken emails are refused before anything is created', async () => {
  const db = fake()
  for (const email of ['', 'asha', '9876543210', 'Taken@x.in']) await assert.rejects(enable(db, coach, 'nu', email), { status: 400 })
  assert.deepEqual([db.logins, db.sent], [{}, []])
})

test('a failed email or mismatched login leaves nothing behind', async () => {
  for (const options of [{ inviteError: 'rate limit' }, { wrongId: 'zzz' }]) {
    const db = fake(options)
    await assert.rejects(enable(db, coach, 'nu', 'a@x.in'), /not enabled/)
    assert.deepEqual([db.logins, db.email('nu')], [{}, null])
  }
})

test('not joined yet: re-send, or correct the email', async () => {
  const db = fake({ logins: { nu: { id: 'nu', email: 'wrong@x.in' } } })
  await enable(db, coach, 'nu')
  await enable(db, coach, 'nu', 'right@x.in')
  assert.deepEqual(db.sent, ['invite wrong@x.in', 'invite right@x.in'])
  assert.equal(db.logins.nu.email, 'right@x.in')
})

test('already joined: only a password link, and the email is not replaced', async () => {
  const db = fake({ logins: { nu: { id: 'nu', email: 'asha@x.in', email_confirmed_at: '2026-12-01' } } })
  await assert.rejects(enable(db, coach, 'nu', 'new@x.in'), /already signs in/)
  await enable(db, coach, 'nu', 'asha@x.in')
  assert.deepEqual(db.sent, ['reset asha@x.in'])
})

test('no email: coach sets a password, and can change it later', async () => {
  const db = fake()
  assert.match(await setLoginPassword(db.client, coach, 'nu', 'starter-1'), /mobile 98111 00001/)
  assert.equal(db.logins.nu.password, 'starter-1')
  assert.ok(isPlaceholderEmail(db.logins.nu.email) && db.logins.nu.email_confirmed_at)
  assert.equal(db.email('nu'), db.logins.nu.email)
  await setLoginPassword(db.client, coach, 'nu', 'starter-2')
  assert.equal(db.logins.nu.password, 'starter-2')
  assert.deepEqual(db.sent, [])
})

test('setting a password is refused when it should be', async () => {
  const db = fake()
  await assert.rejects(setLoginPassword(db.client, coach, 'other', 'starter-1'), { status: 403 })
  await assert.rejects(setLoginPassword(db.client, coach, 'nu', 'short'), { status: 400 })
  await assert.rejects(setLoginPassword(db.client, admin, 'pu', 'starter-1'), /mobile number first/)
  assert.deepEqual(db.logins, {})
  const joined = fake({ logins: { nu: { id: 'nu', email: 'asha@x.in', email_confirmed_at: '2026-12-01', password: 'hers' } } })
  for (const caller of [coach, admin]) await assert.rejects(setLoginPassword(joined.client, caller, 'nu', 'starter-1'), /only they can choose/)
  assert.equal(joined.logins.nu.password, 'hers')
})

test('moving between no email and email', async () => {
  const db = fake({ logins: { nu: { id: 'nu', email: 'wrong@x.in' } } })
  await setLoginPassword(db.client, coach, 'nu', 'starter-1')
  await assert.rejects(enable(db, coach, 'nu', ''), /Enter their email/)
  await assert.rejects(enable(db, coach, 'nu', db.logins.nu.email), /valid email/)
  await enable(db, coach, 'nu', 'asha@x.in')
  assert.deepEqual([db.logins.nu, db.email('nu'), db.sent], [{ id: 'nu', email: 'asha@x.in' }, 'asha@x.in', ['invite asha@x.in']])
})

test('Super Admin sets a password for an invited Coach who has not joined; a Coach cannot', async () => {
  const db = fake({ logins: { pu: { id: 'pu', email: 'pu@x.in' } } })
  Object.assign(db.profiles.find((p) => p.id === 'pu'), { role: 'coach', mobile: '98111 00005', email: 'pu@x.in' })
  await assert.rejects(setLoginPassword(db.client, coach, 'pu', 'starter-1'), { status: 403 })
  await setLoginPassword(db.client, admin, 'pu', 'starter-1')
  assert.equal(db.logins.pu.password, 'starter-1')
  assert.ok(isPlaceholderEmail(db.email('pu')))
})
