import Brand from './Brand'
import TestBanner from './TestBanner'

const POINTS = [
  'Invitation-only access',
  'Roles for every seat in the center',
  'Every member keeps their referrer',
]

export default function AuthShell({ eyebrow, title, subtitle, children }) {
  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(24rem,0.95fr)]">
      <aside className="relative hidden overflow-hidden bg-pine-950 text-sand-50 lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute -top-24 -right-24 size-[28rem] rounded-full border border-white/10"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -top-8 -right-8 size-[20rem] rounded-full border border-white/10"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute right-16 bottom-24 h-24 w-64 opacity-80"
          aria-hidden="true"
        >
          <svg viewBox="0 0 280 80" fill="none" className="h-full w-full">
            <path
              d="M0 48 H70 L92 48 L112 18 L132 66 L150 40 H280"
              stroke="#d7b56a"
              strokeWidth="3"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <div className="relative px-12 pt-12">
          <Brand light />
        </div>

        <div className="relative px-12 pb-14">
          <p className="text-xs font-semibold tracking-[0.22em] text-gold-100/80 uppercase">
            H&H Nutrition Center
          </p>
          <h2 className="mt-4 max-w-md font-display text-5xl leading-[1.05] font-medium text-white">
            Care, coached with a pulse.
          </h2>
          <p className="mt-5 max-w-sm text-sm leading-6 text-sand-100/80">
            The private portal for coaches, associates, and members of H&H Nutrition Center.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-sand-50">
            {POINTS.map((point) => (
              <li key={point} className="flex items-center gap-3">
                <span className="size-1.5 rounded-full bg-gold-100" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
          <p className="mt-10 text-xs tracking-wide text-sand-100/60">{window.location.host}</p>
        </div>
      </aside>

      <main className="relative flex min-h-svh flex-col justify-center bg-sand-50 px-5 py-10 sm:px-10">
        <div className="absolute inset-x-0 top-0 z-10">
          <TestBanner />
        </div>
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(31,107,69,0.09),transparent_42%),radial-gradient(circle_at_bottom_right,rgba(124,84,20,0.08),transparent_36%)]"
          aria-hidden="true"
        />
        <div className="relative mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Brand />
            <p className="mt-3 text-xs tracking-wide text-muted">{window.location.host}</p>
          </div>
          <p className="text-xs font-semibold tracking-[0.18em] text-pine-700 uppercase">{eyebrow}</p>
          <h1 className="mt-2 font-display text-4xl leading-tight font-medium text-pine-950">{title}</h1>
          <p className="mt-3 text-sm leading-6 text-muted">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </main>
    </div>
  )
}
