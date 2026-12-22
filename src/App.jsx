import { Navigate, Route, Routes } from 'react-router-dom'
import FullScreenLoader from './components/FullScreenLoader'
import { useAuth } from './context/useAuth'
import Dashboard from './pages/Dashboard'
import ForgotPassword from './pages/ForgotPassword'
import Login from './pages/Login'
import Members from './pages/Members'
import NewUserHistory from './pages/NewUserHistory'
import NewUsers from './pages/NewUsers'
import SetPassword from './pages/SetPassword'

function HomeRedirect() {
  const { user, loading } = useAuth()
  if (loading) return <FullScreenLoader />
  return <Navigate to={user ? '/dashboard' : '/login'} replace />
}

/** Shows the page only to signed-in users, and only to the given roles if any are listed. */
function RequireAuth({ children, roles }) {
  const { user, profile, loading } = useAuth()
  if (loading) return <FullScreenLoader />
  if (!user) return <Navigate to="/login" replace />
  if (roles && !roles.includes(profile?.role)) return <Navigate to="/dashboard" replace />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/set-password" element={<SetPassword />} />
      <Route
        path="/dashboard"
        element={
          <RequireAuth>
            <Dashboard />
          </RequireAuth>
        }
      />
      <Route
        path="/members"
        element={
          <RequireAuth roles={['super_admin']}>
            <Members />
          </RequireAuth>
        }
      />
      <Route
        path="/new-users"
        element={
          <RequireAuth roles={['coach', 'super_admin']}>
            <NewUsers />
          </RequireAuth>
        }
      />
      <Route
        path="/new-users/:id"
        element={
          <RequireAuth roles={['coach', 'super_admin']}>
            <NewUserHistory />
          </RequireAuth>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
