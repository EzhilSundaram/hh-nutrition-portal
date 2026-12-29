import { useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import Modal from './Modal'
import { Alert, Field, PasswordField } from './FormControls'
import VoiceFill from './VoiceFill'
import {
  addNewUser,
  ageFrom,
  bmiFrom,
  deleteNewUser,
  deleteNote,
  deleteReading,
  enableLogin,
  ENTERED_MEASURES,
  formatDay,
  listCounsellors,
  parseReading,
  PROGRAMS,
  saveCounselling,
  saveHhId,
  saveNote,
  saveReading,
  setLoginPassword,
  today,
  updateNewUser,
  updateOwnDetails,
  validateDetails,
} from '../lib/new-users'
import { realEmail } from '../lib/login-id'
import { ACQUISITION_METHODS, PROFESSION_SUGGESTIONS, ROLE_LABELS } from '../lib/roles'

// What the coach sees for each box, in English and Tamil.
const LABELS = {
  full_name: 'Name · பெயர்',
  mobile: 'Phone · தொலைபேசி எண்',
  acquisition_method: 'Acquisition method · எப்படி வந்தார்',
  profession: 'Profession · தொழில்',
  date_of_birth: 'Date of birth · பிறந்த தேதி',
  walked_in_on: 'Date walked in · வந்த தேதி',
  booked_program: 'Booked for · திட்டம்',
  counselled_by_id: 'Counselled by · ஆலோசனை வழங்கியவர்',
  counsellor_recommendation: 'Recommendation · பரிந்துரை',
}
const READING_LABELS = Object.fromEntries(ENTERED_MEASURES.map((m) => [m.key, `${m.label} · ${m.ta}`]))

const hasErrors = (errors) => Object.values(errors).some(Boolean)

export function Buttons({ saving, label, busyLabel, onClose, danger = false, onClick, children }) {
  return (
    <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
      <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
        Cancel
      </button>
      {children}
      <button
        type={onClick ? 'button' : 'submit'}
        className={`${danger ? 'btn-danger' : 'btn-primary'} sm:min-w-36`}
        onClick={onClick}
        disabled={saving}
      >
        {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
        {saving ? busyLabel : label}
      </button>
    </div>
  )
}

export function TextInput({ id, label, error, hint, ...props }) {
  return (
    <Field id={id} label={label} error={error} hint={hint}>
      <input
        id={id}
        className="field"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        {...props}
      />
    </Field>
  )
}

export function Select({ id, label, error, options, ...props }) {
  return (
    <Field id={id} label={label} error={error}>
      <select
        id={id}
        className="field"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        {...props}
      >
        <option value="">Choose…</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </Field>
  )
}

export function TextArea({ id, label, error, hint, ...props }) {
  return (
    <Field id={id} label={label} error={error} hint={hint}>
      <textarea
        id={id}
        className="field min-h-24 resize-y"
        maxLength={2000}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        {...props}
      />
    </Field>
  )
}

/** Choose the counsellor from all Coaches, Associates and Super Admins, and write what they recommend. */
function CounsellingFields({ personId, counsellorId, recommendation, onCounsellor, onRecommendation, lockCounsellor = false }) {
  const [choices, setChoices] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    listCounsellors()
      .then((rows) => active && setChoices(rows))
      .catch((err) => active && setError(err.message))
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="space-y-4">
      <Field id="nu-counsellor" label={LABELS.counselled_by_id} error={error}>
        <select id="nu-counsellor" className="field" value={choices ? counsellorId : ''} onChange={onCounsellor} disabled={!choices || lockCounsellor}>
          <option value="">{choices || error ? 'Not chosen' : 'Loading…'}</option>
          {choices
            ?.filter((c) => c.id !== personId)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name || 'Unnamed'} ({ROLE_LABELS[c.role]})
              </option>
            ))}
        </select>
      </Field>
      <TextArea
        id="nu-recommendation"
        label={LABELS.counsellor_recommendation}
        hint="They will see this when they sign in."
        value={recommendation}
        onChange={onRecommendation}
      />
    </div>
  )
}

/** The body-parameter boxes, with BMI worked out as you type. */
export function ReadingFields({ values, errors, onChange, measures = ENTERED_MEASURES }) {
  const bmi = bmiFrom(values.height_cm, values.weight_kg)
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      {measures.map((m) => (
        <TextInput
          key={m.key}
          id={`nu-${m.key}`}
          label={`${READING_LABELS[m.key]}${m.unit ? ` (${m.unit})` : ''}`}
          type="number"
          inputMode="decimal"
          step={m.step}
          value={values[m.key] ?? ''}
          onChange={onChange(m.key)}
          error={errors[m.key]}
        />
      ))}
      <div className="space-y-1.5">
        <p className="text-sm font-medium text-ink">BMI</p>
        <p className="rounded-xl bg-sand-50 px-3.5 py-2.5 text-sm ring-1 ring-pine-950/10" aria-live="polite">
          {bmi ?? <span className="text-muted">Automatic</span>}
        </p>
      </div>
    </div>
  )
}

