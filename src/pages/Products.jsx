import { useCallback, useEffect, useMemo, useState } from 'react'
import { LoaderCircle, Pencil, Plus, Search } from 'lucide-react'
import AppShell from '../components/AppShell'
import { Alert, Field } from '../components/FormControls'
import { FormDialog } from '../components/NewUserDialogs'
import { formatRupees, listProducts, PRICE_LEVELS, saveProduct } from '../lib/prescriptions'

/** The product master: Super Admins keep names, VP and prices up to date here. */
export default function Products() {
  const [products, setProducts] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [editing, setEditing] = useState(null)

  const load = useCallback(
    () =>
      listProducts()
        .then((rows) => {
          setProducts(rows)
          setError('')
        })
        .catch((err) => setError(err.message)),
    [],
  )
  useEffect(() => {
    document.title = 'Products · H&H NutriPulse'
    void load()
  }, [load])

  const categories = useMemo(() => [...new Set((products ?? []).map((p) => p.category))], [products])
  const q = query.trim().toLowerCase()
  const visible = (products ?? []).filter(
    (p) => (!category || p.category === category) && (!q || [p.name, p.code].some((v) => v?.toLowerCase().includes(q))),
  )

  return (
    <AppShell wide>
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl leading-tight font-medium text-pine-950">Products</h1>
          <p className="mt-1 text-sm text-muted">Changes apply to new wellness plans. Saved ones keep their old prices.</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => setEditing({})}>
          <Plus className="size-4" aria-hidden="true" /> Add product
        </button>
      </section>
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {error ? <Alert>{error}</Alert> : null}

      <section className="rounded-3xl bg-white shadow-sm ring-1 ring-pine-950/10">
        <div className="flex flex-col gap-3 border-b border-pine-950/10 p-4 sm:flex-row sm:p-5">
          <label className="relative flex-1">
            <span className="sr-only">Search products</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" className="field pl-9" placeholder="Search name or code" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <select className="field sm:w-56" aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        {!products && !error ? (
          <p className="flex items-center justify-center gap-2 p-10 text-sm text-muted">
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Loading…
          </p>
        ) : null}
        {products && visible.length === 0 ? <p className="p-10 text-center text-sm text-muted">No products found.</p> : null}
        <ul className="divide-y divide-pine-950/5">
          {visible.map((p) => (
            <li key={p.id} className="flex items-start gap-3 p-4 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className={`font-medium break-words ${p.active ? 'text-pine-950' : 'text-muted'}`}>
                  {p.name}
                  {p.active ? null : <span className="ml-2 rounded-full bg-sand-100 px-2 py-0.5 text-xs font-semibold">Hidden</span>}
                </p>
                <p className="mt-0.5 text-xs text-muted">{[p.category, p.code, `${p.vp} VP`].filter(Boolean).join(' · ')}</p>
                <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm tabular-nums">
                  {PRICE_LEVELS.map((l) => (
                    <div key={l.value} className="flex gap-1.5">
                      <dt className="text-muted">{l.label}</dt>
                      <dd className="font-medium text-pine-950">{formatRupees(p[l.field])}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <button type="button" className="btn-secondary" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>
                <Pencil className="size-4" aria-hidden="true" /> Edit
              </button>
            </li>
          ))}
        </ul>
      </section>

      {editing ? (
        <ProductDialog
          product={editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null)
            setNotice(message)
            void load()
          }}
        />
      ) : null}
    </AppShell>
  )
}

function ProductDialog({ product, categories, onClose, onSaved }) {
  const [values, setValues] = useState({
    code: product.code ?? '',
    category: product.category ?? '',
    name: product.name ?? '',
    vp: product.vp ?? '',
    active: product.active ?? true,
    ...Object.fromEntries(PRICE_LEVELS.map((l) => [l.field, product[l.field] ?? ''])),
  })
  const update = (field) => (e) => setValues((current) => ({ ...current, [field]: e.target.value }))
  const box = (field, label, props) => (
    <Field id={`product-${field}`} label={label}>
      <input id={`product-${field}`} className="field" value={values[field]} onChange={update(field)} {...props} />
    </Field>
  )
  return (
    <FormDialog
      title={product.id ? 'Edit product' : 'Add product'}
      label="Save"
      busyLabel="Saving…"
      onClose={onClose}
      onSaved={onSaved}
      action={async () => {
        await saveProduct(product.id, values)
        return `${values.name.trim()} saved.`
      }}
    >
      {box('name', 'Product name', { maxLength: 200 })}
      {box('category', 'Category', { maxLength: 80, list: 'product-categories' })}
      <datalist id="product-categories">
        {categories.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <div className="grid grid-cols-2 gap-4">
        {box('code', 'Product code', { maxLength: 40 })}
        {box('vp', 'VP', { inputMode: 'decimal' })}
        {PRICE_LEVELS.map((l) => (
          <div key={l.field}>{box(l.field, `${l.label} price`, { inputMode: 'decimal' })}</div>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm font-medium text-pine-900">
        <input
          type="checkbox"
          className="size-4 accent-pine-800"
          checked={values.active}
          onChange={(e) => setValues((current) => ({ ...current, active: e.target.checked }))}
        />
        Available for new wellness plans
      </label>
    </FormDialog>
  )
}
