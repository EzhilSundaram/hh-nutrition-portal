import { useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import Modal from './Modal'
import ProductPicker from './ProductPicker'
import { Alert } from './FormControls'
import { parseLitres, routineSteps, stepName, WATER } from '../lib/food-rules'
import { listProducts } from '../lib/prescriptions'

/** The food plan: products and a recommendation for each step of the day. onSubmit gets the finished plan. */
export default function RoutineEditor({ title, description, routine, startDirty = false, usedIds, submitLabel, onClose, onSubmit }) {
  const [steps, setSteps] = useState(() =>
    routineSteps(routine).map((s) => ({ ...s, litres: s.litres ?? '' })),
  )
  const [products, setProducts] = useState([])
  const [dirty, setDirty] = useState(startDirty)
  const [openStep, setOpenStep] = useState(null)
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

  function change(key, values) {
    setSteps((current) => current.map((s) => (s.key === key ? { ...s, ...values } : s)))
    setDirty(true)
  }
  function close() {
    if (dirty && !window.confirm('Close without saving this food plan?')) return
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
      await onSubmit(Object.fromEntries(steps.map((s) => [s.key, { ...s, litres: s.key === WATER ? litres : null }])))
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
    return undefined
  }

  return (
    <Modal
      title={title}
      description={description}
      onClose={close}
      busy={saving}
      size="lg"
    >
      <form onSubmit={handleSubmit} noValidate>
        <p className="mb-4 text-sm text-muted">Choose products and write a recommendation where needed. Untick a step to leave it out.</p>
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
                    <ProductPicker
                      label={stepName(s)}
                      products={products}
                      value={s.products}
                      usedIds={[...(usedIds ?? []), ...steps.flatMap((x) => (x.on ? x.products.map((y) => y.id) : []))]}
                      open={openStep === s.key}
                      onToggle={() => setOpenStep(openStep === s.key ? null : s.key)}
                      onChange={(list) => change(s.key, { products: list })}
                    />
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
            {saving ? 'Saving…' : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}
