import { useEffect, useState } from 'react'
import { Handshake, HeartPulse, LogOut, Sprout, Users } from 'lucide-react'
import Brand from '../components/Brand'
import RoleBadge from '../components/RoleBadge'
import SuperAdminCreateUser from '../components/SuperAdminCreateUser'
import { Alert } from '../components/FormControls'
import { useAuth } from '../context/useAuth'
import { displayName, ROLE_LABELS } from '../lib/roles'

const PLACEHOLDERS = {
  coach: {
    title: 'Coach workspace',
    body: 'Client follow-ups, camps, and team activity will live here.',
    icon: Users,
  },
  associate: {
    title: 'Associate workspace',
    body: 'Referrals, parties, and the people you bring in will live here.',
    icon: Handshake,
  },
  pu: {
    title: 'PU home',
    body: 'Program updates and your coach’s notes will live here.',
    icon: HeartPulse,
  },
  nu: {
    title: 'NU home',
    body: 'Program updates and your coach’s notes will live here.',
    icon: Sprout,
  },
}

function referrerLabel(profile) {
  if (!profile) return 'Profile details are still syncing.'
  if (profile.referrer) {
    const name = profile.referrer.full_name?.trim() || 'Unnamed member'
    const role = ROLE_LABELS[profile.referrer.role] ?? 'Member'
    return `${name} (${role})`
  }
  if (profile.referred_by_id) return 'Recorded, but that profile is not visible.'
  return 'None on file'
}

export default function Dashboard() {
  const { user, profile, profileError, signOut } = useAuth()
  const [signOutError, setSignOutError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const name = displayName(profile, user)
  const placeholder = PLACEHOLDERS[profile?.role]

  useEffect(() => {
    document.title = 'Dashboard · H&H NutriPulse'
  }, [])

  async function handleSignOut() {
    setSigningOut(true)
    setSignOutError('')
    try {
      await signOut()
    } catch (error) {
      setSignOutError(error.message || 'Unable to sign out.')
      setSigningOut(false)
    }
  }

  return (
    <div className="min-h-svh bg-sand-50">
      <header className="sticky top-0 z-20 border-b border-pine-950/10 bg-sand-50/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Brand compact />
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="min-w-0 text-right">
              <p className="max-w-[42vw] truncate text-sm font-semibold text-pine-950 sm:max-w-64">{name}</p>
              <div className="mt-1 flex justify-end">
                <RoleBadge role={profile?.role} />
              </div>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleSignOut}
              disabled={signingOut}
              aria-label={signingOut ? 'Signing out' : 'Sign out'}
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        {signOutError ? <Alert>{signOutError}</Alert> : null}

        <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-pine-950/10 sm:p-8">
          <p className="text-xs font-semibold tracking-[0.18em] text-pine-700 uppercase">Your account</p>
          <h1 className="mt-2 font-display text-4xl leading-tight font-medium text-pine-950">{name}</h1>
          {user?.email ? <p className="mt-2 text-sm text-muted">{user.email}</p> : null}

          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-sand-50 px-4 py-3 ring-1 ring-pine-950/5">
              <dt className="text-xs font-semibold tracking-wide text-muted uppercase">Role</dt>
              <dd className="mt-2">
                <RoleBadge role={profile?.role} />
              </dd>
            </div>
            <div className="rounded-2xl bg-sand-50 px-4 py-3 ring-1 ring-pine-950/5">
              <dt className="text-xs font-semibold tracking-wide text-muted uppercase">Referred by</dt>
              <dd className="mt-2 text-sm font-medium text-pine-950">{referrerLabel(profile)}</dd>
            </div>
          </dl>

          {profile == null && profileError ? (
            <div className="mt-5">
              <Alert>Your profile couldn't be loaded: {profileError}</Alert>
            </div>
          ) : null}
          {profile == null && !profileError ? (
            <p className="mt-5 text-sm text-muted">
              You are signed in, but no row was found in <span className="font-medium">public.profiles</span>.
            </p>
          ) : null}
        </section>

        {profile?.role === 'super_admin' ? <SuperAdminCreateUser /> : null}

        {placeholder ? (
          <RolePlaceholder title={placeholder.title} body={placeholder.body} icon={placeholder.icon} />
        ) : null}
      </main>
    </div>
  )
}

function RolePlaceholder({ title, body, icon: Icon }) {
  return (
    <section className="rounded-3xl border border-dashed border-pine-800/25 bg-pine-50/60 px-6 py-10 text-center">
      <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-white text-pine-800 shadow-sm ring-1 ring-pine-950/10">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <h2 className="mt-4 font-display text-2xl font-medium text-pine-950">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">{body}</p>
    </section>
  )
}
