import { useCallback, useEffect, useState } from 'react'
import { Copy, ListChecks, LoaderCircle, Pencil, Plus, Trash2 } from 'lucide-react'
import { Alert } from './FormControls'
import { ConfirmDelete } from './NewUserDialogs'
import PrescriptionEditor from './PrescriptionEditor'
import PlanWizard from './PlanWizard'
import RoutineEditor from './RoutineEditor'
import RoutineList from './RoutineList'
import { saveRoutine } from '../lib/food'
import { routineProducts } from '../lib/food-rules'
import { formatDay } from '../lib/new-users'
import { deletePrescription, formatRupees, getPrescriptions, levelLabel, savedTotals } from '../lib/prescriptions'
import { ROLE_LABELS } from '../lib/roles'

/** A person's wellness plans ("prescriptions" in the database), newest first. Loads by itself, so the rest of the page never waits for it. */
export default function Prescriptions({ person, isSelf }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState(null)

  const load = useCallback(
    () =>
      getPrescriptions(person.id)
        .then((result) => {
          setData(result)
          setError('')
          return result
        })
        .catch((err) => setError(err.message)),
    [person.id],
  )
  useEffect(() => {
    void load()
  }, [load])

  const close = () => setDialog(null)
  function done(message) {
    close()
    setNotice(message)
    void load()
  }

  // Products new to the food plan still need a quantity, so the quantities open next.
  async function saveFoodPlan(plan, routine) {
    await saveRoutine(plan.id, routine)
    const saved = (await load())?.list.find((p) => p.id === plan.id)
    const inPlan = new Set(plan.items.map((i) => i.product_id))
    const before = routineProducts(plan.routine)
    const added = [...routineProducts(routine).keys()].filter((id) => !before.has(id) && !inPlan.has(id))
    setNotice('Food plan saved.')
    setDialog(saved && added.length ? { type: 'edit', prescription: saved, intro: 'Food plan saved. Now fill in the quantity for the products you added.' } : null)
  }

  return (
    <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-pine-950/10 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-medium text-pine-950">Wellness/Food plans</h2>
        {data?.canPrescribe ? (
          <button type="button" className="btn-primary" onClick={() => setDialog({ type: 'new' })}>
            <Plus className="size-4" aria-hidden="true" /> New Wellness/Food plan
          </button>
        ) : null}
      </div>
      {notice ? (
        <div className="mt-4">
          <Alert tone="success">{notice}</Alert>
        </div>
      ) : null}
      {error ? (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      ) : null}
      {!data && !error ? (
        <p className="flex items-center gap-2 py-6 text-sm text-muted">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading…
        </p>
      ) : null}
      {data?.list.length === 0 ? <p className="mt-3 text-sm text-muted">No wellness plan yet.</p> : null}

      {data?.list.map((p, i) => {
        const totals = savedTotals(p.items)
        return (
          <details key={p.id} open={i === 0} className="mt-4 rounded-2xl ring-1 ring-pine-950/10">
            <summary className="cursor-pointer rounded-2xl px-4 py-3 hover:bg-sand-50">
              <span className="font-semibold break-words text-pine-950">{p.name}</span>
              <span className="mt-0.5 block text-xs text-muted tabular-nums">
                {formatDay(p.prescribed_on)} · {formatRupees(totals.amount)} · {totals.vp} VP
              </span>
            </summary>
            <div className="px-4 pb-4">
              <ul className="divide-y divide-pine-950/5">
                {p.items.map((item) => (
                  <li key={item.id} className="flex justify-between gap-4 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium break-words text-pine-950">{item.name}</p>
                      <p className="text-xs text-muted">{item.category}</p>
                      {item.directions ? <p className="mt-0.5 break-words text-ink">{item.directions}</p> : null}
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="font-medium text-pine-950">{formatRupees(item.qty * item.unit_price)}</p>
                      <p className="text-xs text-muted">
                        {item.qty} × {formatRupees(item.unit_price)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
              <dl className="mt-2 space-y-1 border-t border-pine-950/10 pt-3 text-sm tabular-nums">
                <div className="flex justify-between font-semibold text-pine-950">
                  <dt>Total{isSelf ? '' : ` (${levelLabel(p.price_level)})`}</dt>
                  <dd>{formatRupees(totals.amount)}</dd>
                </div>
                {p.price_level !== 'mrp' ? (
                  <div className="flex justify-between text-muted">
                    <dt>At MRP</dt>
                    <dd>{formatRupees(totals.mrp)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between text-muted">
                  <dt>VP</dt>
                  <dd>{totals.vp}</dd>
                </div>
              </dl>
              {p.notes ? <p className="mt-3 text-sm leading-6 break-words whitespace-pre-line text-ink">{p.notes}</p> : null}
              <details className="mt-4 rounded-xl bg-sand-50 px-4 py-3 ring-1 ring-pine-950/5">
                <summary className="cursor-pointer text-sm font-semibold text-pine-950">Food plan</summary>
                <div className="mt-2">
                  <RoutineList routine={p.routine} />
                </div>
              </details>
              {p.created_by_name ? (
                <p className="mt-2 text-xs text-muted">
                  By {p.created_by_name} ({ROLE_LABELS[p.created_by_role] ?? p.created_by_role})
                </p>
              ) : null}
              {data.canPrescribe ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className="btn-secondary" onClick={() => setDialog({ type: 'routine', prescription: p })}>
                    <ListChecks className="size-4" aria-hidden="true" /> Edit food plan
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => setDialog({ type: 'edit', prescription: p })}>
                    <Pencil className="size-4" aria-hidden="true" /> Edit quantities
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => setDialog({ type: 'new', copyOf: p })}>
                    <Copy className="size-4" aria-hidden="true" /> Copy to new
                  </button>
                  <button
                    type="button"
                    className="btn-secondary text-red-700 hover:bg-red-50"
                    onClick={() => setDialog({ type: 'delete', prescription: p })}
                  >
                    <Trash2 className="size-4" aria-hidden="true" /> Delete
                  </button>
                </div>
              ) : null}
            </div>
          </details>
        )
      })}

      {dialog?.type === 'new' ? (
        <PlanWizard
          person={person}
          copyOf={dialog.copyOf}
          lastLevel={data?.list[0]?.price_level}
          onClose={close}
          onSaved={done}
        />
      ) : null}
      {dialog?.type === 'edit' ? (
        <PrescriptionEditor
          person={person}
          prescription={dialog.prescription}
          intro={dialog.intro}
          onClose={close}
          onSaved={done}
        />
      ) : null}
      {dialog?.type === 'routine' ? (
        <RoutineEditor
          title="Food plan"
          description={dialog.prescription.name}
          routine={dialog.prescription.routine}
          usedIds={dialog.prescription.items.map((i) => i.product_id)}
          submitLabel="Save food plan"
          onClose={close}
          onSubmit={(routine) => saveFoodPlan(dialog.prescription, routine)}
        />
      ) : null}
      {dialog?.type === 'delete' ? (
        <ConfirmDelete
          title="Delete this wellness plan?"
          action={() => deletePrescription(dialog.prescription.id)}
          onClose={close}
          onDone={() => done('Wellness plan deleted.')}
        >
          This removes <strong>{dialog.prescription.name}</strong>. <strong>This can't be undone.</strong>
        </ConfirmDelete>
      ) : null}
    </section>
  )
}
