import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import AuthShell from '../components/AuthShell'
import { Alert, Field } from '../components/FormControls'
import { supabase } from '../lib/supabase'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    document.title = 'Reset password · H&H NutriPulse'
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    const address = email.trim().toLowerCase()

    if (!address) return setError('Email is required.')
    if (!EMAIL_PATTERN.test(address)) return setError('Enter a valid email address.')

    setSubmitting(true)
    setFormError('')

    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(address, {
        // Must be listed under Supabase → Authentication → URL Configuration → Redirect URLs.
        redirectTo: `${window.location.origin}/set-password?reset=1`,
      })
      if (resetError) throw resetError
      setSentTo(address)
    } catch (err) {
      setFormError(
        err.status === 429
          ? 'Too many reset requests. Please wait a while and try again.'
          : err.message || 'Could not send the reset link.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (sentTo) {
    return (
      <AuthShell
        eyebrow="Reset password"
        title="Check your email."
        subtitle={`If ${sentTo} has a NutriPulse account, a link to choose a new password is on its way. The link works once and expires after an hour.`}
      >
        <div className="space-y-3">
          <Link to="/login" className="btn-primary w-full">
            Back to sign in
          </Link>
          <button
            type="button"
            className="btn-secondary w-full"
            onClick={() => {
              setSentTo('')
              setEmail('')
            }}
          >
            Use a different email
          </button>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      eyebrow="Reset password"
      title="Forgot your password?"
      subtitle="Enter the email you sign in with. We'll send you a link to choose a new password."
    >
      <form className="space-y-5" onSubmit={handleSubmit} noValidate>
        {formError ? <Alert>{formError}</Alert> : null}

        <Field id="email" label="Email" error={error}>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            className="field"
            placeholder="you@email.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
              setError('')
              setFormError('')
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'email-error' : undefined}
          />
        </Field>

        <button type="submit" className="btn-primary w-full" disabled={submitting}>
          {submitting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
          {submitting ? 'Sending link…' : 'Send reset link'}
        </button>

        <p className="text-center text-sm">
          <Link to="/login" className="font-medium text-pine-700 underline-offset-4 hover:underline">
            Back to sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  )
}
