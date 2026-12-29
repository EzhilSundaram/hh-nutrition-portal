import { useEffect, useState } from 'react'
import Modal from './Modal'
import { Alert, Field } from './FormControls'
import { Buttons, ConfirmDelete, ReadingFields, Select, TextArea, TextInput } from './NewUserDialogs'
import VoiceFill from './VoiceFill'
import { useAuth } from '../context/useAuth'
import { deleteActivity, deleteContact, logCall, saveActivity, saveContact } from '../lib/activities'
import { ACTIVITY_KINDS, kindOf, measuresFor } from '../lib/activity-rules'
import { parseLoginId } from '../lib/login-id'
import { formatDay, listCounsellors, listPeople, parseReading, today } from '../lib/new-users'
import { ROLE_LABELS } from '../lib/roles'

/** Runs a save, keeping the dialog open with the reason if it fails. */
function useSave(onSaved) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function save(action, message) {
    setSaving(true)
    setError('')
    try {
      const result = await action()
      onSaved(message, result)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }
  return { saving, error, setError, save }
}

export function ActivityDialog({ activity, onClose, onSaved }) {
  const { user } = useAuth()
  const makerId = activity?.created_by_id ?? user.id
  const [team, setTeam] = useState(() => activity?.team.map((t) => t.coach_id).filter((id) => id !== makerId) ?? [])
  const [coaches, setCoaches] = useState(null)
  const [values, setValues] = useState({
    kind: activity?.kind ?? '',
    held_on: activity?.held_on ?? today(),
    place: activity?.place ?? '',
    host_id: activity?.host_id ?? '',
  })
  const [errors, setErrors] = useState({})
  const [hosts, setHosts] = useState(null)
  const { saving, error, setError, save } = useSave(onSaved)
  const kind = values.kind ? kindOf(values.kind) : null
  const update = (field) => (event) => {
    setValues((v) => ({ ...v, [field]: event.target.value }))
    setErrors((e) => ({ ...e, [field]: undefined }))
  }

  useEffect(() => {
    let active = true
    listCounsellors()
      .then((rows) => active && setCoaches(rows.filter((c) => c.role !== 'associate' && c.id !== makerId)))
      .catch((err) => active && setError(err.message))
    return () => {
      active = false
    }
  }, [makerId, setError])

  const isParty = Boolean(kind?.party)
  useEffect(() => {
    if (!isParty || hosts) return undefined
    let active = true
    listPeople()
      .then((rows) => active && setHosts(rows.sort((a, b) => (a.full_name ?? '').localeCompare(b.full_name ?? ''))))
      .catch((err) => active && setError(err.message))
    return () => {
      active = false
    }
  }, [isParty, hosts, setError])

  function handleSubmit(event) {
    event.preventDefault()
    const next = {}
    if (!values.kind) next.kind = 'Choose the activity.'
    if (!values.held_on) next.held_on = 'Date is required.'
    else if (values.held_on > today()) next.held_on = "This date can't be in the future."
    // A party whose host was since deleted keeps the saved name.
    if (isParty && !values.host_id && !(activity?.host_name && !activity.host_id)) next.host_id = 'Choose whose house it is at.'
    setErrors(next)
    if (Object.keys(next).length) return
    void save(() => saveActivity(activity?.id, values, team), 'Activity saved.')
  }

  return (
    <Modal title={activity ? 'Edit activity' : 'New activity'} onClose={onClose} busy={saving}>
      <form className="space-y-5" onSubmit={handleSubmit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Select id="act-kind" label="Activity · செயல்பாடு" options={ACTIVITY_KINDS.map((k) => k.value)} value={values.kind} onChange={update('kind')} error={errors.kind} />
            {kind ? <p className="mt-1.5 text-xs text-muted">Collects: {kind.asks}.</p> : null}
          </div>
          <TextInput id="act-date" label="Date · தேதி" type="date" max={today()} value={values.held_on} onChange={update('held_on')} error={errors.held_on} />
          {isParty ? (
            <Field id="act-host" label="At whose house · யார் வீட்டில்" error={errors.host_id}>
              <select id="act-host" className="field" value={hosts ? values.host_id : ''} onChange={update('host_id')} disabled={!hosts} aria-invalid={Boolean(errors.host_id)}>
                <option value="">{hosts ? 'Choose…' : 'Loading…'}</option>
                {hosts?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name || 'Unnamed'} ({ROLE_LABELS[p.role] ?? 'Member'})
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <TextInput id="act-place" label="Place · இடம்" maxLength={200} autoComplete="off" placeholder="Area or landmark" value={values.place} onChange={update('place')} />
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-ink">Other coaches with you · உடன் இருந்த கோச்</legend>
          <p className="mt-0.5 text-xs text-muted">They can add contacts to this activity, and you can share the numbers with them.</p>
          {coaches?.length === 0 ? <p className="mt-2 text-sm text-muted">There are no other coaches yet.</p> : null}
          <div className="mt-2 flex max-h-48 flex-wrap gap-2 overflow-y-auto p-0.5">
            {coaches?.map((c) => (
              <label key={c.id} className="inline-flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm ring-1 ring-pine-950/15 has-checked:bg-pine-100 has-checked:ring-pine-700/40">
                <input
                  type="checkbox"
                  className="size-4 accent-pine-800"
                  checked={team.includes(c.id)}
                  onChange={(e) => setTeam((ids) => (e.target.checked ? [...ids, c.id] : ids.filter((id) => id !== c.id)))}
                />
                {c.full_name || 'Unnamed'}
              </label>
            ))}
          </div>
        </fieldset>
        {error ? <Alert>{error}</Alert> : null}
        <Buttons saving={saving} label="Save activity" busyLabel="Saving…" onClose={onClose} />
      </form>
    </Modal>
  )
}

const EXAMPLES = {
  0: '“பெயர் முருகன். போன் நம்பர் 98765 43210.”',
  2: '“பெயர் முருகன். போன் நம்பர் 98765 43210. உயரம் 165, எடை 72.5.”',
}
const FULL_EXAMPLE = '“பெயர் முருகன். போன் நம்பர் 98765 43210. உயரம் 165, எடை 72.5, உடல் கொழுப்பு 28, உடல் வயது 42.”'

/**
 * Adds or corrects someone met at an activity. "Save and add another" calls
 * onSaved(message, true); the page then opens a fresh dialog by changing its key.
 */
export function ContactDialog({ activity, contact, onClose, onSaved }) {
  const measures = measuresFor(activity.kind, contact)
  const blank = { full_name: '', mobile: '', ...Object.fromEntries(measures.map((m) => [m.key, ''])) }
  const [values, setValues] = useState(() => (contact ? Object.fromEntries(Object.keys(blank).map((k) => [k, contact[k] ?? ''])) : blank))
  const [errors, setErrors] = useState({})
  const { saving, error, setError, save } = useSave(onSaved)

  const fill = (fields) => {
    setValues((v) => ({ ...v, ...fields }))
    setErrors((e) => ({ ...e, ...Object.fromEntries(Object.keys(fields).map((k) => [k, undefined])) }))
    setError('')
  }
  const update = (field) => (event) => fill({ [field]: event.target.value })

  async function submit(again) {
    const { reading, errors: next } = parseReading(values)
    if (!values.full_name.trim()) next.full_name = 'Name is required.'
    if (parseLoginId(values.mobile)?.type !== 'mobile') next.mobile = 'Enter a 10-digit mobile number.'
    setErrors(next)
    if (Object.values(next).some(Boolean)) return
    const name = values.full_name.trim()
    await save(async () => {
      await saveContact(contact?.id, activity.id, { full_name: name, mobile: values.mobile.trim(), ...reading })
      return again
    }, contact ? `Saved changes for ${name}.` : `${name} was added.`)
  }

  const labels = { full_name: 'Name · பெயர்', mobile: 'Phone · தொலைபேசி எண்', ...Object.fromEntries(measures.map((m) => [m.key, `${m.label} · ${m.ta}`])) }
  return (
    <Modal title={contact ? `Edit ${contact.full_name}` : 'Add a contact'} description={[activity.kind, activity.place, formatDay(activity.held_on)].filter(Boolean).join(' · ')} onClose={onClose} busy={saving}>
      <form
        className="space-y-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void submit(false)
        }}
      >
        <VoiceFill labels={labels} onFill={fill} example={EXAMPLES[measures.length] ?? FULL_EXAMPLE} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput id="ct-name" label={labels.full_name} autoComplete="off" value={values.full_name} onChange={update('full_name')} error={errors.full_name} />
          <TextInput id="ct-mobile" label={labels.mobile} type="tel" autoComplete="off" placeholder="98765 43210" value={values.mobile} onChange={update('mobile')} error={errors.mobile} />
        </div>
        {measures.length ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">Leave blank anything you didn't measure.</p>
            <ReadingFields values={values} errors={errors} onChange={update} measures={measures} />
          </div>
        ) : null}
        {error ? <Alert>{error}</Alert> : null}
        <Buttons saving={saving} label={contact ? 'Save changes' : 'Save'} busyLabel="Saving…" onClose={onClose}>
          {contact ? null : (
            <button type="button" className="btn-secondary" disabled={saving} onClick={() => void submit(true)}>
              Save and add another
            </button>
          )}
        </Buttons>
      </form>
    </Modal>
  )
}

