import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, KeyRound, LoaderCircle, MessageSquarePlus, Pencil, Plus, Trash2 } from 'lucide-react'
import AppShell from '../components/AppShell'
import { Alert } from '../components/FormControls'
import {
  CounsellingDialog,
  DeleteNewUserDialog,
  DeleteNoteDialog,
  DeleteReadingDialog,
  HhIdDialog,
  LoginDialog,
  NewUserDialog,
  NoteDialog,
  OwnDetailsDialog,
  ReadingDialog,
} from '../components/NewUserDialogs'
import AttendanceHistory from '../components/AttendanceHistory'
import FoodHistory from '../components/FoodHistory'
import Prescriptions from '../components/Prescriptions'
import RoleBadge from '../components/RoleBadge'
import { useAuth } from '../context/useAuth'
import { ageFrom, formatDay, getPerson, MEASURES } from '../lib/new-users'
import { realEmail } from '../lib/login-id'
import { ROLE_LABELS } from '../lib/roles'

/** Difference from an earlier value, e.g. "+1.2" or "−2", or null if either is missing. */
function change(now, before) {
  if (now == null || before == null) return null
  const diff = Math.round((now - before) * 10) / 10
  if (diff === 0) return 'No change'
  return `${diff > 0 ? '+' : '−'}${Math.abs(diff)}`
}

const isLeaderRole = (role) => ['super_admin', 'coach', 'associate'].includes(role)
const withRole = (name, role) => (name ? `${name} (${ROLE_LABELS[role] ?? 'Member'})` : '—')

