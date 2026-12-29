import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, LoaderCircle, Pencil, Trash2, UserPlus } from 'lucide-react'
import { ActivityDialog, ContactDialog, DeleteActivityDialog } from '../components/ActivityDialogs'
import AppShell from '../components/AppShell'
import ContactList from '../components/ContactList'
import { Alert } from '../components/FormControls'
import { useAuth } from '../context/useAuth'
import { getActivity } from '../lib/activities'
import { kindOf, teamNames } from '../lib/activity-rules'
import { formatDay } from '../lib/new-users'

export default function ActivityDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const [activity, setActivity] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState(null)

  const load = useCallback(
    () =>
      getActivity(id)
        .then((row) => {
          setActivity(row)
          setError(row ? '' : "This activity wasn't found, or you don't have access to it.")
        })
        .catch((err) => setError(err.message)),
    [id],
  )
  useEffect(() => {
    document.title = 'Activity · H&H NutriPulse'
    void load()
  }, [load])

  const canEdit = activity && (activity.created_by_id === user.id || profile?.role === 'super_admin')
  const canAdd = canEdit || activity?.team.some((t) => t.coach_id === user.id)
  function done(message, again) {
    // A new key gives "Save and add another" an empty form.
    setDialog(again === true ? { type: 'contact', key: Date.now() } : null)
    setNotice(message)
    void load()
  }

  return (
    <AppShell wide>
      <Link to="/activities" className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-pine-700 hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> Activities
      </Link>
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {error ? <Alert>{error}</Alert> : null}
      {!activity && !error ? (
        <p className="flex items-center justify-center gap-2 p-10 text-sm text-muted">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading…
        </p>
      ) : null}
      {activity ? (
        <>
          <section className="flex flex-col gap-4 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-pine-950/10 sm:flex-row sm:items-start sm:justify-between sm:p-7">
            <div>
              <h1 className="font-display text-3xl font-medium text-pine-950">{activity.kind}</h1>
              <p className="mt-1 text-sm text-muted">
                {[formatDay(activity.held_on), activity.host_name && `At ${activity.host_name}'s house`, activity.place].filter(Boolean).join(' · ')}
              </p>
              <p className="mt-1 text-sm text-muted">Coaches: {teamNames(activity)}</p>
              <p className="mt-1 text-xs text-muted">Collects: {kindOf(activity.kind).asks}.</p>
            </div>
            {canEdit ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-secondary" onClick={() => setDialog({ type: 'edit' })}>
                  <Pencil className="size-4" aria-hidden="true" /> Edit
                </button>
                {activity.contacts.length === 0 ? (
                  <button type="button" className="btn-secondary text-red-700 hover:bg-red-50" onClick={() => setDialog({ type: 'delete' })}>
                    <Trash2 className="size-4" aria-hidden="true" /> Delete
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>
          <section className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-pine-950/10">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-pine-950/10 p-4 sm:p-5">
              <h2 className="font-display text-2xl font-medium text-pine-950">Contacts ({activity.contacts.length})</h2>
              {canAdd ? (
                <button type="button" className="btn-primary" onClick={() => setDialog({ type: 'contact', key: 0 })}>
                  <UserPlus className="size-4" aria-hidden="true" /> Add contact
                </button>
              ) : null}
            </div>
            {activity.team.length > 1 && activity.contacts.length ? (
              <p className="border-b border-pine-950/5 px-4 py-3 text-xs text-muted sm:px-5">
                To share the numbers, choose who follows up each person. They become that person's referrer when they join the club.
              </p>
            ) : null}
            {activity.contacts.length === 0 ? <p className="p-10 text-center text-sm text-muted">No contacts yet.</p> : null}
            <ContactList contacts={activity.contacts} onChanged={done} />
          </section>
        </>
      ) : null}
      {dialog?.type === 'edit' ? <ActivityDialog activity={activity} onClose={() => setDialog(null)} onSaved={(message) => done(message)} /> : null}
      {dialog?.type === 'contact' ? <ContactDialog key={dialog.key} activity={activity} onClose={() => setDialog(null)} onSaved={done} /> : null}
      {dialog?.type === 'delete' ? (
        <DeleteActivityDialog activity={activity} onClose={() => setDialog(null)} onDeleted={() => navigate('/activities', { replace: true })} />
      ) : null}
    </AppShell>
  )
}
