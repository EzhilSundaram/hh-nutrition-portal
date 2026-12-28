import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import Brand from './Brand'
import RoleBadge from './RoleBadge'
import { Alert } from './FormControls'
import { useAuth } from '../context/useAuth'
import { displayName } from '../lib/roles'

const NAV = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/attendance', label: 'Attendance', roles: ['coach', 'super_admin'] },
  { to: '/food', label: 'Food', roles: ['coach', 'super_admin'] },
  { to: '/new-users', label: 'New Users', roles: ['coach', 'super_admin'] },
  { to: '/readings', label: 'Readings', roles: ['associate', 'coach', 'super_admin'] },
  { to: '/my-progress', label: 'My progress' },
  { to: '/members', label: 'Members', roles: ['super_admin'] },
  { to: '/products', label: 'Products', roles: ['super_admin'] },
]

/** Page frame for signed-in screens: header with brand, navigation, user and sign-out. */
export default function AppShell({ children, wide = false }) {
  const { user, profile, signOut } = useAuth()
  const [signOutError, setSignOutError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const name = displayName(profile, user)
  const links = NAV.filter((item) => !item.roles || item.roles.includes(profile?.role))
  // A long menu gets its own line on every screen, so the name and Sign out stay at the top right.
  const longMenu = links.length > 5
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
        <div className={`mx-auto flex ${width} flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6`}>
          <div className={longMenu ? 'contents' : 'contents sm:flex sm:items-center sm:gap-6'}>
            <Brand compact />
            {links.length > 1 ? (
              <nav aria-label="Main" className={`order-last flex w-full flex-wrap gap-1 ${longMenu ? '' : 'sm:order-none sm:w-auto'}`}>
                {links.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `rounded-xl px-2.5 py-2 text-sm font-semibold sm:px-3 whitespace-nowrap transition ${
                        isActive ? 'bg-pine-100 text-pine-900' : 'text-muted hover:bg-white hover:text-pine-900'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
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
