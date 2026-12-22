import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import Modal from './Modal'
import { Alert, Field } from './FormControls'
import VoiceFill from './VoiceFill'
import {
  addNewUser,
  ageFrom,
  bmiFrom,
  deleteNewUser,
  deleteReading,
  ENTERED_MEASURES,
  formatDay,
  parseReading,
  PROGRAMS,
  saveReading,
  today,
  updateNewUser,
  validateDetails,
} from '../lib/new-users'
import { ACQUISITION_METHODS, PROFESSION_SUGGESTIONS } from '../lib/roles'

// What the coach sees for each box, in English and Tamil.
const LABELS = {
  full_name: 'Name · பெயர்',
  mobile: 'Phone · தொலைபேசி எண்',
  acquisition_method: 'Acquisition method · எப்படி வந்தார்',
  profession: 'Profession · தொழில்',
  date_of_birth: 'Date of birth · பிறந்த தேதி',
  walked_in_on: 'Date walked in · வந்த தேதி',
  booked_program: 'Booked for · திட்டம்',
}
const READING_LABELS = Object.fromEntries(ENTERED_MEASURES.map((m) => [m.key, `${m.label} · ${m.ta}`]))

const hasErrors = (errors) => Object.values(errors).some(Boolean)

function Buttons({ saving, disabled = saving, label, busyLabel, onClose, danger = false, onClick }) {
  return (
    <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
      <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
        Cancel
      </button>
      <button
        type={onClick ? 'button' : 'submit'}
        className={`${danger ? 'btn-danger' : 'btn-primary'} sm:min-w-36`}
        onClick={onClick}
        disabled={disabled}
      >
        {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
        {saving ? busyLabel : label}
      </button>
    </div>
  )
}

function TextInput({ id, label, error, hint, ...props }) {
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

function Select({ id, label, error, options, ...props }) {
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

/** The body-parameter boxes, with BMI worked out as you type. */
function ReadingFields({ values, errors, onChange }) {
  const bmi = bmiFrom(values.height_cm, values.weight_kg)
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      {ENTERED_MEASURES.map((m) => (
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

/** Add (no `person`) or edit a New User. Adding also takes the first body reading. */
export function NewUserDialog({ person, onClose, onSaved }) {
  const [values, setValues] = useState({
    full_name: person?.full_name ?? '',
    mobile: person?.mobile ?? '',
    acquisition_method: person?.acquisition_method ?? '',
    profession: person?.profession ?? '',
    date_of_birth: person?.date_of_birth ?? '',
    walked_in_on: person ? (person.walked_in_on ?? '') : today(),
    booked_program: person?.booked_program ?? '',
  })
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [filling, setFilling] = useState(false)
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
            onBusy={setFilling}
            example="“பெயர் முருகன். போன் நம்பர் 98765 43210. விவசாயி. பிறந்த தேதி 14 மார்ச் 1988. நண்பர் மூலமாக இன்று வந்தார். 9 நாள் ட்ரையல். உயரம் 165, எடை 72.5, உடல் கொழுப்பு 28.”"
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
        {person ? null : (
          <fieldset className="border-t border-pine-950/10 pt-5">
            <legend className="float-left w-full font-display text-xl font-medium text-pine-950">Body parameters</legend>
            <p className="clear-both mb-4 pt-1 text-sm text-muted">
              Saved as their first reading, on the date they walked in. Leave blank anything you didn't measure.
            </p>
            <ReadingFields values={values} errors={errors} onChange={update} />
          </fieldset>
        )}
        {formError ? <Alert>{formError}</Alert> : null}
        <Buttons saving={saving} disabled={saving || filling} label={person ? 'Save changes' : 'Add New User'} busyLabel="Saving…" onClose={onClose} />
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
  const [filling, setFilling] = useState(false)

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
          onBusy={setFilling}
          example="“எடை 71.8, உடல் கொழுப்பு 27.5, பி.எம்.ஆர் 1450, உடல் வயது 42, தசை 26.”"
        />
        <div className="sm:max-w-56">
          <TextInput id="nu-measured" label="Date measured · அளந்த தேதி" type="date" max={today()} value={values.measured_on} onChange={update('measured_on')} error={errors.measured_on} />
        </div>
        <ReadingFields values={values} errors={errors} onChange={update} />
        {formError ? <Alert>{formError}</Alert> : null}
        <Buttons saving={saving} disabled={saving || filling} label="Save reading" busyLabel="Saving…" onClose={onClose} />
      </form>
    </Modal>
  )
}

function ConfirmDelete({ title, children, action, onClose, onDone }) {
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
      This permanently removes <strong>{person.full_name}</strong> and all their body-parameter history.{' '}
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
      This removes the reading from <strong>{day}</strong>. <strong>This can't be undone.</strong>
    </ConfirmDelete>
  )
}
