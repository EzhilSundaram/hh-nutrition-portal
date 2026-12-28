import { useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { Alert } from './FormControls'
import { getAttendance, trialProgress, weightChange } from '../lib/attendance'
import { formatDay, today } from '../lib/new-users'

/** A person's club visits and daily weights, newest first. */
export default function AttendanceHistory({ person }) {
  const [days, setDays] = useState(null)
  const [error, setError] = useState('')
  const [all, setAll] = useState(false)

  useEffect(() => {
    let active = true
    getAttendance(person.id)
      .then((rows) => active && setDays(rows))
      .catch((err) => active && setError(err.message))
    return () => {
      active = false
    }
  }, [person.id])

  const visits = (days ?? []).filter((d) => d.place === 'club')
  const weights = (days ?? []).filter((d) => d.weight_kg != null)
  const month = today().slice(0, 7)
  const change = weights.length > 1 ? weightChange(weights[0].weight_kg, weights.at(-1).weight_kg) : null
  const trial = trialProgress(person.role, person.booked_program, visits.length)
  const stats = [
    ['Visits this month', visits.filter((d) => d.day.startsWith(month)).length],
    ['All visits', visits.length, trial],
    ['Last visit', formatDay(visits[0]?.day)],
    ['Latest weight', weights[0] ? `${weights[0].weight_kg} kg` : '—', change && (change === 'No change' ? change : `${change} since first`)],
  ]

  return (
    <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-pine-950/10 sm:p-7">
      <h2 className="font-display text-2xl font-medium text-pine-950">Attendance</h2>
      {error ? (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      {!days && !error ? (
        <p className="flex items-center gap-2 py-6 text-sm text-muted">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading…
        </p>
      ) : null}
      {days?.length === 0 ? <p className="mt-3 text-sm text-muted">No attendance yet.</p> : null}
      {days?.length ? (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map(([label, value, extra]) => (
              <div key={label} className="rounded-2xl bg-sand-50 px-4 py-3 ring-1 ring-pine-950/5">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="mt-0.5 text-lg font-semibold text-pine-950 tabular-nums">
                  {value}
                  {extra ? <span className="block text-xs font-normal text-muted">{extra}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
          <ul className="mt-4 divide-y divide-pine-950/5 text-sm">
            {(all ? days : days.slice(0, 7)).map((d) => {
              const before = weights.find((w) => w.day < d.day)
              const diff = weightChange(d.weight_kg, before?.weight_kg)
              return (
                <li key={d.day} className="flex items-center gap-3 py-2.5">
                  <span className="w-28 font-medium text-pine-950">{formatDay(d.day)}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${d.place === 'club' ? 'bg-pine-100 text-pine-900' : 'bg-sand-100 text-muted'}`}
                  >
                    {d.place === 'club' ? 'Club' : 'Home'}
                  </span>
                  <span className="ml-auto text-right tabular-nums">
                    {d.weight_kg != null ? `${d.weight_kg} kg` : '—'}
                    {diff ? <span className="block text-xs text-muted">{diff}</span> : null}
                  </span>
                </li>
              )
            })}
          </ul>
          {days.length > 7 ? (
            <button type="button" className="mt-2 text-sm font-semibold text-pine-700 hover:underline" onClick={() => setAll(!all)}>
              {all ? 'Show less' : `Show all ${days.length} days`}
            </button>
          ) : null}
        </>
      ) : null}
    </section>
  )
}