const CALL_RESULTS = [
  ['', 'No answer, or no change'],
  ['Contacted', 'Spoke to them'],
  ['Trial Scheduled', 'Trial booked'],
  ['Visited Club', 'Visited the club'],
  ['Not Interested', 'Not interested'],
]

export function CallDialog({ contact, onClose, onSaved }) {
  const [status, setStatus] = useState('')
  const [next, setNext] = useState('')
  const [note, setNote] = useState('')
  const { saving, error, save } = useSave(onSaved)
  const closing = status === 'Not Interested'
  return (
    <Modal title="Log a call" description={`${contact.full_name} · ${contact.mobile}`} onClose={onClose} busy={saving} size="sm">
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          void save(() => logCall(contact.id, { note, status, next }), `Call with ${contact.full_name} saved.`)
        }}
      >
        <Field id="call-result" label="What happened">
          <select id="call-result" className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
            {CALL_RESULTS.map(([value, label]) => (
              <option key={label} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {closing ? null : (
          <TextInput id="call-next" label="Call again on" type="date" min={today()} value={next} onChange={(e) => setNext(e.target.value)} hint="Leave blank if no more calls are planned." />
        )}
        <TextArea id="call-note" label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        {error ? <Alert>{error}</Alert> : null}
        <Buttons saving={saving} label="Save call" busyLabel="Saving…" onClose={onClose} />
      </form>
    </Modal>
  )
}

export function DeleteContactDialog({ contact, onClose, onDeleted }) {
  return (
    <ConfirmDelete title={`Delete ${contact.full_name}?`} action={() => deleteContact(contact.id)} onClose={onClose} onDone={() => onDeleted(`${contact.full_name} was deleted.`)}>
      This removes their phone number, parameters and call notes. <strong>This can't be undone.</strong>
    </ConfirmDelete>
  )
}

export function DeleteActivityDialog({ activity, onClose, onDeleted }) {
  return (
    <ConfirmDelete title="Delete this activity?" action={() => deleteActivity(activity.id)} onClose={onClose} onDone={onDeleted}>
      {activity.kind} on {formatDay(activity.held_on)} will be removed. <strong>This can't be undone.</strong>
    </ConfirmDelete>
  )
}
