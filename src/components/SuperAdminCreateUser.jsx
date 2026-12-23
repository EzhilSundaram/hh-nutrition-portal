import { useEffect, useState } from 'react'
import { LoaderCircle, UserPlus } from 'lucide-react'
import { Alert, Field, PasswordField } from './FormControls'
import { LoginWayPicker } from './NewUserDialogs'
import { useAuth } from '../context/useAuth'
import { callApi } from '../lib/api'
import { parseLoginId } from '../lib/login-id'
import { supabase } from '../lib/supabase'
import {
  ACQUISITION_METHODS,
  BUSINESS_INTERESTS,
  CREATABLE_ROLES,
  REFERRER_ROLES,
  ROLE_LABELS,
} from '../lib/roles'

const EMPTY = {
  full_name: '',
  login_way: 'email',
  email: '',
  password: '',
  mobile: '',
  role: '',
  referred_by_id: '',
  acquisition_method: '',
  profession: '',
  health_condition: '',
  business_interest: '',
}

function validate(values) {
  const errors = {}
  if (!values.full_name.trim()) errors.full_name = 'Full name is required.'

  const email = values.email.trim()
  if (values.login_way === 'password') {
    if (values.password.length < 8) errors.password = 'Use at least 8 characters.'
  } else if (!email) errors.email = 'Email is required.'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Enter a valid email address.'

  const digits = values.mobile.replace(/\D/g, '')
  if (!values.mobile.trim()) errors.mobile = 'Mobile number is required.'
  else if (parseLoginId(digits)?.type !== 'mobile') errors.mobile = 'Enter a 10-digit mobile number.'

  if (!values.role) errors.role = 'Choose a role.'
  if (!values.referred_by_id) errors.referred_by_id = 'Choose who referred this member.'
  if (!values.acquisition_method) errors.acquisition_method = 'Choose how they joined.'
  if (!values.business_interest) errors.business_interest = 'Choose a business interest.'

  return errors
}