/** One person's body readings, notes and recommendation. Without an id in the address, your own. */
export default function PersonProgress({ backTo, backLabel }) {
  const { user, profile } = useAuth()
  const params = useParams()
  const id = params.id ?? user.id
  const isSelf = id === user.id
  const navigate = useNavigate()
  const [person, setPerson] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState(null)

  const load = useCallback(
    () =>
      getPerson(id)
        .then((row) => {
          setPerson(row)
          setLoadError(row ? '' : "This person wasn't found, or you don't have access to them.")
        })
        .catch((error) => setLoadError(error.message))
        .finally(() => setLoading(false)),
    [id],
  )

  useEffect(() => {
    document.title = `${isSelf ? 'My progress' : 'Body history'} · H&H NutriPulse`
    void load()
  }, [load, isSelf])

  const close = () => setDialog(null)
  function done(message) {
    close()
    setNotice(message)
    void load()
  }

  const readings = person?.readings ?? []
  const isAdmin = profile?.role === 'super_admin'
  const isLeader = isLeaderRole(profile?.role)
  // The database enforces all of these too; here they decide which buttons to show.
  const canEdit = person?.can_record
  // Members change only the readings they added; the rest were taken by their coach.
  const canChange = (r) => canEdit && (!isSelf || isLeader || r.recorded_by_id === user.id)
  const canSetHhId = isAdmin || (canEdit && !isSelf)
  const canManage = person?.role === 'nu' && (isAdmin || (profile?.role === 'coach' && person.referred_by_id === user.id))
  const canChooseCounsellor = isAdmin || (person?.can_record && !isSelf)
  const canCounsel = canChooseCounsellor || (isLeader && !isSelf && person?.counselled_by_id === user.id)
  const canNote = isLeader && !isSelf
  // First and latest recorded value of each measure, even if some readings skipped it.
  const summary = MEASURES.map((m) => {
    const taken = readings.filter((r) => r[m.key] != null)
    return { ...m, latest: taken[0]?.[m.key], first: taken.at(-1)?.[m.key], count: taken.length }
  }).filter((m) => m.count > 0)
  const age = ageFrom(person?.date_of_birth)

  return (
    <AppShell wide>
      {backTo ? (
        <Link to={backTo} className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-pine-700 hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" /> {backLabel}
        </Link>
      ) : null}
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
                <h1 className="font-display text-3xl font-medium text-pine-950">{isSelf ? 'My progress' : person.full_name}</h1>
                {isSelf ? <p className="text-sm font-medium text-pine-950">{person.full_name}</p> : null}
                <div className="mt-1.5">
                  <RoleBadge role={person.role} />
                </div>
                <p className="mt-1 text-sm text-muted">
                  {[person.mobile, age !== null && `Age ${age}`, person.profession].filter(Boolean).join(' · ')}
                </p>
              </div>
              {isSelf ? (
                <button type="button" className="btn-secondary self-start" onClick={() => setDialog({ type: 'own-details' })}>
                  <Pencil className="size-4" aria-hidden="true" /> Edit my details
                </button>
              ) : null}
              {canManage ? (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn-secondary" onClick={() => setDialog({ type: 'login' })}>
                    <KeyRound className="size-4" aria-hidden="true" /> {person.email ? 'Login' : 'Enable login'}
                  </button>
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
                [
                  'HH ID',
                  <>
                    {person.hh_id ?? 'Not added yet'}
                    {canSetHhId ? (
                      <button
                        type="button"
                        className="ml-2 text-xs font-semibold text-pine-700 hover:underline"
                        onClick={() => setDialog({ type: 'hh-id' })}
                        aria-label={person.hh_id ? 'Edit HH ID' : 'Add HH ID'}
                      >
                        {person.hh_id ? 'Edit' : 'Add'}
                      </button>
                    ) : null}
                  </>,
                ],
                ...(person.booked_program ? [['Booked for', person.booked_program]] : []),
                ...(person.walked_in_on ? [['Date walked in', formatDay(person.walked_in_on)]] : []),
                ['Date of birth', formatDay(person.date_of_birth)],
                ['Acquisition method', person.acquisition_method ?? '—'],
                ['Referred by', withRole(person.referrer_name, person.referrer_role)],
                ...(person.health_condition ? [['Health focus', person.health_condition]] : []),
                ...(canManage ? [['Portal login', !person.email ? 'Not enabled' : (realEmail(person.email) ?? 'By mobile number')]] : []),
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="mt-0.5 font-medium break-words text-pine-950">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-pine-950/10 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-medium text-pine-950">Recommendation</h2>
              {canCounsel ? (
                <button type="button" className="btn-secondary" onClick={() => setDialog({ type: 'counselling' })}>
                  <Pencil className="size-4" aria-hidden="true" /> Edit
                </button>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-muted">Counselled by: {withRole(person.counsellor_name, person.counsellor_role)}</p>
            <p className={`mt-3 text-sm leading-6 break-words whitespace-pre-line ${person.counsellor_recommendation ? 'text-ink' : 'text-muted'}`}>
              {person.counsellor_recommendation || 'No recommendation yet.'}
            </p>
          </section>

          <Prescriptions person={person} isSelf={isSelf} />

          <FoodHistory person={person} />

          <AttendanceHistory person={person} />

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
                <div className="relative mt-3 overflow-x-auto">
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
                            {r.recorded_by_id === person.id && !isLeaderRole(person.role) ? (
                              <span className="block text-xs font-normal text-muted">{isSelf ? 'Added by you' : 'Self-added'}</span>
                            ) : null}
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
                              <div className={canChange(r) ? 'flex justify-end gap-1' : 'hidden'}>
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

                <h3 className="mt-7 text-sm font-semibold text-pine-950">Notes by day</h3>
                <ul className="mt-2 divide-y divide-pine-950/5">
                  {readings.map((r) => (
                    <DayNotes
                      key={r.id}
                      reading={r}
                      canNote={canNote}
                      isAdmin={isAdmin}
                      userId={user.id}
                      onOpen={(type, note) => setDialog({ type, reading: r, note })}
                    />
                  ))}
                </ul>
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
      {dialog?.type === 'hh-id' ? <HhIdDialog person={person} onClose={close} onSaved={done} /> : null}
      {dialog?.type === 'own-details' ? <OwnDetailsDialog person={person} onClose={close} onSaved={done} /> : null}
      {dialog?.type === 'login' ? <LoginDialog person={person} onClose={close} onSaved={done} /> : null}
      {dialog?.type === 'counselling' ? (
        <CounsellingDialog person={person} canChoose={canChooseCounsellor} onClose={close} onSaved={done} />
      ) : null}
      {dialog?.type === 'note' ? <NoteDialog reading={dialog.reading} note={dialog.note} onClose={close} onSaved={done} /> : null}
      {dialog?.type === 'delete-note' ? <DeleteNoteDialog note={dialog.note} onClose={close} onDeleted={done} /> : null}
    </AppShell>
  )
}

function DayNotes({ reading, canNote, isAdmin, userId, onOpen }) {
  const day = formatDay(reading.measured_on)
  const small = 'text-xs font-semibold text-pine-700 hover:underline'
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-pine-950">{day}</p>
        {canNote ? (
          <button type="button" className="btn-secondary px-2.5 py-1.5 text-xs" onClick={() => onOpen('note')} aria-label={`Add note for ${day}`}>
            <MessageSquarePlus className="size-3.5" aria-hidden="true" /> Add note
          </button>
        ) : null}
      </div>
      {reading.notes.length === 0 ? <p className="mt-1 text-xs text-muted">No notes.</p> : null}
      <ul className="mt-2 space-y-2">
        {reading.notes.map((n) => (
          <li key={n.id} className="rounded-2xl bg-sand-50 px-4 py-3 ring-1 ring-pine-950/5">
            <p className="text-sm leading-6 break-words whitespace-pre-line text-ink">{n.note}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="text-xs text-muted">{withRole(n.author_name, n.author_role)}</p>
              {n.author_id === userId ? (
                <button type="button" className={small} onClick={() => onOpen('note', n)}>
                  Edit
                </button>
              ) : null}
              {n.author_id === userId || isAdmin ? (
                <button type="button" className={`${small} text-red-700`} onClick={() => onOpen('delete-note', n)}>
                  Delete
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </li>
  )
}
