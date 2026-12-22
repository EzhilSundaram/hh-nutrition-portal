import { ROLE_LABELS } from '../lib/roles'

const ROLE_STYLES = {
  super_admin: 'bg-gold-100 text-gold-700 ring-gold-700/15',
  coach: 'bg-pine-100 text-pine-800 ring-pine-800/10',
  associate: 'bg-sky-100 text-sky-900 ring-sky-900/10',
  pu: 'bg-amber-100 text-amber-900 ring-amber-900/10',
  nu: 'bg-violet-100 text-violet-900 ring-violet-900/10',
}

export default function RoleBadge({ role }) {
  const label = ROLE_LABELS[role] ?? 'Member'
  const style = ROLE_STYLES[role] ?? 'bg-sand-100 text-pine-900 ring-pine-950/10'

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 whitespace-nowrap text-[11px] font-semibold tracking-wide ring-1 ${style}`}
    >
      {label}
    </span>
  )
}
