import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, LoaderCircle, Plus } from 'lucide-react'
import { ActivityDialog } from '../components/ActivityDialogs'
import AppShell from '../components/AppShell'
import { Alert } from '../components/FormControls'
import { useAuth } from '../context/useAuth'
import { listActivities } from '../lib/activities'
import { formatDay } from '../lib/new-users'

/** Every outing the signed-in leader can see, newest first. */
export default function Activities() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [activities, setActivities] = useState(null)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    document.title = 'Activities · H&H NutriPulse'
    let active = true
    listActivities()
      .then((rows) => active && setActivities(rows))
      .catch((err) => active && setError(err.message))
    return () => {
      active = false
    }
  }, [])

  return (
    <AppShell wide>
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-4xl leading-tight font-medium text-pine-950">Activities</h1>
          <p className="mt-1 text-sm text-muted">Camps, parties and street invites, with the people you met at each one.</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden="true" /> New activity
        </button>
      </section>
      {error ? <Alert>{error}</Alert> : null}
      <section className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-pine-950/10">
        {!activities && !error ? (
          <p className="flex items-center justify-center gap-2 p-10 text-sm text-muted">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading…
          </p>
        ) : null}
        {activities?.length === 0 ? <p className="p-10 text-center text-sm text-muted">No activities yet. Add one, then add the people you met.</p> : null}
        <ul className="divide-y divide-pine-950/5">
          {activities?.map((a) => {
            const joined = a.contacts.filter((c) => c.status === 'Converted').length
            return (
              <li key={a.id}>
                <Link to={`/activities/${a.id}`} className="flex items-center gap-3 p-4 hover:bg-sand-50/60 sm:px-5">
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold text-pine-950">{a.kind}</span>
                    <span className="mt-0.5 block text-xs text-muted">
                      {[formatDay(a.held_on), a.host_name && `At ${a.host_name}'s house`, a.place, a.created_by_id !== user.id && a.coach?.full_name && `By ${a.coach.full_name}`].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="text-right text-xs text-muted">
                    <span className="block text-sm font-semibold text-pine-950">
                      {a.contacts.length} contact{a.contacts.length === 1 ? '' : 's'}
                    </span>
                    {joined ? `${joined} joined` : ''}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
                </Link>
              </li>
            )
          })}
        </ul>
      </section>
      {adding ? <ActivityDialog onClose={() => setAdding(false)} onSaved={(_, row) => navigate(`/activities/${row.id}`)} /> : null}
    </AppShell>
  )
}
