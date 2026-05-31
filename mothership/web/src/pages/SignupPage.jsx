import { useState } from 'react'
import { useAuth } from '../hooks/useAuth'

export default function SignupPage({ onSwitchToLogin, onClose }) {
  const { signup } = useAuth()
  const [email, setEmail] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(username)) {
      setError('Username may only contain letters, numbers, underscores, and hyphens')
      return
    }

    setLoading(true)

    try {
      await signup(email, username, password)
      onClose?.()
    } catch (err) {
      setError(err.message || 'Signup failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 gradient-bg">
      <div className="w-full max-w-md">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 mb-6">
            <div className="w-8 h-8 bg-gradient-to-br from-tech-blue to-tech-cyan rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-sm">TS</span>
            </div>
            <span className="text-xl font-bold text-white">TS Works</span>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">Join the lab</h1>
          <p className="text-gray-500 text-sm font-mono">
            {'// '}create your account — it's free, like all good side projects
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="command-badge rounded-2xl p-8 space-y-5">
          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 text-red-400 text-sm">
              <span className="font-mono text-red-500">error:</span> {error}
            </div>
          )}

          <div>
            <label htmlFor="signup-email" className="block text-sm text-gray-400 mb-2 font-mono">
              email
            </label>
            <input
              id="signup-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              placeholder="you@example.com"
              className="w-full bg-white/[0.03] border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-tech-cyan/50 focus:ring-1 focus:ring-tech-cyan/30 transition-colors"
            />
          </div>

          <div>
            <label htmlFor="signup-username" className="block text-sm text-gray-400 mb-2 font-mono">
              username
            </label>
            <input
              id="signup-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoComplete="username"
              placeholder="cool_dev_42"
              minLength={3}
              maxLength={64}
              className="w-full bg-white/[0.03] border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-tech-cyan/50 focus:ring-1 focus:ring-tech-cyan/30 transition-colors"
            />
            <p className="text-xs text-gray-600 mt-1 font-mono">
              letters, numbers, underscores, hyphens • 3-64 chars
            </p>
          </div>

          <div>
            <label htmlFor="signup-password" className="block text-sm text-gray-400 mb-2 font-mono">
              password
            </label>
            <input
              id="signup-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="new-password"
              placeholder="••••••••"
              minLength={8}
              maxLength={128}
              className="w-full bg-white/[0.03] border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:outline-none focus:border-tech-cyan/50 focus:ring-1 focus:ring-tech-cyan/30 transition-colors"
            />
            <p className="text-xs text-gray-600 mt-1 font-mono">
              minimum 8 characters • hashed with argon2id on our end
            </p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-tech-purple to-tech-blue text-white font-semibold py-3 rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Creating account...
              </span>
            ) : (
              'Create account'
            )}
          </button>

          <div className="text-center pt-2">
            <p className="text-gray-500 text-sm">
              Already have an account?{' '}
              <button
                type="button"
                onClick={onSwitchToLogin}
                className="text-tech-cyan hover:text-tech-blue transition-colors font-medium"
              >
                Log in
              </button>
            </p>
          </div>
        </form>

        {/* Fun footer */}
        <p className="text-center text-gray-700 text-xs mt-6 font-mono">
          {'/* '}no email verification required. we trust you. probably.{' */'}
        </p>
      </div>
    </div>
  )
}
