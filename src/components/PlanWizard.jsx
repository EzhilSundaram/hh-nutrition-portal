import { useState } from 'react'
import PrescriptionEditor from './PrescriptionEditor'
import RoutineEditor from './RoutineEditor'
import { dropRemoved } from '../lib/food-rules'
import { chosenFrom } from '../lib/prescriptions'

/** A new wellness plan: the food plan first, then quantities for its products. Saved together at the end. */
export default function PlanWizard({ person, copyOf, lastLevel, onClose, onSaved }) {
  const [step, setStep] = useState(1)
  const [started, setStarted] = useState(Boolean(copyOf))
  const [routine, setRoutine] = useState(copyOf?.routine ?? null)
  const [draft, setDraft] = useState({ values: null, chosen: chosenFrom(copyOf?.items) })

  if (step === 1) {
    return (
      <RoutineEditor
        title="New Wellness/Food plan"
        description={`${person.full_name} · Step 1 of 2: Food plan`}
        routine={routine}
        startDirty={started}
        usedIds={Object.keys(draft.chosen)}
        submitLabel="Next: quantities"
        onClose={onClose}
        onSubmit={(next) => {
          setDraft((d) => ({ ...d, chosen: dropRemoved(d.chosen, routine, next) }))
          setRoutine(next)
          setStarted(true)
          setStep(2)
        }}
      />
    )
  }
  return (
    <PrescriptionEditor
      person={person}
      copyOf={copyOf}
      draft={draft}
      routine={routine}
      lastLevel={lastLevel}
      onBack={(current) => {
        setDraft(current)
        setStep(1)
      }}
      onClose={onClose}
      onSaved={onSaved}
    />
  )
}
