import { useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { Alert } from './FormControls'
import { getFoodDays } from '../lib/food'
import { foodCounts, STEPS, stepName } from '../lib/food-rules'
import { formatDay } from '../lib/new-users'

/** What the coach marked each day, newest first. */
export default function FoodHistory({ person }) {
  const [days, setDays] = useState(null)
  const [error, setError] = useState('')
  const [all, setAll] = useState(false)

  useEffect(() => {
    let active = true
    getFoodDays(person.id)
      .then((rows) => active && setDays(rows))
      .catch((err) => active && setError(err.message))
    return () => {
      active = false
    }
  }, [person.id])

  return (
    <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-pine-950/10 sm:p-7">
      <h2 className="font-display text-2xl font-medium text-pine-950">Food tracking</h2>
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
      {days?.length === 0 ? <p className="mt-3 text-sm text-muted">Nothing marked yet.</p> : null}
      {days?.length ? (
        <ul className="mt-3 divide-y divide-pine-950/5 text-sm">
          {(all ? days : days.slice(0, 7)).map((d) => {
            const { done, missed } = foodCounts(d.steps)
            const missedNames = STEPS.filter((s) => d.steps[s.key] === false).map(stepName)
            return (
              <li key={d.day} className="py-2.5">
                <p className="flex flex-wrap items-baseline gap-x-3">
                  <span className="w-28 font-medium text-pine-950">{formatDay(d.day)}</span>
                  <span className="font-semibold text-pine-700">{done} done</span>
                  {missed ? <span className="font-semibold text-gold-700">{missed} missed</span> : null}
                  {d.water_l != null ? <span className="ml-auto text-muted tabular-nums">{d.water_l} L water</span> : null}
                </p>
                {missedNames.length ? <p className="mt-0.5 text-xs text-muted">Missed: {missedNames.join(', ')}</p> : null}
              </li>
            )
          })}
        </ul>
      ) : null}
      {days?.length > 7 ? (
        <button type="button" className="mt-2 text-sm font-semibold text-pine-700 hover:underline" onClick={() => setAll(!all)}>
          {all ? 'Show less' : `Show all ${days.length} days`}
        </button>
      ) : null}
    </section>
  )
}
