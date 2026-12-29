import { Navigate, Route, Routes } from 'react-router-dom'
import FullScreenLoader from './components/FullScreenLoader'
import { useAuth } from './context/useAuth'
import Activities from './pages/Activities'
import ActivityDetail from './pages/ActivityDetail'
import Attendance from './pages/Attendance'
import Dashboard from './pages/Dashboard'
import FoodTracking from './pages/FoodTracking'
import FollowUps from './pages/FollowUps'
import ForgotPassword from './pages/ForgotPassword'
import Login from './pages/Login'
import Members from './pages/Members'
import NewUsers from './pages/NewUsers'
import PersonProgress from './pages/PersonProgress'
import Products from './pages/Products'
import Readings from './pages/Readings'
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
        path="/attendance"
        element={
          <RequireAuth roles={['coach', 'super_admin']}>
            <Attendance />
          </RequireAuth>
        }
      />
      <Route
        path="/food"
        element={
          <RequireAuth roles={['coach', 'super_admin']}>
            <FoodTracking />
          </RequireAuth>
        }
      />
      <Route
        path="/activities"
        element={
          <RequireAuth roles={['coach', 'super_admin']}>
            <Activities />
          </RequireAuth>
        }
      />
      <Route
        path="/activities/:id"
        element={
          <RequireAuth roles={['coach', 'super_admin']}>
            <ActivityDetail />
          </RequireAuth>
        }
      />
      <Route
        path="/follow-ups"
        element={
          <RequireAuth roles={['coach', 'super_admin']}>
            <FollowUps />
          </RequireAuth>
        }
      />
      <Route
        path="/products"
        element={
          <RequireAuth roles={['super_admin']}>
            <Products />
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
            <PersonProgress backTo="/new-users" backLabel="New Users" />
          </RequireAuth>
        }
      />
      <Route
        path="/readings"
        element={
          <RequireAuth roles={['associate', 'coach', 'super_admin']}>
            <Readings />
          </RequireAuth>
        }
      />
      <Route
        path="/readings/:id"
        element={
          <RequireAuth roles={['associate', 'coach', 'super_admin']}>
            <PersonProgress backTo="/readings" backLabel="Weekly readings" />
          </RequireAuth>
        }
      />
      <Route
        path="/my-progress"
        element={
          <RequireAuth>
            <PersonProgress />
          </RequireAuth>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
