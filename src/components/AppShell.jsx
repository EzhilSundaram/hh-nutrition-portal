import { useState } from 'react'
import { LogOut } from 'lucide-react'
import Brand from './Brand'
import NavMenu from './NavMenu'
import RoleBadge from './RoleBadge'
import TestBanner from './TestBanner'
import { Alert } from './FormControls'
import { useAuth } from '../context/useAuth'
import { displayName } from '../lib/roles'

const NAV = [
  { to: '/dashboard', label: 'Dashboard' },
  {
    label: 'Daily Tracking',
    items: [
      { to: '/attendance', label: 'Attendance', roles: ['coach', 'super_admin'] },
      { to: '/food', label: 'Food', roles: ['coach', 'super_admin'] },
      { to: '/activities', label: 'Activities', roles: ['coach', 'super_admin'] },
      { to: '/follow-ups', label: 'Follow-ups', roles: ['coach', 'super_admin'] },
    ],
  },
  { label: 'Weekly Tracking', items: [{ to: '/readings', label: 'Readings', roles: ['associate', 'coach', 'super_admin'] }] },
  {
    label: 'User Management',
    items: [
      { to: '/new-users', label: 'New Users', roles: ['coach', 'super_admin'] },
      { to: '/members', label: 'Members', roles: ['super_admin'] },
    ],
  },
  { to: '/my-progress', label: 'My progress' },
  { label: 'Settings', items: [{ to: '/products', label: 'Products', roles: ['super_admin'] }] },
]

/** The menu for one role. A group with nothing in it for them is left out. */
function linksFor(role) {
  const allowed = (item) => !item.roles || item.roles.includes(role)
  return NAV.map((item) => (item.items ? { ...item, items: item.items.filter(allowed) } : item)).filter(
    (item) => !item.items || item.items.length > 0,
  )
}

/** Page frame for signed-in screens: header with brand, navigation, user and sign-out. */
export default function AppShell({ children, wide = false }) {
  const { user, profile, signOut } = useAuth()
  const [signOutError, setSignOutError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const name = displayName(profile, user)
  const links = linksFor(profile?.role)
  // A long menu gets its own line on every screen, so the name and Sign out stay at the top right.
  const longMenu = links.length > 4
  const width = wide ? 'max-w-6xl' : 'max-w-5xl'

  async function handleSignOut() {
    setSigningOut(true)
    setSignOutError('')
    try {
      await signOut()
    } catch (error) {
      setSignOutError(error.message || 'Unable to sign out.')
      setSigningOut(false)
    }
  }

  return (
    <div className="min-h-svh bg-sand-50">
      <header className="sticky top-0 z-20 border-b border-pine-950/10 bg-sand-50/90 backdrop-blur">
        <TestBanner />
        <div className={`mx-auto flex ${width} flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6`}>
          <div className={longMenu ? 'contents' : 'contents sm:flex sm:items-center sm:gap-6'}>
            <Brand compact />
            {links.length > 1 ? (
              <NavMenu links={links} className={`order-last flex w-full flex-wrap gap-1 ${longMenu ? '' : 'sm:order-none sm:w-auto'}`} />
            ) : null}
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="min-w-0 text-right">
              <p className="max-w-[42vw] truncate text-sm font-semibold text-pine-950 sm:max-w-64">{name}</p>
              <div className="mt-1 flex justify-end">
                <RoleBadge role={profile?.role} />
              </div>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleSignOut}
              disabled={signingOut}
              aria-label={signingOut ? 'Signing out' : 'Sign out'}
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className={`mx-auto flex ${width} flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8`}>
        {signOutError ? <Alert>{signOutError}</Alert> : null}
        {children}
      </main>
    </div>
  )
}
