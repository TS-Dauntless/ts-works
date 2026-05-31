import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'

export default function DashboardPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.getDashboard()
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="p-8 text-oc-muted">Loading dashboard...</div>
  if (!data) return <div className="p-8 text-red-400">Failed to load dashboard</div>

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <h1 className="text-2xl font-bold text-slate-100 mb-6">Dashboard</h1>

      {/* Stats row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <StatCard label="Active Projects" value={data.projects.length} color="indigo" />
        <StatCard label="Overdue Tasks" value={data.overdue_tasks.length} color="red" />
        <StatCard label="Hours This Week" value={Math.round(data.week_time_minutes / 60 * 10) / 10} color="cyan" />
      </div>

      {/* Projects */}
      <section className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-200">Active Projects</h2>
          <Link to="/projects" className="text-sm text-oc-accent-light hover:underline">View all →</Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.projects.map(p => (
            <Link key={p.id} to={`/projects/${p.id}`} className="glass-card p-4 hover:border-oc-accent/40 transition-colors">
              <h3 className="font-medium text-slate-200 truncate">{p.title}</h3>
              <div className="flex items-center gap-2 mt-2">
                <span className={`text-xs px-2 py-0.5 rounded-full border ${statusColors[p.status]}`}>{p.status}</span>
                <span className={`text-xs priority-${p.priority}`}>{p.priority}</span>
              </div>
              <div className="mt-3">
                <ProgressBar done={parseInt(p.done_count)} total={parseInt(p.task_count)} />
              </div>
            </Link>
          ))}
          {!data.projects.length && <p className="text-oc-muted text-sm col-span-full">No active projects yet.</p>}
        </div>
      </section>

      {/* Overdue tasks */}
      {data.overdue_tasks.length > 0 && (
        <section className="mb-8">
          <h2 className="text-lg font-semibold text-red-400 mb-4">⚠ Overdue Tasks</h2>
          <div className="space-y-2">
            {data.overdue_tasks.map(t => (
              <div key={t.id} className="glass-card p-3 flex items-center justify-between">
                <div>
                  <span className="text-sm text-slate-200">{t.title}</span>
                  <span className="text-xs text-oc-muted ml-2">in {t.project_title}</span>
                </div>
                <span className="text-xs text-red-400">{t.due_date}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Upcoming milestones */}
      {data.upcoming_milestones.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold text-slate-200 mb-4">Upcoming Milestones</h2>
          <div className="space-y-2">
            {data.upcoming_milestones.map(m => (
              <div key={m.id} className="glass-card p-3 flex items-center justify-between">
                <div>
                  <span className="text-sm text-slate-200">{m.title}</span>
                  <span className="text-xs text-oc-muted ml-2">{m.project_title}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-oc-muted">{m.done_count}/{m.task_count} tasks</span>
                  <span className="text-xs text-oc-info">{m.due_date}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

const statusColors = {
  planning: 'border-slate-500/40 text-slate-400',
  active: 'border-green-500/40 text-green-400',
  on_hold: 'border-yellow-500/40 text-yellow-400',
  completed: 'border-blue-500/40 text-blue-400',
  archived: 'border-slate-600/40 text-slate-500',
}

function StatCard({ label, value, color }) {
  const colors = { indigo: 'text-indigo-400', red: 'text-red-400', cyan: 'text-cyan-400' }
  return (
    <div className="glass-card p-4">
      <p className="text-sm text-oc-muted">{label}</p>
      <p className={`text-3xl font-bold mt-1 ${colors[color]}`}>{value}</p>
    </div>
  )
}

function ProgressBar({ done, total }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-oc-border rounded-full overflow-hidden">
        <div className="h-full bg-oc-accent rounded-full transition-all" style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-oc-muted">{done}/{total}</span>
    </div>
  )
}
