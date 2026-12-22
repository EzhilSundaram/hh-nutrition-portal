import Anthropic from '@anthropic-ai/sdk'
import { adminClient, requireRole, sendError } from './_lib/admin.js'
import { HttpError } from './_lib/members.js'
import { fillForm, MAX_TEXT } from './_lib/voice-form.js'

// POST /api/voice-form { text, today } → { fields }
// Turns what a coach said (Tamil, English or mixed) into New User form values.
// Nothing is saved here; the coach checks the form and saves it themselves.
// Needs ANTHROPIC_API_KEY in Vercel.

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed')
    await requireRole(req, adminClient(), ['coach', 'super_admin'], 'Only a Coach or Super Admin can use voice filling.')

    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
    if (!text) throw new HttpError(400, 'Nothing was heard. Please try again.')
    if (text.length > MAX_TEXT) throw new HttpError(400, 'That was too long. Please say it in smaller parts.')
    const today = /^\d{4}-\d{2}-\d{2}$/.test(req.body?.today) ? req.body.today : new Date().toISOString().slice(0, 10)

    if (!process.env.ANTHROPIC_API_KEY) {
      throw new HttpError(503, 'Voice filling is not set up yet: add ANTHROPIC_API_KEY in Vercel, then redeploy.')
    }
    const client = new Anthropic({ timeout: 25_000, maxRetries: 1 })
    return res.status(200).json({ fields: await fillForm(client, text, today) })
  } catch (error) {
    // Never pass the AI service's own error text on: log it for us, explain simply to the coach.
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      console.error('voice-form: key rejected', error.message)
      return res.status(503).json({ error: 'Voice filling is not set up correctly: check ANTHROPIC_API_KEY in Vercel.' })
    }
    if (error instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ error: 'Voice filling is busy. Please wait a minute and try again.' })
    }
    if (error instanceof Anthropic.APIError) {
      console.error('voice-form: AI service error', error.status, error.message)
      return res.status(502).json({ error: "Voice filling isn't working right now. Please type the details in." })
    }
    return sendError(res, error)
  }
}
