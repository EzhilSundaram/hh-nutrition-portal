import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, LoaderCircle, Minus, Plus, Search } from 'lucide-react'
import Modal from './Modal'
import { Alert, Field } from './FormControls'
import { saveRoutine } from '../lib/food'
import { routineProducts } from '../lib/food-rules'
import { formatDay, today } from '../lib/new-users'
import { chosenFrom, formatRupees, levelLabel, levelTotals, listProducts, PRICE_LEVELS, savePrescription } from '../lib/prescriptions'

/**
 * Quantities and totals for a plan, starting with the products its food plan uses.
 * For a new plan, `routine` is its unsaved food plan and is saved along with it.
 */
export default function PrescriptionEditor({ person, prescription, copyOf, draft, routine, intro, lastLevel, onBack, onClose, onSaved }) {
  const from = prescription ?? copyOf
  const [values, setValues] = useState(draft?.values ?? {
    name: prescription?.name ?? `Wellness plan ${formatDay(today())}`,
    prescribed_on: prescription?.prescribed_on ?? today(),
    price_level: from?.price_level ?? lastLevel ?? 'mrp',
    notes: from?.notes ?? '',
  })
  // product id → { qty, directions }
  const [chosen, setChosen] = useState(() => draft?.chosen ?? chosenFrom(from?.items))
  // Products in the food plan → the steps that use them.
  const [needed] = useState(() => routineProducts(routine ?? prescription?.routine))
  const [products, setProducts] = useState(null)
  const [query, setQuery] = useState('')
  const [chosenOnly, setChosenOnly] = useState(Boolean(prescription) || needed.size > 0)
  const [dirty, setDirty] = useState(Boolean(draft))
  // Set once the plan itself is saved, so a retry can't create it twice.
  const savedId = useRef(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    listProducts()
      .then((rows) => {
        if (!active) return
        // Hidden products stay only where this same prescription already has them.
        const kept = new Set((prescription?.items ?? []).map((i) => i.product_id))
        const usable = rows.filter((p) => p.active || kept.has(p.id))
        const ids = new Set(usable.map((p) => p.id))
        setProducts(usable)
        setChosen((current) => Object.fromEntries(Object.entries(current).filter(([id]) => ids.has(id))))
      })
      .catch((err) => {
        if (!active) return
        setProducts([])
        setError(err.message)
      })
    return () => {
      active = false
    }
  }, [prescription])

  const update = (field) => (e) => {
    setValues((current) => ({ ...current, [field]: e.target.value }))
    setDirty(true)
  }
  function setQty(id, value) {
    const qty = Math.min(999, Math.max(0, Math.floor(Number(value)) || 0))
    setChosen((current) => {
      const next = { ...current }
      if (qty === 0) delete next[id]
      else next[id] = { directions: '', ...current[id], qty }
      return next
    })
    setDirty(true)
  }
  function setDirections(id, directions) {
    setChosen((current) => ({ ...current, [id]: { ...current[id], directions } }))
    setDirty(true)
  }

  const lines = useMemo(
    () => (products ?? []).filter((p) => chosen[p.id]).map((p) => ({ ...p, qty: chosen[p.id].qty })),
    [products, chosen],
  )
  const totals = levelTotals(lines)
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const byCategory = new Map()
    for (const p of products ?? []) {
      if (q && ![p.name, p.category, p.code].some((v) => v?.toLowerCase().includes(q))) continue
      if (!q && chosenOnly && !chosen[p.id] && !needed.has(p.id)) continue
      byCategory.set(p.category, [...(byCategory.get(p.category) ?? []), p])
    }
    return [...byCategory]
  }, [products, query, chosenOnly, chosen, needed])
  const missing = (products ?? []).filter((p) => needed.has(p.id) && !chosen[p.id])
  const field = PRICE_LEVELS.find((l) => l.value === values.price_level).field

  function close() {
    if (savedId.current) return onSaved('The plan is saved, but without its food plan. Click “Edit food plan” to add it.')
    if (dirty && !window.confirm('Close without saving this wellness plan?')) return undefined
    return onClose()
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!values.name.trim()) return setError('Give the wellness plan a name.')
    if (!values.prescribed_on) return setError('Choose a date.')
    if (lines.length === 0) return setError('Enter a quantity for at least one product.')
    if (missing.length && !window.confirm(`No quantity for:\n${missing.map((p) => `• ${p.name}`).join('\n')}\n\nSave without them?`)) return undefined
    setSaving(true)
    setError('')
    try {
      const items = lines.map((l) => ({ product_id: l.id, ...chosen[l.id] }))
      const id = await savePrescription(person.id, prescription?.id ?? savedId.current, values, items)
      if (routine) {
        savedId.current = id
        await saveRoutine(id, routine)
      }
      onSaved(`“${values.name.trim()}” saved.`)
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
    return undefined
  }

  const noEnter = (e) => {
    if (e.key === 'Enter') e.preventDefault()
  }

  return (
    <Modal
      title={prescription ? 'Edit quantities' : 'New Wellness/Food plan'}
      description={onBack ? `${person.full_name} · Step 2 of 2: Quantities` : person.full_name}
      onClose={close}
      busy={saving}
      size="lg"
    >
      <form onSubmit={handleSubmit} noValidate>
        {intro ? <p className="mb-4 rounded-2xl bg-gold-100 px-4 py-3 text-sm font-medium text-gold-700">{intro}</p> : null}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="rx-name" label="Name">
            <input id="rx-name" className="field" maxLength={120} value={values.name} onChange={update('name')} onKeyDown={noEnter} />
          </Field>
          <Field id="rx-date" label="Date">
            <input id="rx-date" type="date" className="field" value={values.prescribed_on} onChange={update('prescribed_on')} />
          </Field>
          <Field id="rx-level" label="Price for this person">
            <select id="rx-level" className="field" value={values.price_level} onChange={update('price_level')}>
              {PRICE_LEVELS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Search products</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              className="field pl-9"
              placeholder="Search product, category or code"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={noEnter}
            />
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-pine-900">
            <input type="checkbox" className="size-4 accent-pine-800" checked={chosenOnly} onChange={(e) => setChosenOnly(e.target.checked)} />
            Only this plan's products ({lines.length + missing.length})
          </label>
        </div>

        {products === null ? (
          <p className="flex items-center justify-center gap-2 p-10 text-sm text-muted">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading products…
          </p>
        ) : groups.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted">
            {products.length === 0 ? 'No products yet.' : query ? 'No product matches.' : 'Nothing chosen yet. Untick “Only this plan\'s products” to see all products.'}
          </p>
        ) : (
          groups.map(([category, rows]) => (
            <section key={category} className="mt-5">
              <h3 className="text-xs font-semibold tracking-wide text-pine-700 uppercase">{category}</h3>
              <ul className="mt-1 divide-y divide-pine-950/5">
                {rows.map((p) => {
                  const qty = chosen[p.id]?.qty ?? 0
                  return (
                    <li key={p.id} className={`py-2.5 ${qty ? '-mx-2 rounded-xl bg-pine-50 px-2' : ''}`}>
                      <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium break-words text-pine-950">{p.name}</p>
                          <p className="text-xs text-muted tabular-nums">
                            {formatRupees(p[field])} · {p.vp} VP{p.code ? ` · ${p.code}` : ''}
                          </p>
                          {needed.has(p.id) ? <p className="text-xs break-words text-pine-700">{needed.get(p.id).join(', ')}</p> : null}
                          {needed.has(p.id) && !qty ? <p className="text-xs font-semibold text-gold-700">Fill in the quantity</p> : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            className="grid size-9 place-items-center rounded-lg text-pine-900 ring-1 ring-pine-950/15 hover:bg-white disabled:opacity-30"
                            onClick={() => setQty(p.id, qty - 1)}
                            disabled={qty === 0}
                            aria-label={`One less ${p.name}`}
                          >
                            <Minus className="size-4" aria-hidden="true" />
                          </button>
                          <input
                            inputMode="numeric"
                            className="w-11 rounded-lg border border-pine-950/15 bg-white py-1.5 text-center text-sm tabular-nums"
                            aria-label={`Quantity of ${p.name}`}
                            value={qty || ''}
                            placeholder="0"
                            onChange={(e) => setQty(p.id, e.target.value)}
                            onKeyDown={noEnter}
                          />
                          <button
                            type="button"
                            className="grid size-9 place-items-center rounded-lg text-pine-900 ring-1 ring-pine-950/15 hover:bg-white"
                            onClick={() => setQty(p.id, qty + 1)}
                            aria-label={`One more ${p.name}`}
                          >
                            <Plus className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      {qty ? (
                        <input
                          className="field mt-2"
                          maxLength={300}
                          placeholder="How to use, e.g. 2 scoops in the morning (optional)"
                          aria-label={`How to use ${p.name}`}
                          value={chosen[p.id].directions}
                          onChange={(e) => setDirections(p.id, e.target.value)}
                          onKeyDown={noEnter}
                        />
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))
        )}

        <div className="mt-6">
          <Field id="rx-notes" label="Notes" hint="Ask about medical conditions, pregnancy and regular medicines first. If any, they should check with their doctor.">
            <textarea id="rx-notes" className="field min-h-16 resize-y" maxLength={2000} value={values.notes} onChange={update('notes')} />
          </Field>
        </div>

        <div className="sticky -bottom-5 z-10 -mx-5 mt-6 -mb-5 border-t border-pine-950/10 bg-white px-5 py-4 sm:-bottom-7 sm:-mx-7 sm:-mb-7 sm:px-7">
          {error ? (
            <div className="mb-3">
              <Alert>{error}</Alert>
            </div>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="status">
              <p className="text-lg font-semibold text-pine-950 tabular-nums">
                {formatRupees(totals[values.price_level])} <span className="text-sm font-medium text-muted">{levelLabel(values.price_level)}</span>
              </p>
              <p className="text-sm text-muted tabular-nums">
                {totals.vp} VP · {lines.length} {lines.length === 1 ? 'product' : 'products'}
              </p>
            </div>
            <div className="flex gap-2">
              {onBack ? (
                <button type="button" className="btn-secondary" disabled={saving || products === null} onClick={() => onBack({ values, chosen })}>
                  <ArrowLeft className="size-4" aria-hidden="true" /> Back
                </button>
              ) : null}
              <button type="submit" className="btn-primary sm:min-w-32" disabled={saving || products === null}>
                {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : null}
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
          {lines.length ? (
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer font-medium text-pine-700">Total at every price</summary>
              <dl className="mt-2 grid grid-cols-3 gap-x-4 gap-y-2 sm:grid-cols-7">
                {PRICE_LEVELS.map((l) => (
                  <div key={l.value}>
                    <dt className="text-xs text-muted">{l.label}</dt>
                    <dd className="font-medium text-pine-950 tabular-nums">{formatRupees(totals[l.value])}</dd>
                  </div>
                ))}
              </dl>
            </details>
          ) : null}
        </div>
      </form>
    </Modal>
  )
}
