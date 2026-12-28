import { useEffect, useMemo, useState } from 'react'
import { LoaderCircle, X } from 'lucide-react'
import Modal from './Modal'
import { Alert } from './FormControls'
import { saveRoutine } from '../lib/food'
import { parseLitres, routineSteps, stepName, WATER } from '../lib/food-rules'
import { listProducts } from '../lib/prescriptions'

/** Products and a recommendation for each step of the day. */
export default function RoutineEditor({ plan, startFrom, onClose, onSaved }) {
  const [steps, setSteps] = useState(() =>
    routineSteps(startFrom ?? plan.routine).map((s) => ({ ...s, litres: s.litres ?? '' })),
  )
  const [products, setProducts] = useState([])
  const [dirty, setDirty] = useState(Boolean(startFrom))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    listProducts()
      .then((rows) => active && setProducts(rows.filter((p) => p.active)))
      .catch((err) => active && setError(err.message))
    return () => {
      active = false
    }
  }, [])

  // This plan's own products first, then the whole list by category.
  const groups = useMemo(() => {
    const mine = new Set(plan.items.map((i) => i.product_id))
    const byGroup = new Map([['In this plan', products.filter((p) => mine.has(p.id))]])
    for (const p of products) if (!mine.has(p.id)) byGroup.set(p.category, [...(byGroup.get(p.category) ?? []), p])
    return [...byGroup].filter(([, list]) => list.length)
  }, [plan.items, products])

  function change(key, values) {
    setSteps((current) => current.map((s) => (s.key === key ? { ...s, ...values } : s)))
    setDirty(true)
  }
  function addProduct(step, id) {
    const product = products.find((p) => p.id === id)
    if (product && !step.products.some((p) => p.id === id)) {
      change(step.key, { products: [...step.products, { id, name: product.name }] })
    }
  }
  function close() {
    if (dirty && !window.confirm('Close without saving this daily routine?')) return
    onClose()
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const { litres, error: problem } = parseLitres(steps.find((s) => s.key === WATER).litres)
    if (problem || (litres !== null && litres < 0.5)) return setError('Enter a water goal from 0.5 to 15 litres.')
    if (!steps.some((s) => s.on)) return setError('Keep at least one step.')
    setSaving(true)
    setError('')
    try {
      await saveRoutine(plan.id, steps.map((s) => ({ ...s, litres: s.key === WATER ? litres : null })))
      onSaved('Daily routine saved.')
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
    return undefined
  }

  return (
    <Modal
      title="Daily routine"
      description={`${plan.name}. Add products and a recommendation where needed. Untick a step to leave it out.`}
      onClose={close}
      busy={saving}
      size="lg"
    >
      <form onSubmit={handleSubmit} noValidate>
        <ol className="divide-y divide-pine-950/10">
          {steps.map((s) => (
            <li key={s.key} className="py-4 first:pt-0">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0 accent-pine-800"
                  checked={s.on}
                  onChange={(e) => change(s.key, { on: e.target.checked })}
                />
                <span className={`text-sm font-semibold ${s.on ? 'text-pine-950' : 'text-muted line-through'}`}>
                  {s.key}. {stepName(s)}
                  {s.guide ? <span className="block text-xs font-normal text-muted">{s.guide}</span> : null}
                </span>
              </label>
              {s.on ? (
                <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:pl-8">
                  {s.key === WATER ? (
                    <label className="relative block">
                      <span className="sr-only">Water goal in litres</span>
                      <input
                        className="field pr-16"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="Goal, e.g. 3"
                        value={s.litres}
                        onChange={(e) => change(s.key, { litres: e.target.value })}
                      />
                      <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-xs text-muted">litres</span>
                    </label>
                  ) : (
                    <div className="min-w-0">
                      <select
                        className="field"
                        aria-label={`Add a product to ${stepName(s)}`}
                        value=""
                        onChange={(e) => addProduct(s, e.target.value)}
                      >
                        <option value="">Add a product…</option>
                        {groups.map(([group, list]) => (
                          <optgroup key={group} label={group}>
                            {list.map((p) => (
                              <option key={p.id} value={p.id} disabled={s.products.some((x) => x.id === p.id)}>
                                {p.name}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      {s.products.length ? (
                        <ul className="mt-2 flex flex-col items-start gap-1.5">
                          {s.products.map((p) => (
                            <li key={p.id} className="flex max-w-full items-center gap-1 rounded-xl bg-pine-50 py-1 pr-1 pl-3 text-xs font-medium text-pine-900">
                              <span className="min-w-0 break-words">{p.name}</span>
                              <button
                                type="button"
                                className="grid size-7 shrink-0 place-items-center rounded-lg hover:bg-pine-100"
                                aria-label={`Remove ${p.name} from ${stepName(s)}`}
                                onClick={() => change(s.key, { products: s.products.filter((x) => x.id !== p.id) })}
                              >
                                <X className="size-3.5" aria-hidden="true" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  )}
                  <textarea
                    className="field min-h-11"
                    rows={1}
                    maxLength={500}
                    aria-label={`Recommendation for ${stepName(s)}`}
                    placeholder="Recommendation"
                    value={s.note}
                    onChange={(e) => change(s.key, { note: e.target.value })}
                  />
                </div>
              ) : null}
            </li>
          ))}
        </ol>
        <div className="sticky -bottom-5 z-10 -mx-5 mt-2 -mb-5 border-t border-pine-950/10 bg-white px-5 py-4 sm:-bottom-7 sm:-mx-7 sm:-mb-7 sm:px-7">
          {error ? (
            <div className="mb-3">
              <Alert>{error}</Alert>
            </div>
          ) : null}
          <button type="submit" className="btn-primary w-full sm:ml-auto sm:flex sm:w-auto" disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
            {saving ? 'Saving…' : 'Save routine'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
