import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'

export default function ProjectsPage() {
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)

  const loadProjects = () => {
    api.getProjects()
      .then(d => setProjects(d.projects))
      .catch(console.error)
      .finally(() => setLoading(false))
  }

  useEffect(loadProjects, [])

  const handleCreate = async (data) => {
    await api.createProject(data)
    setShowCreate(false)
    loadProjects()
  }

  if (loading) return <div className="p-8 text-oc-muted">Loading projects...</div>

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-slate-100">Projects</h1>
        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-lg bg-oc-accent hover:bg-oc-accent-light text-white text-sm font-medium transition-colors"
        >
          + New Project
        </button>
      </div>

      {showCreate && <CreateProjectForm onSubmit={handleCreate} onCancel={() => setShowCreate(false)} />}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {projects.map(p => (
          <Link key={p.id} to={`/projects/${p.id}`} className="glass-card p-5 hover:border-oc-accent/40 transition-colors group">
            <div className="flex items-start justify-between">
              <h3 className="font-medium text-slate-200 group-hover:text-white truncate">{p.title}</h3>
              <span className={`text-xs priority-${p.priority} shrink-0 ml-2`}>●</span>
            </div>
            <p className="text-xs text-oc-muted mt-1 line-clamp-2">{p.description || 'No description'}</p>
            <div className="flex items-center gap-2 mt-3">
              <span className={`text-xs px-2 py-0.5 rounded-full border ${statusColors[p.status]}`}>{p.status}</span>
              {p.due_date && <span className="text-xs text-oc-muted">Due {p.due_date}</span>}
            </div>
            <div className="mt-3">
              <ProgressBar done={parseInt(p.done_count)} total={parseInt(p.task_count)} />
            </div>
          </Link>
        ))}
      </div>

      {!projects.length && !showCreate && (
        <div className="text-center py-16">
          <p className="text-oc-muted mb-4">No projects yet. Create your first one!</p>
          <button
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 rounded-lg bg-oc-accent/20 border border-oc-accent/40 text-oc-accent-light text-sm hover:bg-oc-accent/30 transition-colors"
          >
            + Create Project
          </button>
        </div>
      )}
    </div>
  )
}

function CreateProjectForm({ onSubmit, onCancel }) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState('medium')
  const [due_date, setDueDate] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit({ title, description: description || undefined, priority, due_date: due_date || undefined })
  }

  return (
    <form onSubmit={handleSubmit} className="glass-card p-5 mb-6 space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm text-slate-400 mb-1">Title *</label>
          <input type="text" value={title} onChange={e => setTitle(e.target.value)} required
            className="w-full px-3 py-2 bg-oc-bg border border-oc-border rounded-lg text-slate-200 focus:outline-none focus:border-oc-accent" />
        </div>
        <div>
          <label className="block text-sm text-slate-400 mb-1">Priority</label>
          <select value={priority} onChange={e => setPriority(e.target.value)}
            className="w-full px-3 py-2 bg-oc-bg border border-oc-border rounded-lg text-slate-200 focus:outline-none focus:border-oc-accent">
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </div>
      </div>
      <div>
        <label className="block text-sm text-slate-400 mb-1">Description</label>
        <textarea value={description} onChange={e => setDescription(e.target.value)} rows={2}
          className="w-full px-3 py-2 bg-oc-bg border border-oc-border rounded-lg text-slate-200 focus:outline-none focus:border-oc-accent resize-none" />
      </div>
      <div className="w-48">
        <label className="block text-sm text-slate-400 mb-1">Due Date</label>
        <input type="date" value={due_date} onChange={e => setDueDate(e.target.value)}
          className="w-full px-3 py-2 bg-oc-bg border border-oc-border rounded-lg text-slate-200 focus:outline-none focus:border-oc-accent" />
      </div>
      <div className="flex gap-2">
        <button type="submit" className="px-4 py-2 rounded-lg bg-oc-accent text-white text-sm font-medium hover:bg-oc-accent-light transition-colors">Create</button>
        <button type="button" onClick={onCancel} className="px-4 py-2 rounded-lg border border-oc-border text-slate-400 text-sm hover:text-slate-200 transition-colors">Cancel</button>
      </div>
    </form>
  )
}

const statusColors = {
  planning: 'border-slate-500/40 text-slate-400',
  active: 'border-green-500/40 text-green-400',
  on_hold: 'border-yellow-500/40 text-yellow-400',
  completed: 'border-blue-500/40 text-blue-400',
  archived: 'border-slate-600/40 text-slate-500',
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
