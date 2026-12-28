// Tests for the member-list rules. Run with: npm run test:api
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildMemberList, memberStatus, mobileKey, validateMemberUpdate, wouldCreateLoop } from './members.js'

const profiles = [
  { id: 'admin', full_name: 'Admin', role: 'super_admin', referred_by_id: null, mobile: '9000000001', created_at: '2026-01-01' },
  { id: 'coach', full_name: 'Coach', role: 'coach', referred_by_id: 'admin', mobile: '9000000002', created_at: '2026-01-02' },
  { id: 'assoc', full_name: 'Assoc', role: 'associate', referred_by_id: 'coach', mobile: '+91 90000 00003', created_at: '2026-01-03' },
  { id: 'nu', full_name: 'New User', role: 'nu', referred_by_id: 'assoc', mobile: '9000000004', created_at: '2026-01-04' },
]
const auth = [
  { id: 'admin', email: 'a@x.in', email_confirmed_at: 't', last_sign_in_at: 't' },
  { id: 'coach', email: 'c@x.in', email_confirmed_at: null, invited_at: 't' },
  { id: 'assoc', email: 's@x.in', email_confirmed_at: 't', last_sign_in_at: null },
  { id: 'ghost', email: 'g@x.in', email_confirmed_at: null, created_at: '2026-02-01' },
]

test('status labels', () => {
  assert.equal(memberStatus(auth[0], profiles[0]), 'active')
  assert.equal(memberStatus(auth[1], profiles[1]), 'invited')
  assert.equal(memberStatus(auth[2], profiles[2]), 'not_signed_in')
  assert.equal(memberStatus(undefined, profiles[3]), 'no_login')
  assert.equal(memberStatus(auth[3], undefined), 'no_profile')
})

test('member list joins logins, profiles, referrers and counts', () => {
  const list = buildMemberList(auth, profiles)
  assert.equal(list.length, 5)
  assert.equal(list[0].id, 'ghost', 'newest first, leftover login included')
  assert.equal(list[0].status, 'no_profile')
  const coach = list.find((m) => m.id === 'coach')
  assert.deepEqual(coach.referrer, { id: 'admin', full_name: 'Admin', role: 'super_admin' })
  assert.equal(coach.referral_count, 1)
  assert.equal(list.find((m) => m.id === 'nu').status, 'no_login')
})

test('mobile numbers compare by last 10 digits', () => {
  assert.equal(mobileKey('+91 98765 43210'), mobileKey('09876543210'))
})

test('referral loops are detected', () => {
  assert.equal(wouldCreateLoop('coach', 'nu', profiles), true, 'nu is under coach')
  assert.equal(wouldCreateLoop('nu', 'coach', profiles), false)
})

const valid = { full_name: 'New User', mobile: '9000000004', role: 'pu', referred_by_id: 'assoc' }
const nu = profiles[3]

test('a valid edit returns only allowed fields', () => {
  const out = validateMemberUpdate({ ...valid, email: 'hack@x.in', id: 'other' }, nu, profiles)
  assert.equal(out.role, 'pu')
  assert.equal('email' in out, false)
  assert.equal('id' in out, false)
})

test('edits that break the rules are refused', () => {
  const refuse = (input, target = nu, pattern) =>
    assert.throws(() => validateMemberUpdate(input, target, profiles), pattern)
  refuse({ ...valid, full_name: ' ' }, nu, /Full name/)
  refuse({ ...valid, mobile: '123' }, nu, /10-digit/)
  refuse({ ...valid, mobile: '90000 00003' }, nu, /already belongs to Assoc/)
  refuse({ ...valid, role: 'super_admin' }, nu, /valid role/)
  refuse({ ...valid, referred_by_id: 'nu' }, nu, /themselves/)
  refuse({ ...valid, referred_by_id: 'ghost' }, nu, /no longer exists/)
  refuse({ ...valid, full_name: 'Coach', mobile: '9000000002', role: 'coach', referred_by_id: 'assoc' }, profiles[1], /own team/)
  refuse({ ...valid, acquisition_method: 'Billboard' }, nu, /acquisition/)
  refuse({ full_name: 'Admin', mobile: '9000000001', role: 'coach' }, profiles[0], /Super Admin role/)
  refuse(valid, null, /no longer exists/)
})

test('a referrer must be a leader', () => {
  const pu = { id: 'pu', full_name: 'PU', role: 'pu', referred_by_id: 'coach', mobile: '9000000005' }
  assert.throws(
    () => validateMemberUpdate({ ...valid, referred_by_id: 'pu' }, nu, [...profiles, pu]),
    /Super Admin, Coach or Associate/,
  )
})

test('HH ID is tidied, unique, and left alone when not sent', () => {
  const people = profiles.map((p) => (p.id === 'assoc' ? { ...p, hh_id: 'IN1' } : p))
  assert.equal(validateMemberUpdate({ ...valid, hh_id: ' in 2 ' }, nu, people).hh_id, 'IN2')
  assert.equal(validateMemberUpdate({ ...valid, hh_id: '' }, nu, people).hh_id, null)
  assert.equal('hh_id' in validateMemberUpdate(valid, nu, people), false)
  assert.throws(() => validateMemberUpdate({ ...valid, hh_id: 'in1' }, nu, people), /already belongs to Assoc/)
})