export default function SuperAdminCreateUser({ onCreated, embedded = false } = {}) {
  const { profile } = useAuth()
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [referrers, setReferrers] = useState([])
  const [referrersError, setReferrersError] = useState('')
  const [loadingReferrers, setLoadingReferrers] = useState(true)

  const isSuperAdmin = profile?.role === 'super_admin'

  useEffect(() => {
    if (!isSuperAdmin) return undefined

    let active = true

    supabase
      .from('profiles')
      .select('id, full_name, email, role')
      .in('role', REFERRER_ROLES)
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          setReferrersError(error.message)
          setReferrers([])
          return
        }

        const order = { super_admin: 0, coach: 1, associate: 2 }
        const next = [...(data ?? [])].sort((a, b) => {
          const byRole = (order[a.role] ?? 9) - (order[b.role] ?? 9)
          if (byRole !== 0) return byRole
          return (a.full_name || a.email || '').localeCompare(b.full_name || b.email || '')
        })
        setReferrers(next)
      })
      .finally(() => {
        if (active) setLoadingReferrers(false)
      })

    return () => {
      active = false
    }
  }, [isSuperAdmin])

  if (!isSuperAdmin) return null

  function update(field) {
    return (event) => {
      setValues((current) => ({ ...current, [field]: event.target.value }))
      setErrors((current) => ({ ...current, [field]: undefined }))
      setFormError('')
      setSuccess('')
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = validate(values)
    setErrors(nextErrors)
    setSuccess('')
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    setFormError('')

    try {
      const body = await callApi('/api/create-user', {
        method: 'POST',
        body: {
          full_name: values.full_name.trim(),
          ...(values.login_way === 'password'
            ? { password: values.password }
            : { email: values.email.trim().toLowerCase() }),
          mobile: values.mobile.trim(),
          role: values.role,
          referred_by_id: values.referred_by_id,
          acquisition_method: values.acquisition_method,
          profession: values.profession.trim(),
          health_condition: values.health_condition.trim(),
          business_interest: values.business_interest,
        },
      })

      setSuccess(body.message || 'Member added.')
      setValues(EMPTY)
      onCreated?.(body.message)
    } catch (error) {
      setFormError(error.message || 'Could not create the user.')
    } finally {
      setSubmitting(false)
    }
  }

  const form = (
      <form className={embedded ? 'space-y-8' : 'mt-6 space-y-8'} onSubmit={handleSubmit} noValidate>
        {formError ? <Alert>{formError}</Alert> : null}
        {success ? <Alert tone="success">{success}</Alert> : null}
        {referrersError ? <Alert>{referrersError}</Alert> : null}

        <fieldset className="space-y-4">
          <legend className="text-sm font-semibold text-pine-900">Member</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="full_name" label="Full name" error={errors.full_name}>
              <input
                id="full_name"
                className="field"
                autoComplete="name"
                value={values.full_name}
                onChange={update('full_name')}
                aria-invalid={Boolean(errors.full_name)}
                aria-describedby={errors.full_name ? 'full_name-error' : undefined}
              />
            </Field>
            <Field id="mobile" label="Mobile" error={errors.mobile}>
              <input
                id="mobile"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                className="field"
                placeholder="+91 98765 43210"
                value={values.mobile}
                onChange={update('mobile')}
                aria-invalid={Boolean(errors.mobile)}
                aria-describedby={errors.mobile ? 'mobile-error' : undefined}
              />
            </Field>
            <Field id="role" label="Role" error={errors.role}>
              <select
                id="role"
                className="field"
                value={values.role}
                onChange={update('role')}
                aria-invalid={Boolean(errors.role)}
                aria-describedby={errors.role ? 'role-error' : undefined}
              >
                <option value="">Select a role</option>
                {CREATABLE_ROLES.map((role) => (
                  <option key={role.value} value={role.value}>
                    {role.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-sm font-semibold text-pine-900">Login</legend>
          <LoginWayPicker
            value={values.login_way}
            onChange={(way) => {
              setValues((current) => ({ ...current, login_way: way }))
              setErrors((current) => ({ ...current, email: undefined, password: undefined }))
              setFormError('')
            }}
          />
          {values.login_way === 'password' ? (
            <PasswordField
              id="new-member-password"
              label="Password · கடவுச்சொல்"
              autoComplete="new-password"
              hint="At least 8 characters. Tell them in person: it isn't sent or shown again."
              value={values.password}
              onChange={update('password')}
              error={errors.password}
            />
          ) : (
            <Field id="email" label="Email" error={errors.email}>
              <input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="off"
                className="field"
                value={values.email}
                onChange={update('email')}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'email-error' : undefined}
              />
            </Field>
          )}
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-sm font-semibold text-pine-900">Attribution</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id="referred_by_id"
              label="Referred by"
              error={errors.referred_by_id}
              hint={loadingReferrers ? 'Loading coaches, associates, and super admins…' : undefined}
            >
              <select
                id="referred_by_id"
                className="field"
                value={values.referred_by_id}
                onChange={update('referred_by_id')}
                disabled={loadingReferrers}
                aria-invalid={Boolean(errors.referred_by_id)}
                aria-describedby={
                  errors.referred_by_id
                    ? 'referred_by_id-error'
                    : loadingReferrers
                      ? 'referred_by_id-hint'
                      : undefined
                }
              >
                <option value="">Select a referrer</option>
                {referrers.map((person) => {
                  const name = person.full_name?.trim() || person.email || 'Unnamed member'
                  return (
                    <option key={person.id} value={person.id}>
                      {name} · {ROLE_LABELS[person.role] ?? person.role}
                    </option>
                  )
                })}
              </select>
            </Field>
            <Field id="acquisition_method" label="Acquisition method" error={errors.acquisition_method}>
              <select
                id="acquisition_method"
                className="field"
                value={values.acquisition_method}
                onChange={update('acquisition_method')}
                aria-invalid={Boolean(errors.acquisition_method)}
                aria-describedby={errors.acquisition_method ? 'acquisition_method-error' : undefined}
              >
                <option value="">Select a method</option>
                {ACQUISITION_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-sm font-semibold text-pine-900">Background</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="profession" label="Profession">
              <input
                id="profession"
                className="field"
                value={values.profession}
                onChange={update('profession')}
              />
            </Field>
            <Field id="business_interest" label="Business interest" error={errors.business_interest}>
              <select
                id="business_interest"
                className="field"
                value={values.business_interest}
                onChange={update('business_interest')}
                aria-invalid={Boolean(errors.business_interest)}
                aria-describedby={errors.business_interest ? 'business_interest-error' : undefined}
              >
                <option value="">Select an answer</option>
                {BUSINESS_INTERESTS.map((interest) => (
                  <option key={interest} value={interest}>
                    {interest}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field id="health_condition" label="Health / wellness focus">
            <textarea
              id="health_condition"
              className="field min-h-28 resize-y"
              value={values.health_condition}
              onChange={update('health_condition')}
            />
          </Field>
        </fieldset>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-5 text-muted">
            Super Admins, coaches, and associates can be chosen as the referrer.
          </p>
          <button type="submit" className="btn-primary sm:min-w-40" disabled={submitting}>
            {submitting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
            {submitting ? 'Saving…' : values.login_way === 'password' ? 'Add member' : 'Send invite'}
          </button>
        </div>
      </form>
  )

  if (embedded) return form

  return (
    <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-pine-950/10 sm:p-7">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-pine-800 text-white">
          <UserPlus className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-2xl font-medium text-pine-950">Invite a member</h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            Creates their login and saves their profile.
          </p>
        </div>
      </div>

      {form}
    </section>
  )
}
