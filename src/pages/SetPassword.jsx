import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import AuthShell from '../components/AuthShell'
import FullScreenLoader from '../components/FullScreenLoader'
import { Alert, PasswordField } from '../components/FormControls'
import { useAuth } from '../context/useAuth'
import { supabase } from '../lib/supabase'

function linkError() {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const query = new URLSearchParams(window.location.search)
  return hash.get('error_description') || query.get('error_description') || ''
}

function validate(password, confirm) {
  const errors = {}
  if (!password) errors.password = 'Password is required.'
  else if (password.length < 8) errors.password = 'Use at least 8 characters.'
  if (!confirm) errors.confirm = 'Confirm your password.'
  else if (password !== confirm) errors.confirm = 'Passwords do not match.'
  return errors
}

export default function SetPassword() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const inviteError = linkError()
  // Reset links (from "Forgot password?") carry ?reset=1; invite links don't.
  const isReset = new URLSearchParams(window.location.search).get('reset') === '1'

  useEffect(() => {
    document.title = 'Set password · H&H NutriPulse'
  }, [])

  if (loading) return <FullScreenLoader label="Opening your invite…" />

  if (!user || inviteError) {
    return (
      <AuthShell
        eyebrow={isReset ? 'Reset password' : 'Invitation'}
        title="This link is no longer valid."
        subtitle={
          inviteError ||
          'Links expire and can only be used once. Request a new reset link below, or ask a Super Admin to send a new invite.'
        }
      >
        <div className="space-y-3">
          <Link to="/forgot-password" className="btn-primary w-full">
            Send a new reset link
          </Link>
          <Link to="/login" className="btn-secondary w-full">
            Back to sign in
          </Link>
        </div>
      </AuthShell>
    )
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = validate(password, confirm)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    setFormError('')

    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      navigate('/dashboard', { replace: true })
    } catch (error) {
      setFormError(error.message || 'Unable to set your password.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      eyebrow={isReset ? 'Reset password' : 'Activate account'}
      title={isReset ? 'Choose a new password.' : 'Choose your password.'}
      subtitle={
        isReset
          ? 'Set a new password, then NutriPulse opens your dashboard.'
          : 'This invitation signs you in once. Set a password, then NutriPulse opens your dashboard.'
      }
    >
      <form className="space-y-5" onSubmit={handleSubmit} noValidate>
        {formError ? <Alert>{formError}</Alert> : null}

        <PasswordField
          id="password"
          label="New password"
          autoComplete="new-password"
          hint="At least 8 characters."
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
            setErrors((current) => ({ ...current, password: undefined }))
            setFormError('')
          }}
          error={errors.password}
        />

        <PasswordField
          id="confirm-password"
          label="Confirm password"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => {
            setConfirm(event.target.value)
            setErrors((current) => ({ ...current, confirm: undefined }))
            setFormError('')
          }}
          error={errors.confirm}
        />

        <button type="submit" className="btn-primary w-full" disabled={submitting}>
          {submitting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
          {submitting ? 'Saving password…' : 'Save password'}
        </button>
      </form>
    </AuthShell>
  )
}
