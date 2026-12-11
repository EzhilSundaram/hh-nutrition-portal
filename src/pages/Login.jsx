import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import AuthShell from '../components/AuthShell'
import FullScreenLoader from '../components/FullScreenLoader'
import { Alert, Field, PasswordField } from '../components/FormControls'
import { useAuth } from '../context/useAuth'
import { supabase } from '../lib/supabase'

const EMPTY = { email: '', password: '' }

function validate(values) {
  const errors = {}
  const email = values.email.trim()

  if (!email) errors.email = 'Email is required.'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Enter a valid email address.'

  if (!values.password) errors.password = 'Password is required.'

  return errors
}

export default function Login() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    document.title = 'Sign in · H&H NutriPulse'
  }, [])

  if (loading) return <FullScreenLoader />
  if (user) return <Navigate to="/dashboard" replace />

  function update(field) {
    return (event) => {
      setValues((current) => ({ ...current, [field]: event.target.value }))
      setErrors((current) => ({ ...current, [field]: undefined }))
      setFormError('')
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = validate(values)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    setFormError('')

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: values.email.trim().toLowerCase(),
        password: values.password,
      })
      if (error) throw error
      navigate('/dashboard', { replace: true })
    } catch (error) {
      setFormError(error.message || 'Unable to sign in.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      eyebrow="Member sign in"
      title="Welcome back."
      subtitle="Access is by invitation from H&H Nutrition Center. Use the email and password for your NutriPulse account."
    >
      <form className="space-y-5" onSubmit={handleSubmit} noValidate>
        {formError ? <Alert>{formError}</Alert> : null}

        <Field id="email" label="Email" error={errors.email}>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            className="field"
            placeholder="you@email.com"
            value={values.email}
            onChange={update('email')}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'email-error' : undefined}
          />
        </Field>

        <PasswordField
          id="password"
          label="Password"
          autoComplete="current-password"
          value={values.password}
          onChange={update('password')}
          error={errors.password}
        />

        <div className="-mt-2 text-right">
          <Link
            to="/forgot-password"
            className="text-sm font-medium text-pine-700 underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <button type="submit" className="btn-primary w-full" disabled={submitting}>
          {submitting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthShell>
  )
}
