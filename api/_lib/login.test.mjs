// Tests for signing in by mobile number. Run with: npm run test:api
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseLoginId } from '../../src/lib/login-id.js'
import handler from '../login.js'
import { BAD_LOGIN, findEmailByMobile, signInWithMobile } from './login.js'

function fakeAdmin(rows) {
  return {
    from: () => ({ select: () => ({ ilike: async () => ({ data: rows, error: null }) }) }),
    auth: { admin: { getUserById: async (id) => ({ data: { user: { email: `${id}@x.in` } }, error: null }) } },
  }
}
const fakePublic = (attempts = []) => ({
  auth: {
    signInWithPassword: async ({ email, password }) => {
      attempts.push(email)
      return email === 'priya@x.in' && password === 'right'
        ? { data: { session: { access_token: 'a', refresh_token: 'r', user: { email } } }, error: null }
        : { data: { session: null }, error: { status: 400, message: 'Invalid login credentials' } }
    },
  },
})
const priya = { id: 'priya', mobile: '+91 98765 43210' }

test('recognises emails and mobile numbers', () => {
  assert.deepEqual(parseLoginId(' Priya@X.in '), { type: 'email', value: 'priya@x.in' })
  for (const typed of ['9876543210', '98765 43210', '+91 98765-43210', '09876543210', '00919876543210']) {
    assert.deepEqual(parseLoginId(typed), { type: 'mobile', value: '9876543210' }, typed)
  }
  for (const typed of ['', 'priya', 'priya@', '12345', '98765432101', '%%%%%%%%%%', '9876543210x']) {
    assert.equal(parseLoginId(typed), null, typed)
  }
})

test('right mobile and password returns only the session tokens', async () => {
  const result = await signInWithMobile(fakeAdmin([priya]), fakePublic(), '9876543210', 'right')
  assert.deepEqual(result, { access_token: 'a', refresh_token: 'r' })
})

test('unknown number and wrong password look identical', async () => {
  const attempts = []
  const expected = { status: 401, message: BAD_LOGIN }
  await assert.rejects(signInWithMobile(fakeAdmin([priya]), fakePublic(attempts), '9876543210', 'wrong'), expected)
  await assert.rejects(signInWithMobile(fakeAdmin([]), fakePublic(attempts), '9000000000', 'right'), expected)
  assert.equal(attempts.length, 2)
})

test('a number shared by two members, or a near match, matches nobody', async () => {
  assert.equal(await findEmailByMobile(fakeAdmin([priya, { id: 'x', mobile: '9876543210' }]), '9876543210'), null)
  assert.equal(await findEmailByMobile(fakeAdmin([{ id: 'x', mobile: '98765432109' }]), '9876543210'), null)
})

test('the service rejects wrong methods and bad numbers', async () => {
  const call = async (req) => {
    const out = {}
    const res = { setHeader() {}, status: (s) => ((out.status = s), res), json: (b) => ((out.body = b), res) }
    await handler(req, res)
    return out.status
  }
  assert.equal(await call({ method: 'GET' }), 405)
  assert.equal(await call({ method: 'POST', body: { mobile: '123' } }), 400)
})
