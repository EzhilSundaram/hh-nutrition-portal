import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { databaseFor, databaseProblem, LIVE_HOST, siteUrl, TEST_HOST } from './site.js'

const real = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'))
const rule = (host, db) => ({ source: '/supabase/:path*', has: [{ type: 'host', value: host }], destination: `https://${db}.supabase.co/:path*` })
const both = { rewrites: [rule(LIVE_HOST, 'live'), rule(TEST_HOST, 'test')] }
const LIVE = 'https://live.supabase.co'
const TEST = 'https://test.supabase.co'

test('every database rule in vercel.json is tied to a web address', () => {
  const rules = real.rewrites.filter((r) => r.source.startsWith('/supabase'))
  assert.ok(rules.length > 0 && rules.every((r) => r.has?.[0]?.type === 'host'))
  assert.ok(databaseFor(real, LIVE_HOST))
  assert.notEqual(databaseFor(real, TEST_HOST), databaseFor(real, LIVE_HOST))
})
test('right settings pass', () => {
  assert.equal(databaseProblem(both, { VITE_SUPABASE_URL: `${LIVE}/` }), null)
  assert.equal(databaseProblem(both, { VITE_TEST_SITE: 'true', VITE_SUPABASE_URL: TEST }), null)
  assert.equal(databaseProblem(both, {}), null)
})
test('mixed-up settings are refused', () => {
  assert.match(databaseProblem(both, { VITE_TEST_SITE: 'true', VITE_SUPABASE_URL: LIVE }), /not the database/)
  assert.match(databaseProblem(both, { VITE_SUPABASE_URL: TEST }), /not the database/)
  assert.match(databaseProblem(both, { VITE_TEST_SITE: 'true' }), /not the database/)
  assert.match(databaseProblem({ rewrites: [rule(LIVE_HOST, 'live')] }, { VITE_TEST_SITE: 'true' }), /no database/)
  assert.match(databaseProblem({ rewrites: [rule(LIVE_HOST, 'live'), rule(TEST_HOST, 'live')] }, { VITE_TEST_SITE: 'true', VITE_SUPABASE_URL: LIVE }), /live database/)
})
test('email links go to the right site', () => {
  assert.equal(siteUrl({}), `https://${LIVE_HOST}`)
  assert.equal(siteUrl({ VITE_TEST_SITE: 'true' }), `https://${TEST_HOST}`)
})
