const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/baseline'

class ApiError extends Error {
  constructor(message, status, data) {
    super(message)
    this.status = status
    this.data = data
  }
}

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`
  const token = localStorage.getItem('accessToken')

  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(url, {
    ...options,
    headers,
  })

  const data = await res.json().catch(() => null)

  if (!res.ok) {
    // Try token refresh on 401
    if (res.status === 401 && !options._retried) {
      const refreshed = await tryRefresh()
      if (refreshed) {
        return request(path, { ...options, _retried: true })
      }
    }
    throw new ApiError(
      data?.error?.message || data?.message || 'Request failed',
      res.status,
      data
    )
  }

  return data
}

async function tryRefresh() {
  const refreshToken = localStorage.getItem('refreshToken')
  if (!refreshToken) return false

  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })

    if (!res.ok) {
      clearTokens()
      return false
    }

    const data = await res.json()
    localStorage.setItem('accessToken', data.accessToken)
    return true
  } catch {
    clearTokens()
    return false
  }
}

function clearTokens() {
  localStorage.removeItem('accessToken')
  localStorage.removeItem('refreshToken')
}

export const api = {
  login(email, password) {
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, website: 'mothership' }),
    })
  },

  signup(email, username, password) {
    return request('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, username, password, website: 'mothership' }),
    })
  },

  logout() {
    return request('/auth/logout', { method: 'POST' }).finally(clearTokens)
  },

  getMe() {
    return request('/users/me')
  },

  updateProfile(data) {
    return request('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(data),
    })
  },
}

export { ApiError, clearTokens }
