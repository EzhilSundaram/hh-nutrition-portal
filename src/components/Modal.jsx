import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

/** A dialog over the page. Closes with Escape, the X button, or a click outside. */
export default function Modal({ title, description, onClose, children, size = 'md', busy = false }) {
  const panel = useRef(null)
  const latest = useRef({ onClose, busy })
  const widths = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl' }

  useEffect(() => {
    latest.current = { onClose, busy }
  })

  // Runs once when the dialog opens: focus the first field, lock page scroll,
  // listen for Escape. Restores focus and scrolling when it closes.
  useEffect(() => {
    const previous = document.activeElement
    const first = panel.current?.querySelector('input:not([readonly]), select, textarea, button:not([data-close])')
    first?.focus()
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'

    function onKey(event) {
      if (event.key === 'Escape' && !latest.current.busy) latest.current.onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      previous?.focus?.()
    }
  }, [])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-pine-950/40 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose()
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`max-h-[92svh] w-full ${widths[size]} overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl ring-1 ring-pine-950/10 sm:rounded-3xl sm:p-7`}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="modal-title" className="font-display text-2xl font-medium text-pine-950">
              {title}
            </h2>
            {description ? <p className="mt-1 text-sm leading-6 text-muted">{description}</p> : null}
          </div>
          <button
            type="button"
            data-close
            className="grid size-9 shrink-0 place-items-center rounded-xl text-muted hover:bg-sand-50 hover:text-pine-900 disabled:opacity-50"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  )
}
