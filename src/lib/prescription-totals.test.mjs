import assert from 'node:assert/strict'
import { test } from 'node:test'
import { levelTotals, savedTotals } from './prescription-totals.js'

test('totals are quantity × price at every level, plus VP', () => {
  const a = { vp: 7.8, mrp: 100, retail_price: 95, price_15: 90, price_25: 80, price_35: 70, price_42: 60, price_50: 50 }
  const b = { vp: 21.75, mrp: 10.5, retail_price: 9, price_15: 8, price_25: 7, price_35: 6, price_42: 5, price_50: 4 }
  assert.deepEqual(levelTotals([{ ...a, qty: 3 }, { ...b, qty: 2 }]), {
    vp: 66.9, mrp: 321, retail: 303, 15: 286, 25: 254, 35: 222, 42: 190, 50: 158,
  })
  assert.deepEqual(levelTotals([]).vp, 0)
})

test('a saved prescription uses its own saved price', () => {
  assert.deepEqual(savedTotals([{ qty: 3, vp: 7.8, mrp: 812, unit_price: 638 }]), { vp: 23.4, mrp: 2436, amount: 1914 })
})
