import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, LoaderCircle, Search } from 'lucide-react'
import AppShell from '../components/AppShell'
import RoleBadge from '../components/RoleBadge'
import { Alert } from '../components/FormControls'
import { useAuth } from '../context/useAuth'
import { daysSince, formatDay, isDue, listPeople } from '../lib/new-users'
import { ROLE_LABELS } from '../lib/roles'

/** Everyone the signed-in leader can see, longest without a reading first. */
export default function Readings() {
  const { user } = useAuth()
  const [people, setPeople] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [dueOnly, setDueOnly] = useState(false)

  useEffect(() => {
    document.title = 'Weekly readings · H&H NutriPulse'
    let active = true
    listPeople()
      .then((rows) => {
        if (!active) return
        const last = (p) => p.latest?.[0]?.measured_on ?? ''
        setPeople(rows.sort((a, b) => last(a).localeCompare(last(b))))
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [])

  const dueCount = people.filter((p) => isDue(p.latest?.[0])).length
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return people.filter(
      (p) =>
        (!role || p.role === role) &&
        (!dueOnly || isDue(p.latest?.[0])) &&
        (!q || [p.full_name, p.mobile].some((v) => v?.toLowerCase().includes(q))),
    )
  }, [people, query, role, dueOnly])

  return (
    <AppShell wide>
      <section>
        <h1 className="font-display text-4xl leading-tight font-medium text-pine-950">Weekly readings</h1>
        <p className="mt-1 text-sm text-muted">
          Body parameters are taken every week, for every role. Open a person to add a reading or a note.
        </p>
      </section>
      {error ? <Alert>{error}</Alert> : null}

      <section className="rounded-3xl bg-white shadow-sm ring-1 ring-pine-950/10">
        <div className="flex flex-col gap-3 border-b border-pine-950/10 p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="flex gap-2" role="group" aria-label="Filter by due">
            {[
              [false, 'All', people.length],
              [true, 'Due', dueCount],
            ].map(([value, label, count]) => (
              <button
                key={label}
                type="button"
                aria-pressed={dueOnly === value}
                onClick={() => setDueOnly(value)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                  dueOnly === value ? 'bg-pine-800 text-white ring-pine-800' : 'bg-white text-pine-900 ring-pine-950/15 hover:bg-pine-50'
                }`}
              >
                {label} <span className="opacity-70">{count}</span>
              </button>
            ))}
          </div>
          <select className="field sm:ml-auto sm:w-40" aria-label="Filter by role" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">All roles</option>
            {Object.entries(ROLE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <label className="relative sm:w-72">
            <span className="sr-only">Search people</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <input type="search" className="field pl-9" placeholder="Search name or phone" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>

        {loading ? (
          <p className="flex items-center justify-center gap-2 p-10 text-sm text-muted">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading…
          </p>
        ) : visible.length === 0 ? (
          error ? null : <p className="p-10 text-center text-sm text-muted">No one matches these filters.</p>
        ) : (
          <ul className="divide-y divide-pine-950/5">
            {visible.map((p) => {
              const latest = p.latest?.[0]
              const days = daysSince(latest?.measured_on)
              return (
                <li key={p.id}>
                  <Link to={`/readings/${p.id}`} className="flex items-center gap-3 p-4 hover:bg-sand-50/60 sm:px-5">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-pine-950">
                          {p.full_name}
                          {p.id === user.id ? ' (you)' : ''}
                        </span>
                        <RoleBadge role={p.role} />
                      </span>
                      <span className="mt-0.5 block text-xs text-muted">
                        {latest
                          ? [`Last reading ${formatDay(latest.measured_on)}`, latest.weight_kg && `${latest.weight_kg} kg`, latest.bmi && `BMI ${latest.bmi}`]
                              .filter(Boolean)
                              .join(' · ')
                          : 'No readings yet'}
                      </span>
                    </span>
                    {isDue(latest) ? (
                      <span className="rounded-full bg-gold-100 px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-gold-700 ring-1 ring-gold-700/15">
                        {days === null ? 'Due' : `Due · ${days} days`}
                      </span>
                    ) : null}
                    <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </AppShell>
  )
}
