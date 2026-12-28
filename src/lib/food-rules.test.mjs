import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dropRemoved, foodCounts, parseLitres, routineProducts, routineSteps, STEPS, stepName, waterDone } from './food-rules.js'

test('thirteen steps, all with different names', () => {
  assert.deepEqual(STEPS.map((s) => s.key), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])
  assert.equal(new Set(STEPS.map(stepName)).size, 13)
})
test('a plan without a routine uses the standard one', () => {
  assert.ok(routineSteps(null).every((s) => s.on && s.note === '' && s.products.length === 0))
  const own = routineSteps({ 2: { on: false }, 13: { on: true, litres: 3 } })
  assert.equal(own[1].on, false)
  assert.equal(own[12].litres, 3)
})
test('counts skip steps that are switched off', () => {
  const steps = routineSteps({ 2: { on: false } })
  assert.deepEqual(foodCounts({ 1: true, 7: false }, steps), { done: 1, missed: 1, open: 10 })
  assert.deepEqual(foodCounts({}), { done: 0, missed: 0, open: 0 })
})
test('food plan products are listed once, with the steps that use them', () => {
  const a = { id: 'a', name: 'A' }
  const b = { id: 'b', name: 'B' }
  const before = { 3: { products: [a, b] }, 9: { products: [a] }, 2: { on: false, products: [{ id: 'z', name: 'Z' }] } }
  assert.deepEqual([...routineProducts(before)], [['a', ['Afresh / Shake (Morning)', 'Afresh (Evening)']], ['b', ['Afresh / Shake (Morning)']]])
  assert.equal(routineProducts(null).size, 0)
  // b leaves the food plan; a is still used in the evening; c was added by hand.
  assert.deepEqual(dropRemoved({ a: 1, b: 2, c: 3 }, before, { 9: { products: [a] } }), { a: 1, c: 3 })
})
test('water is read and compared with the goal', () => {
  assert.deepEqual(parseLitres(' 2,5 '), { litres: 2.5 })
  assert.deepEqual(parseLitres(''), { litres: null })
  assert.ok(parseLitres('25').error)
  assert.equal(waterDone(2.5, 3), false)
  assert.equal(waterDone(3, 3), true)
  assert.equal(waterDone(1, null), true)
  assert.equal(waterDone(0, null), false)
  assert.equal(waterDone(null, 3), null)
})
