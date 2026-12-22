import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, LoaderCircle, Pencil, Plus, Trash2 } from 'lucide-react'
import AppShell from '../components/AppShell'
import { Alert } from '../components/FormControls'
import { DeleteNewUserDialog, DeleteReadingDialog, NewUserDialog, ReadingDialog } from '../components/NewUserDialogs'
import { useAuth } from '../context/useAuth'
import { ageFrom, formatDay, getNewUser, MEASURES } from '../lib/new-users'
import { ROLE_LABELS } from '../lib/roles'

/** Difference from an earlier value, e.g. "+1.2" or "−2", or null if either is missing. */
function change(now, before) {
  if (now == null || before == null) return null
  const diff = Math.round((now - before) * 10) / 10
  if (diff === 0) return 'No change'
  return `${diff > 0 ? '+' : '−'}${Math.abs(diff)}`
}

export default function NewUserHistory() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const [person, setPerson] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState(null)

  const load = useCallback(
    () =>
      getNewUser(id)
        .then((row) => {
          setPerson(row)
          setLoadError(row ? '' : "This New User wasn't found, or you don't have access to them.")
        })
        .catch((error) => setLoadError(error.message))
        .finally(() => setLoading(false)),
    [id],
  )

  useEffect(() => {
    document.title = 'Body history · H&H NutriPulse'
    void load()
  }, [load])

  const close = () => setDialog(null)
  function done(message) {
    close()
    setNotice(message)
    void load()
  }

  const readings = person?.readings ?? []
  const canEdit = person && (profile?.role === 'super_admin' || person.referred_by_id === user?.id)
  // First and latest recorded value of each measure, even if some readings skipped it.
  const summary = MEASURES.map((m) => {
    const taken = readings.filter((r) => r[m.key] != null)
    return { ...m, latest: taken[0]?.[m.key], first: taken.at(-1)?.[m.key], count: taken.length }
  }).filter((m) => m.count > 0)
  const age = ageFrom(person?.date_of_birth)

  return (
    <AppShell wide>
      <Link to="/new-users" className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-pine-700 hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> New Users
      </Link>
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {loadError ? <Alert>{loadError}</Alert> : null}
      {loading ? (
        <p className="flex items-center justify-center gap-2 p-10 text-sm text-muted">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading…
        </p>
      ) : null}

      {person ? (
        <>
          <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-pine-950/10 sm:p-7">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h1 className="font-display text-3xl font-medium text-pine-950">{person.full_name}</h1>
                <p className="mt-1 text-sm text-muted">
                  {[person.mobile, age !== null && `Age ${age}`, person.profession].filter(Boolean).join(' · ')}
                </p>
              </div>
              {canEdit ? (
                <div className="flex gap-2">
                  <button type="button" className="btn-secondary" onClick={() => setDialog({ type: 'edit' })}>
                    <Pencil className="size-4" aria-hidden="true" /> Edit
                  </button>
                  <button type="button" className="btn-secondary text-red-700 hover:bg-red-50" onClick={() => setDialog({ type: 'delete' })}>
                    <Trash2 className="size-4" aria-hidden="true" /> Delete
                  </button>
                </div>
              ) : null}
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-4 text-sm lg:grid-cols-5">
              {[
                ['Booked for', person.booked_program ?? '—'],
                ['Date walked in', formatDay(person.walked_in_on)],
                ['Date of birth', formatDay(person.date_of_birth)],
                ['Acquisition method', person.acquisition_method ?? '—'],
                ['Referred by', person.referrer ? `${person.referrer.full_name} (${ROLE_LABELS[person.referrer.role]})` : '—'],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="mt-0.5 font-medium text-pine-950">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-pine-950/10 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-medium text-pine-950">Body parameters</h2>
              {canEdit ? (
                <button type="button" className="btn-primary" onClick={() => setDialog({ type: 'reading' })}>
                  <Plus className="size-4" aria-hidden="true" /> Add reading
                </button>
              ) : null}
            </div>

            {readings.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted">No readings yet.</p>
            ) : (
              <>
                <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {summary.map((m) => (
                    <div key={m.key} className="rounded-2xl bg-sand-50 px-4 py-3 ring-1 ring-pine-950/5">
                      <dt className="text-xs text-muted">{m.label}</dt>
                      <dd className="mt-1 text-lg font-semibold text-pine-950">
                        {m.latest} <span className="text-xs font-normal text-muted">{m.unit}</span>
                      </dd>
                      {m.count > 1 ? (
                        <dd className="text-xs text-muted">
                          {change(m.latest, m.first)}
                          {m.latest === m.first ? '' : ' since first'}
                        </dd>
                      ) : null}
                    </div>
                  ))}
                </dl>

                <h3 className="mt-7 text-sm font-semibold text-pine-950">History</h3>
                <p className="text-xs text-muted">Newest first. The small number is the change from the reading before.</p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="text-xs text-muted">
                      <tr className="border-b border-pine-950/10">
                        <th className="sticky left-0 bg-white py-2 pr-4 font-semibold">Date</th>
                        {MEASURES.map((m) => (
                          <th key={m.key} className="px-3 py-2 text-right font-semibold">
                            {m.label}
                            {m.unit ? <span className="font-normal"> {m.unit}</span> : null}
                          </th>
                        ))}
                        {canEdit ? <th className="py-2 pl-3"><span className="sr-only">Actions</span></th> : null}
                      </tr>
                    </thead>
                    <tbody>
                      {readings.map((r, i) => (
                        <tr key={r.id} className="border-b border-pine-950/5 align-top last:border-0">
                          <th scope="row" className="sticky left-0 bg-white py-3 pr-4 font-medium text-pine-950">
                            {formatDay(r.measured_on)}
                          </th>
                          {MEASURES.map((m) => {
                            const before = readings.slice(i + 1).find((x) => x[m.key] != null)?.[m.key]
                            const diff = change(r[m.key], before)
                            return (
                              <td key={m.key} className="px-3 py-3 text-right tabular-nums">
                                {r[m.key] ?? '—'}
                                {diff && diff !== 'No change' ? <span className="block text-xs text-muted">{diff}</span> : null}
                              </td>
                            )
                          })}
                          {canEdit ? (
                            <td className="py-2 pl-3">
                              <div className="flex justify-end gap-1">
                                <button
                                  type="button"
                                  className="grid size-9 place-items-center rounded-lg text-muted hover:bg-pine-50 hover:text-pine-900"
                                  onClick={() => setDialog({ type: 'reading', reading: r })}
                                  aria-label={`Correct reading for ${formatDay(r.measured_on)}`}
                                >
                                  <Pencil className="size-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  className="grid size-9 place-items-center rounded-lg text-muted hover:bg-red-50 hover:text-red-700"
                                  onClick={() => setDialog({ type: 'delete-reading', reading: r })}
                                  aria-label={`Delete reading for ${formatDay(r.measured_on)}`}
                                >
                                  <Trash2 className="size-4" aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      ) : null}

      {dialog?.type === 'edit' ? <NewUserDialog person={person} onClose={close} onSaved={done} /> : null}
      {dialog?.type === 'delete' ? (
        <DeleteNewUserDialog person={person} onClose={close} onDeleted={() => navigate('/new-users', { replace: true })} />
      ) : null}
      {dialog?.type === 'reading' ? (
        <ReadingDialog
          person={person}
          reading={dialog.reading}
          lastHeight={readings.find((r) => r.height_cm != null)?.height_cm}
          onClose={close}
          onSaved={done}
        />
      ) : null}
      {dialog?.type === 'delete-reading' ? (
        <DeleteReadingDialog reading={dialog.reading} onClose={close} onDeleted={done} />
      ) : null}
    </AppShell>
  )
}
