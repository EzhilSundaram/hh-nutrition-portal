import { ChevronLeft, ChevronRight } from 'lucide-react'
import { shiftDay } from '../lib/attendance-rules'
import { formatDay, today } from '../lib/new-users'

/** Page title with a date to move back and forth; never past today. */
export default function DayPicker({ title, hint, day, onChange }) {
  const change = (next) => {
    if (next && next <= today()) onChange(next)
  }
  return (
    <>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl leading-tight font-medium text-pine-950">{title}</h1>
          <p className="mt-1 text-sm text-muted">{hint}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" className="btn-secondary" onClick={() => change(shiftDay(day, -1))} aria-label="Day before">
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
          <input type="date" className="field w-40" aria-label="Date" max={today()} value={day} onChange={(e) => change(e.target.value)} />
          <button type="button" className="btn-secondary" onClick={() => change(shiftDay(day, 1))} disabled={day >= today()} aria-label="Day after">
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </section>
      {day !== today() ? (
        <p className="rounded-2xl bg-gold-100 px-4 py-3 text-sm font-medium text-gold-700">
          You are marking {formatDay(day)}, not today.{' '}
          <button type="button" className="font-semibold underline" onClick={() => change(today())}>
            Go to today
          </button>
        </p>
      ) : null}
    </>
  )
}
