import { createContext, useContext, useState, useEffect } from 'react'

const AuthContext = createContext(null)

const AUTH_API = '/api/baseline'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('accessToken')
    if (!token) { setLoading(false); return }

    fetch(`${AUTH_API}/users/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(res => res.json())
      .then(json => { if (json.success) setUser(json.data.user) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const login = async (email, password) => {
    const res = await fetch(`${AUTH_API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, website: 'organized-chaos' }),
    })
    const json = await res.json()
    if (!json.success) throw new Error(json.error?.message || 'Login failed')
    localStorage.setItem('accessToken', json.data.accessToken)
    localStorage.setItem('refreshToken', json.data.refreshToken)
    setUser(json.data.user)
    return json.data.user
  }

  const signup = async (email, username, password) => {
    const res = await fetch(`${AUTH_API}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, username, password, website: 'organized-chaos' }),
    })
    const json = await res.json()
    if (!json.success) throw new Error(json.error?.message || 'Signup failed')
    localStorage.setItem('accessToken', json.data.accessToken)
    localStorage.setItem('refreshToken', json.data.refreshToken)
    setUser(json.data.user)
    return json.data.user
  }

  const logout = async () => {
    const token = localStorage.getItem('accessToken')
    if (token) {
      await fetch(`${AUTH_API}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {})
    }
    localStorage.removeItem('accessToken')
    localStorage.removeItem('refreshToken')
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
