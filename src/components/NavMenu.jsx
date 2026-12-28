import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'

const itemClass = (active) =>
  `rounded-xl px-2.5 py-2 text-sm font-semibold sm:px-3 whitespace-nowrap transition ${
    active ? 'bg-pine-100 text-pine-900' : 'text-muted hover:bg-white hover:text-pine-900'
  }`

/** The main menu. An item with `items` opens a small list of pages. */
export default function NavMenu({ links, className }) {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(null)
  const nav = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onPointer = (e) => {
      if (!nav.current?.contains(e.target)) setOpen(null)
    }
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      setOpen(null)
      nav.current?.querySelector('[aria-expanded=true]')?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    // On phones the list opens under the whole menu, so it never runs off the screen.
    <nav ref={nav} aria-label="Main" className={`relative ${className}`}>
      {links.map((item) =>
        item.items ? (
          <div key={item.label} className="sm:relative">
            <button
              type="button"
              className={`inline-flex items-center gap-1 ${itemClass(item.items.some((x) => pathname.startsWith(x.to)))}`}
              aria-expanded={open === item.label}
              onClick={() => setOpen(open === item.label ? null : item.label)}
            >
              {item.label}
              <ChevronDown className={`size-4 transition ${open === item.label ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {open === item.label ? (
              <ul className="absolute inset-x-0 top-full z-30 mt-1 rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-pine-950/10 sm:right-auto sm:min-w-44">
                {item.items.map((x) => (
                  <li key={x.to}>
                    <NavLink
                      to={x.to}
                      onClick={() => setOpen(null)}
                      className={({ isActive }) =>
                        `block rounded-xl px-3 py-2.5 text-sm font-semibold ${isActive ? 'bg-pine-100 text-pine-900' : 'text-ink hover:bg-pine-50'}`
                      }
                    >
                      {x.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : (
          <NavLink key={item.to} to={item.to} onClick={() => setOpen(null)} className={({ isActive }) => itemClass(isActive)}>
            {item.label}
          </NavLink>
        ),
      )}
    </nav>
  )
}
