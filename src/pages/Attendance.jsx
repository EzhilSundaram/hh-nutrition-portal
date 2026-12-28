import { useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, House, LoaderCircle, Search, Store } from 'lucide-react'
import AppShell from '../components/AppShell'
import RoleBadge from '../components/RoleBadge'
import { Alert } from '../components/FormControls'
import { getSheet, markAttendance, parseWeight, shiftDay, trialProgress, weightChange } from '../lib/attendance'
import { formatDay, today } from '../lib/new-users'

/** The daily list: tap who came, and enter their weight. */
export default function Attendance() {
  const [day, setDay] = useState(today)
  const [sheet, setSheet] = useState({ day: null, rows: [] })
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [show, setShow] = useState('all')
  const loading = sheet.day !== day && !error

  useEffect(() => {
    document.title = 'Attendance · H&H NutriPulse'
  }, [])

  // A page left open overnight must not keep marking yesterday.
  useEffect(() => {
    let current = today()
    function onReturn() {
      if (document.visibilityState !== 'visible' || today() === current) return
      const before = current
      current = today()
      setDay((d) => (d === before ? current : d))
    }
    document.addEventListener('visibilitychange', onReturn)
    return () => document.removeEventListener('visibilitychange', onReturn)
  }, [])

  useEffect(() => {
    let active = true
    getSheet(day)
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

  function changeDay(next) {
    if (!next || next > today()) return
    setError('')
    setDay(next)
  }
  const saved = (id, place, weight) =>
    setSheet((s) => ({ ...s, rows: s.rows.map((r) => (r.id === id ? { ...r, place, weight_kg: weight, visits: r.visits + (place === 'club') - (r.place === 'club') } : r)) }))

  const rows = loading ? [] : sheet.rows
  const club = rows.filter((r) => r.place === 'club').length
  const home = rows.filter((r) => r.place === 'home').length
  const q = query.trim().toLowerCase()
  const visible = rows.filter(
    (r) => (show === 'all' || r.place === show) && (!q || [r.full_name, r.mobile].some((v) => v?.toLowerCase().includes(q))),
  )

  return (
    <AppShell>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl leading-tight font-medium text-pine-950">Attendance</h1>
          <p className="mt-1 text-sm text-muted">Tap Club for who came. Tap Home when someone sends you their weight.</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" className="btn-secondary" onClick={() => changeDay(shiftDay(day, -1))} aria-label="Day before">
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <input type="date" className="field w-40" aria-label="Date" max={today()} value={day} onChange={(e) => changeDay(e.target.value)} />
          <button type="button" className="btn-secondary" onClick={() => changeDay(shiftDay(day, 1))} disabled={day >= today()} aria-label="Day after">
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </section>
      {day !== today() ? (
        <p className="rounded-2xl bg-gold-100 px-4 py-3 text-sm font-medium text-gold-700">
          You are marking {formatDay(day)}, not today.{' '}
          <button type="button" className="font-semibold underline" onClick={() => changeDay(today())}>
            Go to today
          </button>
        </p>
      ) : null}
      {error ? <Alert>{error}</Alert> : null}

      <section className="rounded-3xl bg-white shadow-sm ring-1 ring-pine-950/10">
        <div className="flex flex-col gap-3 border-b border-pine-950/10 p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="flex gap-2" role="group" aria-label="Show">
            {[
              ['all', 'All', rows.length],
              ['club', 'Club', club],
              ['home', 'Home', home],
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
          error ? null : <p className="p-10 text-center text-sm text-muted">{q || show === 'all' ? 'No one found.' : 'No one marked yet.'}</p>
        ) : (
          <ul className="divide-y divide-pine-950/5">
            {visible.map((r) => (
              <Row key={`${day}-${r.id}`} row={r} day={day} onSaved={saved} />
            ))}
          </ul>
        )}
      </section>
    </AppShell>
  )
}

function Row({ row, day, onSaved }) {
  const [text, setText] = useState(row.weight_kg ?? '')
  // Home is saved only once there is a weight, so until then it is just "chosen".
  const [homeChosen, setHomeChosen] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const input = useRef(null)
  const queue = useRef(Promise.resolve())
  const place = homeChosen ? 'home' : row.place

  function save(nextPlace, weight) {
    setSaving(true)
    setError('')
    setJustSaved(false)
    // One after another, so a quick tap and a weight can't overtake each other.
    queue.current = queue.current.then(async () => {
      try {
        await markAttendance(row.id, day, nextPlace, weight)
        onSaved(row.id, nextPlace, weight)
        setHomeChosen(false)
        setJustSaved(nextPlace !== null)
      } catch (err) {
        setError(err.message)
      } finally {
        setSaving(false)
      }
    })
  }

  function choose(next) {
    if (homeChosen && next === 'home') {
      setHomeChosen(false)
      setText(row.weight_kg ?? '')
      return
    }
    if (!homeChosen && row.place === next) {
      if (row.weight_kg != null && !window.confirm(`Remove ${row.full_name}'s mark and weight for ${formatDay(day)}?`)) return
      setText('')
      save(null, null)
      return
    }
    const { weight, error: problem } = parseWeight(text)
    if (next === 'home' && weight === null) {
      setHomeChosen(true)
      setTimeout(() => input.current?.focus())
      return
    }
    save(next, problem ? null : weight)
  }

  function saveWeight() {
    const { weight, error: problem } = parseWeight(text)
    if (problem) return setError(problem)
    if (weight === null && place === 'home') return setError(homeChosen ? '' : 'Home needs a weight. Tap Home again to remove the mark.')
    if (!homeChosen && weight === (row.weight_kg ?? null)) return setError('')
    return save(place, weight)
  }

  const typed = parseWeight(text).weight
  const change = weightChange(typed, row.last_weight)
  const farOff = typed !== null && row.last_weight != null && Math.abs(typed - row.last_weight) >= 5
  const trial = trialProgress(row.role, row.booked_program, row.visits)

  return (
    <li className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:px-5 ${row.place ? 'bg-pine-50/70' : ''}`}>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-semibold break-words text-pine-950">{row.full_name}</span>
          <RoleBadge role={row.role} />
          {trial ? <span className="text-xs font-semibold text-gold-700">{trial}</span> : null}
        </p>
        <p className="mt-0.5 text-xs text-muted">
          {[
            row.last_visit ? `Last visit ${formatDay(row.last_visit)}` : 'No earlier visit',
            row.last_weight != null && `${row.last_weight} kg on ${formatDay(row.last_weight_on)}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {error ? (
          <p role="alert" className="mt-1 text-xs font-medium text-red-700">
            {error}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[
          ['club', 'Club', Store],
          ['home', 'Home', House],
        ].map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            aria-pressed={place === value}
            aria-label={`${label}: ${row.full_name}`}
            disabled={saving}
            onClick={() => choose(value)}
            className={`inline-flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold ring-1 transition disabled:opacity-60 ${
              place === value ? 'bg-pine-800 text-white ring-pine-800' : 'bg-white text-pine-900 ring-pine-950/15 hover:bg-pine-50'
            }`}
          >
            <Icon className="size-4" aria-hidden="true" /> {label}
          </button>
        ))}
        {place ? (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              input.current?.blur()
            }}
          >
            <span className="relative">
              <input
                ref={input}
                inputMode="decimal"
                enterKeyHint="done"
                autoComplete="off"
                className="field h-11 w-24 pr-8 tabular-nums"
                placeholder="Weight"
                aria-label={`Weight of ${row.full_name} in kg`}
                value={text}
                onChange={(e) => {
                  setText(e.target.value)
                  setJustSaved(false)
                }}
                onBlur={saveWeight}
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">kg</span>
            </span>
            <span className="w-5" role="status">
              {saving ? <LoaderCircle className="size-4 animate-spin text-muted" aria-label="Saving" /> : null}
              {!saving && justSaved ? <Check className="size-5 text-pine-600" aria-label="Saved" /> : null}
            </span>
          </form>
        ) : null}
        {place && change ? (
          <p className={`w-full text-xs sm:text-right ${farOff ? 'font-semibold text-gold-700' : 'text-muted'}`}>
            {change}
            {farOff ? ' since last time. Please check.' : ' since last time'}
          </p>
        ) : null}
      </div>
    </li>
  )
}
