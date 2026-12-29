import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarCheck, ClipboardList, Handshake, HeartPulse, PhoneCall, Sprout, Users, Utensils } from 'lucide-react'
import AppShell from '../components/AppShell'
import RoleBadge from '../components/RoleBadge'
import { Alert } from '../components/FormControls'
import { useAuth } from '../context/useAuth'
import { realEmail } from '../lib/login-id'
import { displayName, ROLE_LABELS } from '../lib/roles'

const PLACEHOLDERS = {
  associate: {
    title: 'Associate workspace',
    body: 'Referrals, parties, and the people you bring in will live here.',
    icon: Handshake,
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
  const { user, profile, profileError } = useAuth()
  const name = displayName(profile, user)
  const placeholder = PLACEHOLDERS[profile?.role]

  useEffect(() => {
    document.title = 'Dashboard · H&H NutriPulse'
  }, [])

  return (
    <AppShell>
        <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-pine-950/10 sm:p-8">
          <p className="text-xs font-semibold tracking-[0.18em] text-pine-700 uppercase">Your account</p>
          <h1 className="mt-2 font-display text-4xl leading-tight font-medium text-pine-950">{name}</h1>
          <p className="mt-2 text-sm text-muted">{realEmail(user?.email) ?? profile?.mobile}</p>
          <Link to="/set-password?reset=1" className="mt-1 inline-block text-sm font-medium text-pine-700 underline-offset-4 hover:underline">
            Change password
          </Link>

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

        {['coach', 'super_admin'].includes(profile?.role) ? (
          <>
            <LinkCard to="/attendance" title="Attendance" icon={CalendarCheck}>
              Mark who came to the club today, and record their weight.
            </LinkCard>
            <LinkCard to="/food" title="Food tracking" icon={Utensils}>
              Check each person's food plan, and mark every step done or missed.
            </LinkCard>
            <LinkCard to="/activities" title="Activities" icon={Handshake}>
              Record camps, parties and invites, and the people you meet there.
            </LinkCard>
            <LinkCard to="/follow-ups" title="Follow-ups" icon={PhoneCall}>
              Call the people you met, and connect them to the club.
            </LinkCard>
            <LinkCard to="/new-users" title="New Users" icon={Sprout}>
              Add people on a trial, book their programme, and track their body parameters over time.
            </LinkCard>
          </>
        ) : null}
        {['associate', 'coach', 'super_admin'].includes(profile?.role) ? (
          <LinkCard to="/readings" title="Weekly readings" icon={ClipboardList}>
            See who is due this week, record body parameters, and leave recommendations.
          </LinkCard>
        ) : null}
        {profile ? (
          <LinkCard to="/my-progress" title="My progress" icon={HeartPulse}>
            Add your body parameters and details, and see your notes and recommendation.
          </LinkCard>
        ) : null}
        {profile?.role === 'super_admin' ? (
          <LinkCard to="/members" title="Members" icon={Users}>
            Invite people, see who has accepted, edit details, re-send invites, or remove access.
          </LinkCard>
        ) : null}

        {placeholder ? (
          <RolePlaceholder title={placeholder.title} body={placeholder.body} icon={placeholder.icon} />
        ) : null}
    </AppShell>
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

function LinkCard({ to, title, icon: Icon, children }) {
  return (
    <Link
      to={to}
      className="group flex items-center justify-between gap-4 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-pine-950/10 transition hover:ring-pine-700/40 sm:p-8"
    >
      <span className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-pine-800 text-white">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <span>
          <span className="block font-display text-2xl font-medium text-pine-950">{title}</span>
          <span className="mt-1 block text-sm leading-6 text-muted">{children}</span>
        </span>
      </span>
      <ArrowRight className="size-5 shrink-0 text-pine-700 transition group-hover:translate-x-1" aria-hidden="true" />
    </Link>
  )
}
