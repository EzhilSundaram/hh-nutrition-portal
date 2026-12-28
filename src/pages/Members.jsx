import { useCallback, useEffect, useMemo, useState } from 'react'
import { KeyRound, LoaderCircle, Pencil, RefreshCw, Search, Send, Trash2, UserPlus } from 'lucide-react'
import AppShell from '../components/AppShell'
import Modal from '../components/Modal'
import { LoginDialog } from '../components/NewUserDialogs'
import RoleBadge from '../components/RoleBadge'
import SuperAdminCreateUser from '../components/SuperAdminCreateUser'
import { Alert, Field } from '../components/FormControls'
import { useAuth } from '../context/useAuth'
import { callApi } from '../lib/api'
import { realEmail } from '../lib/login-id'
import { ACQUISITION_METHODS, BUSINESS_INTERESTS, CREATABLE_ROLES, ROLE_LABELS } from '../lib/roles'

const STATUS = {
  invited: { label: 'Invited', hint: 'Invite not accepted yet', style: 'bg-gold-100 text-gold-700 ring-gold-700/15' },
  active: { label: 'Active', hint: 'Has signed in', style: 'bg-pine-100 text-pine-800 ring-pine-800/10' },
  not_signed_in: {
    label: 'Not signed in',
    hint: 'Login ready, never used',
    style: 'bg-sky-100 text-sky-900 ring-sky-900/10',
  },
  no_profile: {
    label: 'No profile',
    hint: 'Login left over from a failed invite',
    style: 'bg-red-50 text-red-800 ring-red-800/15',
  },
  no_login: { label: 'No login', hint: 'Added by a Coach, without a portal login', style: 'bg-sand-100 text-ink ring-pine-950/10' },
}

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'invited', label: 'Invited' },
  { value: 'active', label: 'Active' },
  { value: 'not_signed_in', label: 'Not signed in' },
  { value: 'attention', label: 'Needs attention' },
]

const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const formatDate = (value) => (value ? dateFormat.format(new Date(value)) : null)

function statusDetail(member) {
  if (member.status === 'invited' && member.invited_at) return `Invited ${formatDate(member.invited_at)}`
  if (member.last_sign_in_at) return `Last sign-in ${formatDate(member.last_sign_in_at)}`
  if (member.created_at) return `Added ${formatDate(member.created_at)}`
  return null
}

function matchesFilter(member, filter) {
  if (filter === 'all') return true
  if (filter === 'attention') return member.status === 'no_profile' || (member.status === 'no_login' && member.role !== 'nu')
  return member.status === filter
}

