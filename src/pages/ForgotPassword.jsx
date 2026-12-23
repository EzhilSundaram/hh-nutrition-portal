import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import AuthShell from '../components/AuthShell'
import { Alert, Field } from '../components/FormControls'
import { requestResetByMobile } from '../lib/api'
import { loginIdError, parseLoginId } from '../lib/login-id'
import { supabase } from '../lib/supabase'

export default function ForgotPassword() {
  const [loginId, setLoginId] = useState('')
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    document.title = 'Reset password · H&H NutriPulse'
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    const idError = loginIdError(loginId)
    if (idError) return setError(idError)
    const id = parseLoginId(loginId)

    setSubmitting(true)
    setFormError('')

    try {
      if (id.type === 'mobile') {
        await requestResetByMobile(id.value)
      } else {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(id.value, {
          // Must be listed under Supabase → Authentication → URL Configuration → Redirect URLs.
          redirectTo: `${window.location.origin}/set-password?reset=1`,
        })
        if (resetError) throw resetError
      }
      setSentTo(id.value)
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
        subtitle={`If ${sentTo} has a NutriPulse account, a link to choose a new password is on its way to the account's email address. The link works once and expires after an hour. If you gave us no email, ask your coach to set a new password.`}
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
              setLoginId('')
            }}
          >
            Try a different email or mobile
          </button>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      eyebrow="Reset password"
      title="Forgot your password?"
      subtitle="Enter your email or mobile number. We'll email you a link to choose a new password. No email? Ask your coach to set a new password for you."
    >
      <form className="space-y-5" onSubmit={handleSubmit} noValidate>
        {formError ? <Alert>{formError}</Alert> : null}

        <Field id="loginId" label="Email or mobile number" error={error}>
          <input
            id="loginId"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="field"
            placeholder="you@email.com or 98765 43210"
            value={loginId}
            onChange={(event) => {
              setLoginId(event.target.value)
              setError('')
              setFormError('')
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'loginId-error' : undefined}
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