/**
 * Add (no `person`) or edit a New User. Adding also takes the first body reading.
 * `contact` starts the form from someone met at an activity.
 */
export function NewUserDialog({ person, contact, onClose, onSaved }) {
  const [values, setValues] = useState({
    full_name: (person ?? contact)?.full_name ?? '',
    mobile: (person ?? contact)?.mobile ?? '',
    acquisition_method: (person ?? contact)?.acquisition_method ?? '',
    profession: person?.profession ?? '',
    date_of_birth: person?.date_of_birth ?? '',
    walked_in_on: person ? (person.walked_in_on ?? '') : today(),
    booked_program: person?.booked_program ?? '',
    counselled_by_id: person?.counselled_by_id ?? '',
    counsellor_recommendation: person?.counsellor_recommendation ?? '',
  })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const age = ageFrom(values.date_of_birth)

  const update = (field) => (event) => {
    setValues((current) => ({ ...current, [field]: event.target.value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setFormError('')
  }
  function fill(fields) {
    setValues((current) => ({ ...current, ...fields }))
    setErrors((current) => ({ ...current, ...Object.fromEntries(Object.keys(fields).map((key) => [key, undefined])) }))
    setFormError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const parsed = person ? { errors: {} } : parseReading(values)
    const nextErrors = { ...validateDetails(values), ...parsed.errors }
    setErrors(nextErrors)
    if (hasErrors(nextErrors)) {
      setFormError('Please check the highlighted boxes.')
      return
    }
    setSaving(true)
    setFormError('')
    try {
      if (person) await updateNewUser(person.id, values)
      else await addNewUser(values, parsed.empty ? null : parsed.reading)
      onSaved(person ? `Saved changes for ${values.full_name.trim()}.` : `${values.full_name.trim()} was added.`)
    } catch (error) {
      setFormError(error.message)
      setSaving(false)
    }
  }

  return (
    <Modal
      title={person ? `Edit ${person.full_name}` : 'Add a New User'}
      description={person ? undefined : 'You will be saved as their referrer.'}
      onClose={onClose}
      busy={saving}
    >
      <form className="space-y-6" onSubmit={handleSubmit} noValidate>
        {person ? null : (
          <VoiceFill
            labels={{ ...LABELS, ...READING_LABELS }}
            onFill={fill}
            example="“பெயர் முருகன். போன் நம்பர் 98765 43210. தொழில் விவசாயி. பிறந்த தேதி 14 மார்ச் 1988. நண்பர் மூலமாக இன்று வந்தார். 9 நாள் ட்ரையல். உயரம் 165, எடை 72.5, உடல் கொழுப்பு 28.”"
          />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput id="nu-name" label={LABELS.full_name} autoComplete="off" value={values.full_name} onChange={update('full_name')} error={errors.full_name} />
          <TextInput
            id="nu-mobile"
            label={LABELS.mobile}
            type="tel"
            autoComplete="off"
            placeholder="98765 43210"
            value={values.mobile}
            onChange={update('mobile')}
            error={errors.mobile}
          />
          <Select id="nu-method" label={LABELS.acquisition_method} options={ACQUISITION_METHODS} value={values.acquisition_method} onChange={update('acquisition_method')} error={errors.acquisition_method} />
          <TextInput id="nu-profession" label={LABELS.profession} list="nu-professions" autoComplete="off" value={values.profession} onChange={update('profession')} />
          <datalist id="nu-professions">
            {PROFESSION_SUGGESTIONS.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
          <TextInput
            id="nu-dob"
            label={LABELS.date_of_birth}
            type="date"
            min="1900-01-01"
            max={today()}
            value={values.date_of_birth}
            onChange={update('date_of_birth')}
            error={errors.date_of_birth}
            hint={age === null ? 'Age is worked out from this.' : `Age: ${age}`}
          />
          <TextInput id="nu-walked" label={LABELS.walked_in_on} type="date" max={today()} value={values.walked_in_on} onChange={update('walked_in_on')} error={errors.walked_in_on} />
          <Select id="nu-program" label={LABELS.booked_program} options={PROGRAMS} value={values.booked_program} onChange={update('booked_program')} error={errors.booked_program} />
        </div>
        <fieldset className="border-t border-pine-950/10 pt-5">
          <legend className="float-left mb-4 w-full font-display text-xl font-medium text-pine-950">Counselling</legend>
          <div className="clear-both">
            <CounsellingFields
              personId={person?.id}
              counsellorId={values.counselled_by_id}
              recommendation={values.counsellor_recommendation}
              onCounsellor={update('counselled_by_id')}
              onRecommendation={update('counsellor_recommendation')}
            />
          </div>
        </fieldset>
        {person ? null : (
          <fieldset className="border-t border-pine-950/10 pt-5">
            <legend className="float-left w-full font-display text-xl font-medium text-pine-950">Body parameters</legend>
            <p className="clear-both mb-4 pt-1 text-sm text-muted">
              Saved as {contact ? 'a' : 'their first'} reading, on the date they walked in. Leave blank anything you didn't measure.
              {contact ? ' What you measured at the activity is added to their history by itself.' : ''}
            </p>
            <ReadingFields values={values} errors={errors} onChange={update} />
          </fieldset>
        )}
        {formError ? <Alert>{formError}</Alert> : null}
        <Buttons saving={saving} label={person ? 'Save changes' : 'Add New User'} busyLabel="Saving…" onClose={onClose} />
      </form>
    </Modal>
  )
}

/** Add or correct one dated body reading. */
export function ReadingDialog({ person, reading, lastHeight, onClose, onSaved }) {
  const [values, setValues] = useState(() => ({
    measured_on: today(),
    height_cm: lastHeight ?? '',
    ...(reading ?? {}),
  }))
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const update = (field) => (event) => {
    setValues((current) => ({ ...current, [field]: event.target.value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setFormError('')
  }
  function fill(fields) {
    setValues((current) => ({ ...current, ...fields }))
    setErrors((current) => ({ ...current, ...Object.fromEntries(Object.keys(fields).map((key) => [key, undefined])) }))
    setFormError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const { reading: numbers, errors: nextErrors } = parseReading(values)
    if (!values.measured_on) nextErrors.measured_on = 'Date is required.'
    else if (values.measured_on > today()) nextErrors.measured_on = "This date can't be in the future."
    setErrors(nextErrors)
    if (hasErrors(nextErrors)) return
    // Height is filled in for you, so it alone isn't a new reading.
    if (Object.entries(numbers).every(([key, v]) => key === 'height_cm' || v === null)) {
      setFormError('Enter at least one measurement besides height.')
      return
    }
    setSaving(true)
    setFormError('')
    try {
      await saveReading(person.id, reading?.id, { ...numbers, measured_on: values.measured_on })
      onSaved(`Reading for ${formatDay(values.measured_on)} saved.`)
    } catch (error) {
      setFormError(error.message)
      setSaving(false)
    }
  }

  return (
    <Modal
      title={reading ? 'Correct this reading' : 'Add a reading'}
      description={reading ? 'Use this to fix a typing mistake. For new measurements, add a new reading.' : person.full_name}
      onClose={onClose}
      busy={saving}
    >
      <form className="space-y-5" onSubmit={handleSubmit} noValidate>
        <VoiceFill
          labels={{ measured_on: 'Date measured · அளந்த தேதி', ...READING_LABELS }}
          onFill={fill}
          example="“எடை 71.8, உடல் கொழுப்பு 27.5, உள்ளுறுப்பு கொழுப்பு 9, பி.எம்.ஆர் 1450, உடல் வயது 42, டி.எஸ்.எஃப் 28.4, தசை 26.”"
        />
        <div className="sm:max-w-56">
          <TextInput id="nu-measured" label="Date measured · அளந்த தேதி" type="date" max={today()} value={values.measured_on} onChange={update('measured_on')} error={errors.measured_on} />
        </div>
        <ReadingFields values={values} errors={errors} onChange={update} />
        {formError ? <Alert>{formError}</Alert> : null}
        <Buttons saving={saving} label="Save reading" busyLabel="Saving…" onClose={onClose} />
      </form>
    </Modal>
  )
}

export function ConfirmDelete({ title, children, action, onClose, onDone }) {
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(false)

  async function handleDelete() {
    setDeleting(true)
    setError('')
    try {
      await action()
      onDone()
    } catch (err) {
      setError(err.message)
      setDeleting(false)
    }
  }

  return (
    <Modal title={title} onClose={onClose} busy={deleting} size="sm">
      <div className="space-y-4 text-sm leading-6 text-ink">
        {error ? <Alert>{error}</Alert> : null}
        <p>{children}</p>
        <Buttons danger saving={deleting} label="Delete permanently" busyLabel="Deleting…" onClose={onClose} onClick={handleDelete} />
      </div>
    </Modal>
  )
}

export function DeleteNewUserDialog({ person, onClose, onDeleted }) {
  return (
    <ConfirmDelete
      title={`Delete ${person.full_name}?`}
      action={() => deleteNewUser(person.id)}
      onClose={onClose}
      onDone={() => onDeleted(`${person.full_name} was deleted.`)}
    >
      This permanently removes <strong>{person.full_name}</strong>, all their body-parameter history, attendance, food tracking, wellness plans and notes, and their login if they have one.{' '}
      <strong>This can't be undone.</strong>
    </ConfirmDelete>
  )
}

export function DeleteReadingDialog({ reading, onClose, onDeleted }) {
  const day = formatDay(reading.measured_on)
  return (
    <ConfirmDelete
      title="Delete this reading?"
      action={() => deleteReading(reading.id)}
      onClose={onClose}
      onDone={() => onDeleted(`Reading for ${day} deleted.`)}
    >
      This removes the reading from <strong>{day}</strong> and any notes on it. <strong>This can't be undone.</strong>
    </ConfirmDelete>
  )
}

export function DeleteNoteDialog({ note, onClose, onDeleted }) {
  return (
    <ConfirmDelete title="Delete this note?" action={() => deleteNote(note.id)} onClose={onClose} onDone={() => onDeleted('Note deleted.')}>
      “{note.note}” <strong>This can't be undone.</strong>
    </ConfirmDelete>
  )
}

/** A small one-form dialog: runs `action`, then `onSaved(message)`. */
export function FormDialog({ title, description, label, busyLabel, action, onClose, onSaved, children }) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      onSaved(await action())
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <Modal title={title} description={description} onClose={onClose} busy={saving} size="sm">
      <form className="space-y-5" onSubmit={handleSubmit} noValidate>
        {children}
        {error ? <Alert>{error}</Alert> : null}
        <Buttons saving={saving} label={label} busyLabel={busyLabel} onClose={onClose} />
      </form>
    </Modal>
  )
}

/** Add or edit a note on one reading day. */
export function NoteDialog({ reading, note, onClose, onSaved }) {
  const [text, setText] = useState(note?.note ?? '')
  return (
    <FormDialog
      title={note ? 'Edit your note' : 'Add a recommendation or note'}
      description={`For the reading on ${formatDay(reading.measured_on)}`}
      label="Save note"
      busyLabel="Saving…"
      onClose={onClose}
      onSaved={onSaved}
      action={async () => {
        if (!text.trim()) throw new Error('Write something first.')
        await saveNote(reading.id, note?.id, text.trim())
        return 'Note saved.'
      }}
    >
      <TextArea id="note-text" label="Note · குறிப்பு" hint="They will see this, with your name." value={text} onChange={(e) => setText(e.target.value)} />
    </FormDialog>
  )
}

export function CounsellingDialog({ person, canChoose, onClose, onSaved }) {
  const [counsellorId, setCounsellorId] = useState(person.counselled_by_id ?? '')
  const [recommendation, setRecommendation] = useState(person.counsellor_recommendation ?? '')
  return (
    <FormDialog
      title="Counselling"
      description={person.full_name}
      label="Save"
      busyLabel="Saving…"
      onClose={onClose}
      onSaved={onSaved}
      action={async () => {
        await saveCounselling(person.id, counsellorId, recommendation)
        return 'Counselling saved.'
      }}
    >
      <CounsellingFields
        personId={person.id}
        counsellorId={counsellorId}
        recommendation={recommendation}
        onCounsellor={(e) => setCounsellorId(e.target.value)}
        onRecommendation={(e) => setRecommendation(e.target.value)}
        lockCounsellor={!canChoose}
      />
    </FormDialog>
  )
}

const LOGIN_WAYS = [
  { value: 'password', label: 'Set a password for them', hint: 'No email needed. They sign in with their mobile number.' },
  { value: 'email', label: 'Email them a link', hint: 'They choose their own password.' },
]

/** The unique ID a person gets when they sign up as a customer. */
export function HhIdDialog({ person, onClose, onSaved }) {
  const [hhId, setHhId] = useState(person.hh_id ?? '')
  return (
    <FormDialog
      title="HH ID"
      description={person.full_name}
      label="Save"
      busyLabel="Saving…"
      onClose={onClose}
      onSaved={onSaved}
      action={async () => {
        await saveHhId(person.id, hhId)
        return hhId.trim() ? 'HH ID saved.' : 'HH ID removed.'
      }}
    >
      <TextInput
        id="hh-id"
        label="HH ID"
        hint="Fill this in once they have signed up. Each ID belongs to one person."
        maxLength={40}
        autoComplete="off"
        autoCapitalize="characters"
        value={hhId}
        onChange={(e) => setHhId(e.target.value)}
      />
    </FormDialog>
  )
}

/** Members keep their own details up to date. */
export function OwnDetailsDialog({ person, onClose, onSaved }) {
  const [values, setValues] = useState({
    full_name: person.full_name ?? '',
    profession: person.profession ?? '',
    date_of_birth: person.date_of_birth ?? '',
    health_condition: person.health_condition ?? '',
  })
  const update = (field) => (e) => setValues((current) => ({ ...current, [field]: e.target.value }))
  return (
    <FormDialog
      title="My details"
      label="Save"
      busyLabel="Saving…"
      onClose={onClose}
      onSaved={onSaved}
      action={async () => {
        if (!values.full_name.trim()) throw new Error('Name is required.')
        if (values.date_of_birth && (values.date_of_birth > today() || values.date_of_birth < '1900-01-01')) {
          throw new Error('Check the date of birth.')
        }
        await updateOwnDetails(person.id, values)
        return 'Your details were saved.'
      }}
    >
      <TextInput id="own-name" label={LABELS.full_name} autoComplete="name" value={values.full_name} onChange={update('full_name')} />
      <TextInput id="own-profession" label={LABELS.profession} value={values.profession} onChange={update('profession')} />
      <TextInput id="own-dob" label={LABELS.date_of_birth} type="date" min="1900-01-01" max={today()} value={values.date_of_birth} onChange={update('date_of_birth')} />
      <TextArea
        id="own-health"
        label="Health / wellness focus · உடல்நலம்"
        hint="Your coach can see this."
        value={values.health_condition}
        onChange={update('health_condition')}
      />
    </FormDialog>
  )
}

/** Choose between a password set here and an email link. */
export function LoginWayPicker({ value, onChange }) {
  return (
    <fieldset className="space-y-2">
      <legend className="sr-only">How they will sign in</legend>
      {LOGIN_WAYS.map((w) => (
        <label
          key={w.value}
          className={`flex cursor-pointer gap-3 rounded-2xl px-4 py-3 ring-1 ${value === w.value ? 'bg-pine-50 ring-pine-700' : 'bg-white ring-pine-950/15'}`}
        >
          <input type="radio" name="login-way" className="mt-1 accent-pine-800" checked={value === w.value} onChange={() => onChange(w.value)} />
          <span>
            <span className="block text-sm font-semibold text-pine-950">{w.label}</span>
            <span className="block text-xs text-muted">{w.hint}</span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}

/** Turn on a portal login, or change it: by a password set here, or by an email link. */
export function LoginDialog({ person, startWith, onClose, onSaved }) {
  const currentEmail = realEmail(person.email)
  const [way, setWay] = useState(startWith ?? (currentEmail ? 'email' : 'password'))
  const [email, setEmail] = useState(currentEmail ?? '')
  const [password, setPassword] = useState('')
  const byPassword = way === 'password'
  return (
    <FormDialog
      title={person.email ? `Login for ${person.full_name}` : `Enable login for ${person.full_name}`}
      label={byPassword ? (person.email ? 'Set new password' : 'Enable login') : currentEmail ? 'Send email again' : 'Send email link'}
      busyLabel={byPassword ? 'Saving…' : 'Sending…'}
      onClose={onClose}
      onSaved={onSaved}
      action={async () => {
        if (byPassword && password.length < 8) throw new Error('Use at least 8 characters for the password.')
        return (await (byPassword ? setLoginPassword(person.id, password) : enableLogin(person.id, email))).message
      }}
    >
      <LoginWayPicker value={way} onChange={setWay} />
      {byPassword ? (
        <>
          <p className="text-sm text-ink">
            They sign in with mobile: <strong>{person.mobile || 'not saved yet'}</strong>
          </p>
          <PasswordField
            id="login-password"
            label="Password · கடவுச்சொல்"
            autoComplete="new-password"
            hint="At least 8 characters. Tell them in person: it isn't sent or shown again."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {currentEmail ? (
            <p className="text-xs leading-5 text-muted">
              Use this if they can't use the invite sent to {currentEmail}. That invite stops working, and they sign in with
              their mobile number instead.
            </p>
          ) : null}
        </>
      ) : (
        <TextInput
          id="login-email"
          label="Their email · மின்னஞ்சல்"
          type="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          hint={person.email && !currentEmail ? 'The password you set earlier will stop working.' : undefined}
        />
      )}
    </FormDialog>
  )
}
