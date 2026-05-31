import { BrowserRouter, Routes, Route, Link, Navigate, useNavigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import Hero from './components/Hero'
import RepoMap from './components/RepoMap'
import LabStatus from './components/LabStatus'
import Philosophy from './components/Philosophy'
import Footer from './components/Footer'
import LoginPage from './pages/LoginPage'
import SignupPage from './pages/SignupPage'

function Navbar() {
  const { user, logout } = useAuth()

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 px-4 py-4">
      <div className="max-w-6xl mx-auto flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 group">
          <div className="w-7 h-7 bg-gradient-to-br from-tech-blue to-tech-cyan rounded-md flex items-center justify-center">
            <span className="text-white font-bold text-xs">TS</span>
          </div>
          <span className="text-sm font-semibold text-gray-400 group-hover:text-white transition-colors">
            tsworks.in
          </span>
        </Link>

        <div className="flex items-center gap-3">
          {user ? (
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-400 font-mono hidden sm:inline">
                <span className="text-tech-cyan">@</span>{user.username}
              </span>
              <button
                onClick={logout}
                className="text-sm text-gray-500 hover:text-white transition-colors command-badge px-4 py-2 rounded-lg"
              >
                logout
              </button>
            </div>
          ) : (
            <>
              <Link
                to="/login"
                className="text-sm text-gray-400 hover:text-white transition-colors px-3 py-2"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                className="text-sm command-badge px-4 py-2 rounded-lg text-gray-300 hover:text-white transition-colors"
              >
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  )
}

function HomePage() {
  return (
    <>
      <Hero />
      <RepoMap />
      <LabStatus />
      <Philosophy />
      <Footer />
    </>
  )
}

function LoginRoute() {
  const { user } = useAuth()
  const navigate = useNavigate()
  if (user) return <Navigate to="/" replace />
  return (
    <LoginPage
      onSwitchToSignup={() => navigate('/signup')}
      onClose={() => navigate('/')}
    />
  )
}

function SignupRoute() {
  const { user } = useAuth()
  const navigate = useNavigate()
  if (user) return <Navigate to="/" replace />
  return (
    <SignupPage
      onSwitchToLogin={() => navigate('/login')}
      onClose={() => navigate('/')}
    />
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="gradient-bg min-h-screen">
          <Navbar />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginRoute />} />
            <Route path="/signup" element={<SignupRoute />} />
          </Routes>
        </div>
      </AuthProvider>
    </BrowserRouter>
  )
}
