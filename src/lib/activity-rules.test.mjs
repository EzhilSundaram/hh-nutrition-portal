import assert from 'node:assert/strict'
import { test } from 'node:test'
import { followUpState, hasMeasures, measuresFor, ownerName, teamNames } from './activity-rules.js'

const keys = (kind, contact) => measuresFor(kind, contact).map((m) => m.key)

test('each activity asks for the right parameters', () => {
  assert.deepEqual(keys('Standup Invite'), [])
  assert.deepEqual(keys('Walk and Talk'), [])
  assert.deepEqual(keys('Umbrella'), ['height_cm', 'weight_kg'])
  assert.equal(keys('Camp').length, 8)
  assert.equal(keys('Afresh/Shake Party').length, 8)
})
test('saved parameters stay visible if the activity type changes', () => {
  assert.deepEqual(keys('Standup Invite', { weight_kg: 60 }), ['weight_kg'])
})
test('coach names come from the activity, then the profile', () => {
  const activity = { created_by_id: 'b', team: [{ coach_id: 'a', coach_name: 'Anu' }, { coach_id: 'b', coach_name: 'Bala' }] }
  assert.equal(teamNames(activity), 'Bala, Anu')
  assert.equal(ownerName({ logged_by_id: 'a', activity, logger: null }), 'Anu')
  assert.equal(ownerName({ logged_by_id: 'z', activity, logger: { full_name: 'Zara' } }), 'Zara')
  assert.equal(ownerName({ logged_by_id: 'z', activity: null, logger: null }), null)
})
test('a PDF needs at least one parameter', () => {
  assert.equal(hasMeasures({ full_name: 'A', weight_kg: null }), false)
  assert.equal(hasMeasures({ visceral_fat: 0 }), true)
})
test('follow-ups are due from their date until the contact is closed', () => {
  const at = (status, next_follow_up_date) => followUpState({ status, next_follow_up_date }, '2026-12-29')
  assert.equal(at('New Lead', '2026-12-29'), 'due')
  assert.equal(at('Contacted', '2026-12-01'), 'due')
  assert.equal(at('Contacted', '2026-12-30'), 'upcoming')
  assert.equal(at('Visited Club', null), 'undated')
  assert.equal(at('Not Interested', '2026-12-01'), 'closed')
  assert.equal(at('Converted', '2026-12-01'), 'closed')
})
