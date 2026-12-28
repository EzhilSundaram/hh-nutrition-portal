import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseWeight, shiftDay, trialProgress, weightChange } from './attendance-rules.js'

test('weights are read, rounded and checked', () => {
  assert.deepEqual(parseWeight(' 63,45 '), { weight: 63.5 })
  assert.deepEqual(parseWeight(''), { weight: null })
  assert.ok(parseWeight('634').error)
  assert.ok(parseWeight('abc').error)
})
test('weight change reads naturally', () => {
  assert.equal(weightChange(63.1, 63.5), '−0.4 kg')
  assert.equal(weightChange(70, 70), 'No change')
  assert.equal(weightChange(70, null), null)
})
test('trial progress only for New Users on a counted trial', () => {
  assert.equal(trialProgress('nu', '9 Days Trial', 4), 'Visit 4 of 9')
  assert.equal(trialProgress('nu', '3 Days Trial', 3), 'Trial complete: 3 visits')
  assert.equal(trialProgress('nu', '3 Days Trial', 5), '5 visits (3-day trial over)')
  assert.equal(trialProgress('nu', '1 Month UMS', 5), null)
  assert.equal(trialProgress('pu', '9 Days Trial', 4), null)
})
test('days move across month and year ends', () => {
  assert.equal(shiftDay('2027-01-01', -1), '2026-12-31')
  assert.equal(shiftDay('2026-02-28', 1), '2026-03-01')
})
