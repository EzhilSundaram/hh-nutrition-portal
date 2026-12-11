import { Navigate, Route, Routes } from 'react-router-dom'
import FullScreenLoader from './components/FullScreenLoader'
import { useAuth } from './context/useAuth'
import Dashboard from './pages/Dashboard'
import ForgotPassword from './pages/ForgotPassword'
import Login from './pages/Login'
import SetPassword from './pages/SetPassword'

function HomeRedirect() {
  const { user, loading } = useAuth()
  if (loading) return <FullScreenLoader />
  return <Navigate to={user ? '/dashboard' : '/login'} replace />
}

function RequireAuth() {
  const { user, loading } = useAuth()
  if (loading) return <FullScreenLoader />
  if (!user) return <Navigate to="/login" replace />
  return <Dashboard />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/set-password" element={<SetPassword />} />
      <Route path="/dashboard" element={<RequireAuth />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
