// Tests for filling the New User form from speech. Run with: npm run test:api
// The AI service is replaced by a stand-in, so nothing is sent or billed.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import handler from '../voice-form.js'
import { buildRequest, cleanFields, fillForm } from './voice-form.js'

const today = '2026-12-22'
const reply = (body, stop_reason = 'end_turn') => ({
  beta: { messages: { create: async () => ({ stop_reason, content: [{ type: 'thinking' }, { type: 'text', text: body }] }) } },
})

test('keeps good values, in the shape the form uses', () => {
  assert.deepEqual(
    cleanFields({ full_name: ' Murugan ', mobile: '+91 98765 43210', weight_kg: 64.24, height_cm: 160, bmr_kcal: 1310.4, date_of_birth: '1988-03-14', booked_program: '9 Days Trial', acquisition_method: 'Walk-In', profession: null }, today),
    { full_name: 'Murugan', mobile: '9876543210', acquisition_method: 'Walk-In', booked_program: '9 Days Trial', date_of_birth: '1988-03-14', height_cm: '160', weight_kg: '64.2', bmr_kcal: '1310' },
  )
})

test('drops anything the form would refuse', () => {
  assert.deepEqual(
    cleanFields({ mobile: '98765', weight_kg: 900, body_fat_pct: 'x', date_of_birth: '1988-02-31', walked_in_on: '2027-01-01', booked_program: '5 Days', acquisition_method: 'TV', role: 'coach', referred_by_id: 'x' }, today),
    {},
  )
})

test('an answer that was cut off, refused or not JSON is never used', async () => {
  assert.deepEqual(await fillForm(reply('{"full_name":"Murugan"}'), 'x', today), { full_name: 'Murugan' })
  for (const client of [reply('{"full_name":"Mu', 'max_tokens'), reply('{"full_name":"X"}', 'refusal'), reply('{"full_name":"X"}', 'schema_enforcement_failed'), reply('sorry')]) {
    await assert.rejects(fillForm(client, 'x', today), { status: 502 })
  }
})

test('every form value is optional to the AI, so it is never pushed to guess', () => {
  const { schema } = buildRequest('x', today).output_config.format
  assert.deepEqual([...schema.required].sort(), Object.keys(schema.properties).sort())
  for (const p of Object.values(schema.properties)) assert.ok(p.anyOf.some((o) => o.type === 'null'))
})

test('the service refuses people who are not signed in', async () => {
  process.env.VITE_SUPABASE_URL ??= 'https://example.invalid'
  process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test'
  const out = {}
  const res = { setHeader() {}, status: (s) => ((out.status = s), res), json: (b) => ((out.body = b), res) }
  await handler({ method: 'POST', headers: {}, body: { text: 'வணக்கம்' } }, res)
  assert.equal(out.status, 401)
})
