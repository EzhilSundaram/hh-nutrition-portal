import { useState } from 'react'
import { ChevronDown, Search, X } from 'lucide-react'

/** Tick several products from the product list. Products used elsewhere in the plan come first. */
export default function ProductPicker({ label, products, value, onChange, usedIds, open, onToggle }) {
  const remove = (id) => onChange(value.filter((p) => p.id !== id))
  return (
    <div className="min-w-0">
      <button
        type="button"
        className="field flex items-center justify-between gap-2 text-left"
        aria-expanded={open}
        aria-label={`Choose products for ${label}`}
        onClick={onToggle}
      >
        <span className={value.length ? 'text-ink' : 'text-muted'}>
          {value.length ? `${value.length} ${value.length === 1 ? 'product' : 'products'} chosen` : 'Choose products…'}
        </span>
        <ChevronDown className={`size-4 shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open ? <Options label={label} products={products} value={value} onChange={onChange} remove={remove} usedIds={usedIds} onClose={onToggle} /> : null}
      {value.length ? (
        <ul className="mt-2 flex flex-col items-start gap-1.5">
          {value.map((p) => (
            <li key={p.id} className="flex max-w-full items-center gap-1 rounded-xl bg-pine-50 py-1 pr-1 pl-3 text-xs font-medium text-pine-900">
              <span className="min-w-0 break-words">{p.name}</span>
              <button
                type="button"
                className="grid size-7 shrink-0 place-items-center rounded-lg hover:bg-pine-100"
                aria-label={`Remove ${p.name} from ${label}`}
                onClick={() => remove(p.id)}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

function Options({ label, products, value, onChange, remove, usedIds, onClose }) {
  const [query, setQuery] = useState('')
  // Decided when the list opens, so rows don't jump while ticking.
  const [first] = useState(() => new Set(usedIds))
  const q = query.trim().toLowerCase()
  const groups = new Map([['Already in this plan', []]])
  for (const p of products) {
    if (q && ![p.name, p.category, p.code].some((v) => v?.toLowerCase().includes(q))) continue
    const group = first.has(p.id) ? 'Already in this plan' : p.category
    groups.set(group, [...(groups.get(group) ?? []), p])
  }
  const shown = [...groups].filter(([, list]) => list.length)

  return (
    <div
      className="mt-2 rounded-2xl bg-white p-2 shadow-md ring-1 ring-pine-950/15"
      onKeyDown={(e) => {
        // Escape closes only this list, and Enter must not submit the whole plan.
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault()
      }}
    >
      <label className="relative block">
        <span className="sr-only">Search products</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input type="search" className="field pl-9" placeholder="Search products" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="mt-2 max-h-64 overflow-y-auto overscroll-contain" role="group" aria-label={`Products for ${label}`}>
        {shown.length === 0 ? <p className="p-4 text-center text-sm text-muted">No product matches.</p> : null}
        {shown.map(([group, list]) => (
          <div key={group}>
            <p className="px-2 pt-2 text-xs font-semibold tracking-wide text-pine-700 uppercase">{group}</p>
            {list.map((p) => (
              <label key={p.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm text-ink hover:bg-pine-50">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-pine-800"
                  checked={value.some((x) => x.id === p.id)}
                  onChange={(e) => (e.target.checked ? onChange([...value, { id: p.id, name: p.name }]) : remove(p.id))}
                />
                <span className="min-w-0 break-words">{p.name}</span>
              </label>
            ))}
          </div>
        ))}
      </div>
      <button type="button" className="btn-secondary mt-2 w-full" onClick={onClose}>
        Close list
      </button>
    </div>
  )
}
