import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronDown, LoaderCircle, Search, X } from 'lucide-react'
import AppShell from '../components/AppShell'
import DayPicker from '../components/DayPicker'
import RoleBadge from '../components/RoleBadge'
import { StepDetails } from '../components/RoutineList'
import { Alert } from '../components/FormControls'
import { getFoodSheet, markFood } from '../lib/food'
import { foodCounts, parseLitres, routineSteps, stepName, WATER, waterDone } from '../lib/food-rules'
import { useDay } from '../lib/useDay'

/** The daily check: open a person, and mark each step of their routine done or missed. */
export default function FoodTracking() {
  const [day, setDay] = useDay()
  const [sheet, setSheet] = useState({ day: null, rows: [] })
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [show, setShow] = useState('all')
  const loading = sheet.day !== day && !error

  useEffect(() => {
    document.title = 'Food tracking · H&H NutriPulse'
  }, [])
  useEffect(() => {
    let active = true
    getFoodSheet(day)
      .then((rows) => {
        if (!active) return
        setSheet({ day, rows })
        setError('')
      })
      .catch((err) => active && setError(err.message))
    return () => {
      active = false
    }
  }, [day])

  const saved = (id, keys, done, litres) =>
    setSheet((s) => ({
      ...s,
      rows: s.rows.map((r) => {
        if (r.id !== id) return r
        const steps = { ...r.steps }
        for (const key of keys) {
          if (done === null) delete steps[key]
          else steps[key] = done
        }
        return { ...r, steps, water_l: keys.includes(WATER) ? litres : r.water_l }
      }),
    }))

  const everyone = loading ? [] : sheet.rows
  const rows = everyone
    .filter((r) => r.plan_id)
    .map((r) => {
      const steps = routineSteps(r.routine).filter((s) => s.on)
      return { ...r, routineSteps: steps, counts: foodCounts(r.steps, steps) }
    })
  const pending = rows.filter((r) => r.counts.open > 0).length
  const withoutPlan = everyone.length - rows.length
  const q = query.trim().toLowerCase()
  const visible = rows.filter(
    (r) => (show === 'all' || r.counts.open > 0) && (!q || [r.full_name, r.mobile].some((v) => v?.toLowerCase().includes(q))),
  )

  return (
    <AppShell>
      <DayPicker
        title="Food tracking"
        hint="Check their WhatsApp messages, then mark each step done or missed."
        day={day}
        onChange={(next) => {
          setError('')
          setDay(next)
        }}
      />
      {error ? <Alert>{error}</Alert> : null}

      <section className="rounded-3xl bg-white shadow-sm ring-1 ring-pine-950/10">
        <div className="flex flex-col gap-3 border-b border-pine-950/10 p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="flex gap-2" role="group" aria-label="Show">
            {[
              ['all', 'All', rows.length],
              ['pending', 'To mark', pending],
            ].map(([value, label, count]) => (
              <button
                key={value}
                type="button"
                aria-pressed={show === value}
                onClick={() => setShow(value)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition ${
                  show === value ? 'bg-pine-800 text-white ring-pine-800' : 'bg-white text-pine-900 ring-pine-950/15 hover:bg-pine-50'
                }`}
              >
                {label} <span className="opacity-70">{count}</span>
              </button>
            ))}
          </div>
          <label className="relative sm:ml-auto sm:w-72">
            <span className="sr-only">Search people</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" className="field pl-9" placeholder="Search name or phone" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
        {loading ? (
          <p className="flex items-center justify-center gap-2 p-10 text-sm text-muted">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading…
          </p>
        ) : visible.length === 0 ? (
          error ? null : (
            <p className="p-10 text-center text-sm text-muted">
              {rows.length === 0 ? 'No one had a wellness plan on this day.' : q ? 'No one found.' : 'Everyone is marked.'}
            </p>
          )
        ) : (
          <ul className="divide-y divide-pine-950/5">
            {visible.map((r) => (
              <Row key={`${day}-${r.id}`} row={r} day={day} onSaved={saved} />
            ))}
          </ul>
        )}
        {!loading && !error && withoutPlan ? (
          <p className="border-t border-pine-950/10 px-5 py-3 text-xs text-muted">
            {withoutPlan} {withoutPlan === 1 ? 'person has' : 'people have'} no wellness plan for this day, so they aren't listed. Add a plan from{' '}
            <Link to="/readings" className="font-semibold text-pine-700 hover:underline">
              Readings
            </Link>
            .
          </p>
        ) : null}
      </section>
    </AppShell>
  )
}

function Row({ row, day, onSaved }) {
  const [open, setOpen] = useState(false)
  const [water, setWater] = useState(row.water_l ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(0)
  const queue = useRef(Promise.resolve())
  const { done, missed, open: left } = row.counts
  const goal = row.routineSteps.find((s) => s.key === WATER)?.litres ?? null

  function save(keys, value, litres = row.water_l) {
    setSaving((n) => n + 1)
    setError('')
    // One after another, so quick taps are saved in the order they were made.
    queue.current = queue.current.then(async () => {
      try {
        await markFood(row.id, day, keys, value, litres)
        onSaved(row.id, keys, value, litres)
      } catch (err) {
        setError(err.message)
      } finally {
        setSaving((n) => n - 1)
      }
    })
  }

  function tap(key, value) {
    const next = row.steps[key] === value ? null : value
    if (key !== WATER) return save([key], next)
    const { litres, error: problem } = parseLitres(water)
    if (problem) return setError(problem)
    if (next === null) setWater('')
    return save([key], next, next === null ? null : litres)
  }
  function saveWater() {
    const { litres, error: problem } = parseLitres(water)
    if (problem) return setError(problem)
    if (litres === (row.water_l ?? null)) return setError('')
    return save([WATER], waterDone(litres, goal), litres)
  }

  return (
    <li>
      <button
        type="button"
        className="flex w-full items-center gap-3 p-4 text-left hover:bg-sand-50 sm:px-5"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-semibold break-words text-pine-950">{row.full_name}</span>
            <RoleBadge role={row.role} />
          </span>
          <span className="mt-0.5 block text-xs break-words text-muted">{row.plan_name}</span>
        </span>
        <span className="shrink-0 text-right text-xs font-semibold tabular-nums">
          <span className="block text-pine-700">
            {done} of {done + missed + left} done
          </span>
          {missed ? <span className="block text-gold-700">{missed} missed</span> : null}
        </span>
        {saving ? (
          <LoaderCircle className="size-5 shrink-0 animate-spin text-muted" aria-label="Saving" />
        ) : (
          <ChevronDown className={`size-5 shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        )}
      </button>
      {error ? (
        <p role="alert" className="px-4 pb-3 text-xs font-medium text-red-700 sm:px-5">
          {error}
        </p>
      ) : null}

      {open ? (
        <div className="px-4 pb-5 sm:px-5">
          <ol className="divide-y divide-pine-950/5 rounded-2xl ring-1 ring-pine-950/10">
            {row.routineSteps.map((s) => (
              <li key={s.key} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-pine-950">{stepName(s)}</p>
                  <StepDetails step={s} />
                  {s.key === WATER ? (
                    <form
                      className="relative mt-1.5 w-32"
                      onSubmit={(e) => {
                        e.preventDefault()
                        e.currentTarget.querySelector('input').blur()
                      }}
                    >
                      <input
                        className="field h-10 pr-14 tabular-nums"
                        inputMode="decimal"
                        enterKeyHint="done"
                        autoComplete="off"
                        placeholder="Drank"
                        aria-label={`Litres of water ${row.full_name} drank`}
                        value={water}
                        onChange={(e) => setWater(e.target.value)}
                        onBlur={saveWater}
                      />
                      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">litres</span>
                    </form>
                  ) : null}
                </div>
                {[
                  [true, 'Done', Check, 'bg-pine-800 text-white ring-pine-800'],
                  [false, 'Missed', X, 'bg-gold-100 text-gold-700 ring-gold-700/40'],
                ].map(([value, label, Icon, on]) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={row.steps[s.key] === value}
                    aria-label={`${label}: ${stepName(s)}, ${row.full_name}`}
                    onClick={() => tap(s.key, value)}
                    className={`grid size-11 shrink-0 place-items-center rounded-xl ring-1 transition ${
                      row.steps[s.key] === value ? on : 'bg-white text-muted ring-pine-950/15 hover:bg-pine-50'
                    }`}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </button>
                ))}
              </li>
            ))}
          </ol>
          {left > 0 ? (
            <button
              type="button"
              className="btn-secondary mt-3"
              disabled={saving > 0}
              onClick={() => save(row.routineSteps.filter((s) => row.steps[s.key] === undefined).map((s) => s.key), true)}
            >
              <Check className="size-4" aria-hidden="true" /> Mark the {done + missed ? 'rest' : 'whole day'} done
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}
