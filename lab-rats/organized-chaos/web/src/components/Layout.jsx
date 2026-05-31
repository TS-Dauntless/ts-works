import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

const navItems = [
  { to: '/', label: 'Dashboard', icon: '◉' },
  { to: '/projects', label: 'Projects', icon: '▦' },
  { to: '/labels', label: 'Labels', icon: '◈' },
]

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="flex h-screen">
      {/* Sidebar */}
      <aside className="w-64 bg-oc-surface border-r border-oc-border flex flex-col">
        <div className="p-5 border-b border-oc-border">
          <h1 className="text-lg font-bold bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">
            Organized Chaos
          </h1>
          <p className="text-xs text-oc-muted mt-1">Project Management</p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                  isActive
                    ? 'bg-oc-accent/15 text-oc-accent-light border border-oc-accent/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`
              }
            >
              <span className="text-base">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-oc-border">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-300 truncate">{user?.username}</span>
            <button
              onClick={handleLogout}
              className="text-xs text-oc-muted hover:text-red-400 transition-colors"
            >
              Logout
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto bg-oc-bg">
        <Outlet />
      </main>
    </div>
  )
}
