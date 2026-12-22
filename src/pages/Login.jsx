import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import AuthShell from '../components/AuthShell'
import FullScreenLoader from '../components/FullScreenLoader'
import { Alert, Field, PasswordField } from '../components/FormControls'
import { useAuth } from '../context/useAuth'
import { signInWithMobile } from '../lib/api'
import { loginIdError, parseLoginId } from '../lib/login-id'
import { supabase } from '../lib/supabase'

const EMPTY = { loginId: '', password: '' }

function validate(values) {
  const errors = {}
  const idError = loginIdError(values.loginId)
  if (idError) errors.loginId = idError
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
      const id = parseLoginId(values.loginId)
      if (id.type === 'mobile') {
        await signInWithMobile(id.value, values.password)
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: id.value, password: values.password })
        if (error?.code === 'invalid_credentials') throw new Error('Incorrect email/mobile number or password.')
        if (error) throw error
      }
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
      subtitle="Access is by invitation from H&H Nutrition Center. Sign in with your email or mobile number."
    >
      <form className="space-y-5" onSubmit={handleSubmit} noValidate>
        {formError ? <Alert>{formError}</Alert> : null}

        <Field id="loginId" label="Email or mobile number" error={errors.loginId}>
          <input
            id="loginId"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="field"
            placeholder="you@email.com or 98765 43210"
            value={values.loginId}
            onChange={update('loginId')}
            aria-invalid={Boolean(errors.loginId)}
            aria-describedby={errors.loginId ? 'loginId-error' : undefined}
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
