import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChartLine, KeyRound, LoaderCircle, Pencil, Search, Trash2, UserPlus } from 'lucide-react'
import AppShell from '../components/AppShell'
import { Alert } from '../components/FormControls'
import { DeleteNewUserDialog, LoginDialog, NewUserDialog } from '../components/NewUserDialogs'
import { useAuth } from '../context/useAuth'
import { ageFrom, formatDay, listNewUsers } from '../lib/new-users'
import { ROLE_LABELS } from '../lib/roles'

export default function NewUsers() {
  const { user, profile } = useAuth()
  const isAdmin = profile?.role === 'super_admin'
  const [people, setPeople] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState('all')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [login, setLogin] = useState(null)

  const load = useCallback(
    () =>
      listNewUsers()
        .then((rows) => {
          setPeople(rows)
          setLoadError('')
        })
        .catch((error) => setLoadError(error.message))
        .finally(() => setLoading(false)),
    [],
  )

  useEffect(() => {
    document.title = 'New Users · H&H NutriPulse'
    void load()
  }, [load])

  const isMine = useCallback((p) => p.referred_by_id === user?.id, [user?.id])
  const scopes = [
    { value: 'all', label: 'All', count: people.length },
    { value: 'direct', label: 'Direct', count: people.filter(isMine).length },
    { value: 'team', label: isAdmin ? 'Others' : 'Team', count: people.filter((p) => !isMine(p)).length },
  ]

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return people.filter((p) => {
      if (scope === 'direct' && !isMine(p)) return false
      if (scope === 'team' && isMine(p)) return false
      return !q || [p.full_name, p.mobile, p.referrer?.full_name].some((v) => v?.toLowerCase().includes(q))
    })
  }, [people, query, scope, isMine])

  function done(message) {
    setAdding(false)
    setEditing(null)
    setDeleting(null)
    setLogin(null)
    setNotice(message)
    void load()
  }

  return (
    <AppShell wide>
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-pine-700 uppercase">{ROLE_LABELS[profile?.role]}</p>
          <h1 className="mt-2 font-display text-4xl leading-tight font-medium text-pine-950">New Users</h1>
          <p className="mt-1 text-sm text-muted">People on a trial or their first month, with their body-parameter history.</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => setAdding(true)}>
          <UserPlus className="size-4" aria-hidden="true" /> Add New User
        </button>
      </section>

      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {loadError ? <Alert>{loadError}</Alert> : null}

      <section className="rounded-3xl bg-white shadow-sm ring-1 ring-pine-950/10">
        <div className="flex flex-col gap-3 border-b border-pine-950/10 p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by who referred them">
            {scopes.map((s) => (
              <button
                key={s.value}
                type="button"
                aria-pressed={scope === s.value}
                onClick={() => setScope(s.value)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                  scope === s.value
                    ? 'bg-pine-800 text-white ring-pine-800'
                    : 'bg-white text-pine-900 ring-pine-950/15 hover:bg-pine-50'
                }`}
              >
                {s.label} <span className="opacity-70">{s.count}</span>
              </button>
            ))}
          </div>
          <label className="relative sm:ml-auto sm:w-80">
            <span className="sr-only">Search New Users</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              className="field pl-9"
              placeholder="Search name, phone or referrer"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>

        {loading ? (
          <p className="flex items-center justify-center gap-2 p-10 text-sm text-muted">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading New Users…
          </p>
        ) : visible.length === 0 ? (
          loadError ? null : (
            <p className="p-10 text-center text-sm text-muted">
              {people.length === 0 ? 'No New Users yet. Add your first one.' : 'No one matches these filters.'}
            </p>
          )
        ) : (
          <ul className="divide-y divide-pine-950/5">
            {visible.map((p) => (
              <PersonRow
                key={p.id}
                person={p}
                canEdit={isAdmin || isMine(p)}
                onLogin={() => setLogin(p)}
                onEdit={() => setEditing(p)}
                onDelete={() => setDeleting(p)}
              />
            ))}
          </ul>
        )}
      </section>

      {login ? <LoginDialog person={login} onClose={() => setLogin(null)} onSaved={done} /> : null}
      {adding ? <NewUserDialog onClose={() => setAdding(false)} onSaved={done} /> : null}
      {editing ? <NewUserDialog person={editing} onClose={() => setEditing(null)} onSaved={done} /> : null}
      {deleting ? <DeleteNewUserDialog person={deleting} onClose={() => setDeleting(null)} onDeleted={done} /> : null}
    </AppShell>
  )
}

function PersonRow({ person: p, canEdit, onLogin, onEdit, onDelete }) {
  const age = ageFrom(p.date_of_birth)
  const latest = p.latest?.[0]
  const button = 'btn-secondary flex-1 px-2.5 py-1.5 text-xs whitespace-nowrap lg:flex-none'
  return (
    <li className="grid gap-3 p-4 hover:bg-sand-50/60 sm:px-5 lg:grid-cols-[1.1fr_1.4fr_0.9fr_25rem] lg:items-center">
      <div className="min-w-0">
        <Link to={`/new-users/${p.id}`} className="font-semibold text-pine-950 underline-offset-4 hover:underline">
          {p.full_name}
        </Link>
        <p className="text-xs text-muted">{[p.mobile, age !== null && `Age ${age}`, p.profession].filter(Boolean).join(' · ')}</p>
      </div>
      <div className="text-sm">
        <p className="text-ink">{p.booked_program ?? 'No programme set'}</p>
        <p className="text-xs text-muted">
          Walked in {formatDay(p.walked_in_on)}
          {p.referrer ? ` · Referred by ${p.referrer.full_name} (${ROLE_LABELS[p.referrer.role]})` : ''}
          {p.acquisition_method ? ` · ${p.acquisition_method}` : ''}
        </p>
      </div>
      <div className="text-sm">
        {latest ? (
          <>
            <p className="text-ink">
              {[latest.weight_kg && `${latest.weight_kg} kg`, latest.bmi && `BMI ${latest.bmi}`].filter(Boolean).join(' · ') ||
                'Reading saved'}
            </p>
            <p className="text-xs text-muted">Measured {formatDay(latest.measured_on)}</p>
          </>
        ) : (
          <p className="text-xs text-muted">No readings yet</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2 lg:flex-nowrap lg:justify-end">
        <Link to={`/new-users/${p.id}`} className={button}>
          <ChartLine className="size-3.5" aria-hidden="true" /> History
        </Link>
        {canEdit ? (
          <>
            <button type="button" className={button} onClick={onLogin} aria-label={`${p.email ? 'Login for' : 'Enable login for'} ${p.full_name}`}>
              <KeyRound className="size-3.5" aria-hidden="true" /> {p.email ? 'Login' : 'Enable login'}
            </button>
            <button type="button" className={button} onClick={onEdit} aria-label={`Edit ${p.full_name}`}>
              <Pencil className="size-3.5" aria-hidden="true" /> Edit
            </button>
            <button type="button" className={`${button} text-red-700 hover:bg-red-50`} onClick={onDelete} aria-label={`Delete ${p.full_name}`}>
              <Trash2 className="size-3.5" aria-hidden="true" /> Delete
            </button>
          </>
        ) : null}
      </div>
    </li>
  )
}
