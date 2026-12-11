import { Activity } from 'lucide-react'

export default function Brand({ light = false, compact = false }) {
  return (
    <div className={`flex items-center gap-3 ${light ? 'text-sand-50' : 'text-pine-950'}`}>
      <span
        className={`grid place-items-center rounded-2xl ${
          light ? 'bg-white/10 text-sand-50' : 'bg-pine-800 text-white'
        } ${compact ? 'size-10' : 'size-11'}`}
      >
        <Activity className={compact ? 'size-5' : 'size-[22px]'} aria-hidden="true" />
      </span>
      <span className="leading-none">
        <span
          className={`block text-[11px] font-semibold tracking-[0.22em] ${
            light ? 'text-sand-100' : 'text-pine-700'
          }`}
        >
          H&H
        </span>
        <span className={`mt-1 block font-display font-medium ${compact ? 'text-lg' : 'text-xl'}`}>
          NutriPulse
        </span>
      </span>
    </div>
  )
}