function StatusBadge({ member }) {
  const status = STATUS[member.status] ?? STATUS.active
  return (
    <span
      title={status.hint}
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 whitespace-nowrap text-[11px] font-semibold tracking-wide ring-1 ${status.style}`}
    >
      {status.label}
    </span>
  )
}

function referrerText(member) {
  if (!member.referrer) return '—'
  return `${member.referrer.full_name || 'Unnamed'} (${ROLE_LABELS[member.referrer.role] ?? member.referrer.role})`
}

export default function Members() {
  const { user } = useAuth()
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [roleFilter, setRoleFilter] = useState('all')
  const [inviting, setInviting] = useState(false)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [login, setLogin] = useState(null)
  const [resendingId, setResendingId] = useState(null)

  useEffect(() => {
    document.title = 'Members · H&H NutriPulse'
  }, [])

  // Fetches the list; state changes only after the reply arrives.
  const fetchMembers = useCallback(
    () =>
      callApi('/api/members')
        .then(({ members: rows }) => {
          setMembers(rows ?? [])
          setLoadError('')
        })
        .catch((error) => setLoadError(error.message))
        .finally(() => setLoading(false)),
    [],
  )

  useEffect(() => {
    let active = true
    callApi('/api/members')
      .then(({ members: rows }) => active && setMembers(rows ?? []))
      .catch((error) => active && setLoadError(error.message))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [])

  function load() {
    setLoading(true)
    fetchMembers()
  }

  const counts = useMemo(() => {
    const result = {}
    for (const f of FILTERS) result[f.value] = members.filter((m) => matchesFilter(m, f.value)).length
    return result
  }, [members])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return members.filter((m) => {
      if (!matchesFilter(m, filter)) return false
      if (roleFilter !== 'all' && m.role !== roleFilter) return false
      if (!q) return true
      return [m.full_name, realEmail(m.email), m.mobile, m.hh_id, m.referrer?.full_name].some((v) => v?.toLowerCase().includes(q))
    })
  }, [members, query, filter, roleFilter])

  async function resend(member) {
    setResendingId(member.id)
    setNotice(null)
    try {
      const { message } = await callApi(`/api/members?id=${member.id}&action=resend`, { method: 'POST' })
      setNotice({ tone: 'success', text: message })
    } catch (error) {
      setNotice({ tone: 'error', text: error.message })
    } finally {
      setResendingId(null)
    }
  }

  function done(message) {
    setNotice({ tone: 'success', text: message })
    load()
  }

  const leaders = members.filter((m) => ['super_admin', 'coach', 'associate'].includes(m.role))

  return (
    <AppShell wide>
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-pine-700 uppercase">Super Admin</p>
          <h1 className="mt-2 font-display text-4xl leading-tight font-medium text-pine-950">Members</h1>
          <p className="mt-1 text-sm text-muted">
            Everyone with a portal login: invite, edit, re-send invites, or remove access.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-secondary" onClick={load} disabled={loading} aria-label="Refresh list">
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button type="button" className="btn-primary" onClick={() => setInviting(true)}>
            <UserPlus className="size-4" aria-hidden="true" />
            Add member
          </button>
        </div>
      </section>

      {notice ? <Alert tone={notice.tone}>{notice.text}</Alert> : null}
      {loadError ? <Alert>{loadError}</Alert> : null}

      <section className="rounded-3xl bg-white shadow-sm ring-1 ring-pine-950/10">
        <div className="flex flex-col gap-3 border-b border-pine-950/10 p-4 sm:p-5">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter by status">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                role="tab"
                aria-selected={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                  filter === f.value
                    ? 'bg-pine-800 text-white ring-pine-800'
                    : 'bg-white text-pine-900 ring-pine-950/15 hover:bg-pine-50'
                }`}
              >
                {f.label} <span className="opacity-70">{counts[f.value] ?? 0}</span>
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
            <label className="relative">
              <span className="sr-only">Search members</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                className="field pl-9"
                placeholder="Search name, email, mobile or referrer"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <label>
              <span className="sr-only">Filter by role</span>
              <select className="field" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                <option value="all">All roles</option>
                {Object.entries(ROLE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {loading && members.length === 0 ? (
          <p className="flex items-center justify-center gap-2 p-10 text-sm text-muted">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading members…
          </p>
        ) : visible.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted">
            {members.length === 0 ? 'No members yet. Invite your first one.' : 'No members match these filters.'}
          </p>
        ) : (
          <>
            {/* Wide screens: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="text-xs tracking-wide text-muted uppercase">
                  <tr className="border-b border-pine-950/10">
                    <th className="px-5 py-3 font-semibold">Member</th>
                    <th className="px-3 py-3 font-semibold">Mobile</th>
                    <th className="px-3 py-3 font-semibold">Role</th>
                    <th className="px-3 py-3 font-semibold">Referred by</th>
                    <th className="px-3 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((m) => (
                    <tr key={m.id} className="border-b border-pine-950/5 last:border-0 hover:bg-sand-50/60">
                      <td className="px-5 py-3">
                        <p className="font-semibold text-pine-950">{m.full_name || 'Unnamed'}</p>
                        <p className="text-xs text-muted">{realEmail(m.email) ?? 'No email'}</p>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-ink">{m.mobile || '—'}</td>
                      <td className="px-3 py-3">{m.role ? <RoleBadge role={m.role} /> : '—'}</td>
                      <td className="px-3 py-3 text-ink">{referrerText(m)}</td>
                      <td className="px-3 py-3">
                        <StatusBadge member={m} />
                        <p className="mt-1 text-xs whitespace-nowrap text-muted">{statusDetail(m)}</p>
                      </td>
                      <td className="px-5 py-3">
                        <RowActions
                          member={m}
                          isSelf={m.id === user?.id}
                          resending={resendingId === m.id}
                          onEdit={() => setEditing(m)}
                          onLogin={() => setLogin(m)}
                          onResend={() => resend(m)}
                          onDelete={() => setDeleting(m)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Phones: cards */}
            <ul className="divide-y divide-pine-950/5 md:hidden">
              {visible.map((m) => (
                <li key={m.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-pine-950">{m.full_name || 'Unnamed'}</p>
                      <p className="truncate text-xs text-muted">{realEmail(m.email) ?? 'No email'}</p>
                    </div>
                    <StatusBadge member={m} />
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-muted">Role</dt>
                      <dd className="mt-1">{m.role ? <RoleBadge role={m.role} /> : '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Mobile</dt>
                      <dd className="mt-1 text-ink">{m.mobile || '—'}</dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-muted">Referred by</dt>
                      <dd className="mt-1 text-ink">{referrerText(m)}</dd>
                    </div>
                  </dl>
                  <p className="text-xs text-muted">{statusDetail(m)}</p>
                  <RowActions
                    member={m}
                    isSelf={m.id === user?.id}
                    resending={resendingId === m.id}
                    onEdit={() => setEditing(m)}
                    onLogin={() => setLogin(m)}
                    onResend={() => resend(m)}
                    onDelete={() => setDeleting(m)}
                    stretch
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {inviting ? (
        <Modal
          title="Add a member"
          description="Creates their login and saves their profile. Email them a link, or set a password if they have no email."
          onClose={() => setInviting(false)}
        >
          <SuperAdminCreateUser
            embedded
            onCreated={(message) => {
              setInviting(false)
              done(message)
            }}
          />
        </Modal>
      ) : null}

      {editing ? (
        <EditMemberDialog
          member={editing}
          leaders={leaders}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null)
            done(message)
          }}
        />
      ) : null}

      {login ? (
        <LoginDialog
          person={login}
          startWith="password"
          onClose={() => setLogin(null)}
          onSaved={(message) => {
            setLogin(null)
            done(message)
          }}
        />
      ) : null}

      {deleting ? (
        <DeleteMemberDialog
          member={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={(message) => {
            setDeleting(null)
            done(message)
          }}
        />
      ) : null}
    </AppShell>
  )
}

function RowActions({ member, isSelf, resending, onEdit, onLogin, onResend, onDelete, stretch = false }) {
  const joined = member.status === 'active' || member.status === 'not_signed_in'
  const canEdit = member.status !== 'no_profile'
  const hasEmail = Boolean(realEmail(member.email))
  const canSetLogin = member.status !== 'no_profile' && !isSelf && (['no_login', 'invited'].includes(member.status) || !hasEmail)
  const canResend = member.status !== 'no_login' && member.status !== 'no_profile' && !isSelf && hasEmail
  const canDelete = !isSelf && member.role !== 'super_admin'
  const base = `btn-secondary px-2.5 py-1.5 text-xs whitespace-nowrap ${stretch ? 'flex-1' : ''}`

  return (
    <div className={`flex flex-wrap gap-2 ${stretch ? '' : 'min-w-52 justify-end'}`}>
      {canEdit ? (
        <button type="button" className={base} onClick={onEdit} aria-label={`Edit ${member.full_name}`}>
          <Pencil className="size-3.5" aria-hidden="true" /> Edit
        </button>
      ) : null}
      {canSetLogin ? (
        <button type="button" className={base} onClick={onLogin} aria-label={`${member.status === 'no_login' ? 'Enable login for' : member.status === 'invited' ? 'Set password for' : 'Login for'} ${member.full_name}`}>
          <KeyRound className="size-3.5" aria-hidden="true" /> {member.status === 'no_login' ? 'Enable login' : member.status === 'invited' ? 'Set password' : 'Login'}
        </button>
      ) : null}
      {canResend ? (
        <button
          type="button"
          className={base}
          onClick={onResend}
          disabled={resending}
          title={joined ? 'They have joined, so this sends a password reset link' : 'Send a fresh invite email'}
        >
          {resending ? (
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          ) : joined ? (
            <KeyRound className="size-3.5" aria-hidden="true" />
          ) : (
            <Send className="size-3.5" aria-hidden="true" />
          )}
          {joined ? 'Reset link' : 'Re-invite'}
        </button>
      ) : null}
      {canDelete ? (
        <button
          type="button"
          className={`${base} text-red-700 hover:bg-red-50`}
          onClick={onDelete}
          aria-label={`Delete ${member.full_name || member.email}`}
        >
          <Trash2 className="size-3.5" aria-hidden="true" /> Delete
        </button>
      ) : null}
    </div>
  )
}

function EditMemberDialog({ member, leaders, onClose, onSaved }) {
  const [values, setValues] = useState({
    full_name: member.full_name ?? '',
    mobile: member.mobile ?? '',
    role: member.role ?? '',
    referred_by_id: member.referred_by_id ?? '',
    acquisition_method: member.acquisition_method ?? '',
    business_interest: member.business_interest ?? '',
    profession: member.profession ?? '',
    health_condition: member.health_condition ?? '',
    hh_id: member.hh_id ?? '',
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const isSuperAdmin = member.role === 'super_admin'
  const roleChanged = values.role !== member.role

  const update = (field) => (event) => {
    setValues((current) => ({ ...current, [field]: event.target.value }))
    setError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const { message } = await callApi(`/api/members?id=${member.id}`, { method: 'PATCH', body: values })
      onSaved(message)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <Modal title={`Edit ${member.full_name || 'member'}`} description={realEmail(member.email)} onClose={onClose} busy={saving}>
      <form className="space-y-5" onSubmit={handleSubmit} noValidate>
        {error ? <Alert>{error}</Alert> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="edit-name" label="Full name">
            <input id="edit-name" className="field" value={values.full_name} onChange={update('full_name')} />
          </Field>
          <Field id="edit-mobile" label="Mobile">
            <input
              id="edit-mobile"
              type="tel"
              inputMode="tel"
              className="field"
              value={values.mobile}
              onChange={update('mobile')}
            />
          </Field>
          <Field
            id="edit-role"
            label="Role"
            hint={
              isSuperAdmin
                ? 'Super Admin roles are changed in Supabase.'
                : roleChanged
                  ? 'The change is saved in their role history.'
                  : undefined
            }
          >
            {isSuperAdmin ? (
              <input id="edit-role" className="field" value="Super Admin" readOnly disabled />
            ) : (
              <select id="edit-role" className="field" value={values.role} onChange={update('role')}>
                {CREATABLE_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field id="edit-referrer" label="Referred by">
            <select id="edit-referrer" className="field" value={values.referred_by_id} onChange={update('referred_by_id')}>
              <option value="">No referrer</option>
              {leaders
                .filter((l) => l.id !== member.id)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.full_name || l.email} · {ROLE_LABELS[l.role]}
                  </option>
                ))}
            </select>
          </Field>
          <Field id="edit-method" label="Acquisition method">
            <select id="edit-method" className="field" value={values.acquisition_method} onChange={update('acquisition_method')}>
              <option value="">Not set</option>
              {ACQUISITION_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </Field>
          <Field id="edit-interest" label="Business interest">
            <select id="edit-interest" className="field" value={values.business_interest} onChange={update('business_interest')}>
              <option value="">Not set</option>
              {BUSINESS_INTERESTS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </Field>
          <Field id="edit-profession" label="Profession">
            <input id="edit-profession" className="field" value={values.profession} onChange={update('profession')} />
          </Field>
          <Field id="edit-hh-id" label="HH ID" hint="Fill this in once they have signed up.">
            <input id="edit-hh-id" className="field" maxLength={40} autoComplete="off" value={values.hh_id} onChange={update('hh_id')} />
          </Field>
        </div>
        <Field id="edit-health" label="Health / wellness focus">
          <textarea
            id="edit-health"
            className="field min-h-24 resize-y"
            value={values.health_condition}
            onChange={update('health_condition')}
          />
        </Field>
        <p className="text-xs text-muted">Email can't be changed here. To use a new email, delete and re-invite.</p>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="btn-primary sm:min-w-36" disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function DeleteMemberDialog({ member, onClose, onDeleted }) {
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const name = member.full_name || member.email

  async function handleDelete() {
    setDeleting(true)
    setError('')
    try {
      const { message } = await callApi(`/api/members?id=${member.id}`, { method: 'DELETE' })
      onDeleted(message)
    } catch (err) {
      setError(err.message)
      setDeleting(false)
    }
  }

  return (
    <Modal title={`Delete ${name}?`} onClose={onClose} busy={deleting} size="sm">
      <div className="space-y-4 text-sm leading-6 text-ink">
        {error ? <Alert>{error}</Alert> : null}
        <p>
          This permanently removes <strong>{name}</strong>'s{' '}
          {member.email
            ? `login, profile and body history${realEmail(member.email) ? ` (${member.email})` : ''}. They won't be able to sign in.`
            : 'profile and any body history.'}{' '}
          <strong>This can't be undone.</strong>
        </p>
        {member.referral_count > 0 ? (
          <p className="rounded-xl bg-gold-100 px-3.5 py-3 text-gold-700">
            {member.referral_count} {member.referral_count === 1 ? 'person lists' : 'people list'} {name} as their
            referrer. They'll show "No referrer" afterwards. Consider changing {name}'s role instead.
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={deleting}>
            Cancel
          </button>
          <button type="button" className="btn-danger" onClick={handleDelete} disabled={deleting}>
            {deleting ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
            {deleting ? 'Deleting…' : 'Delete permanently'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
