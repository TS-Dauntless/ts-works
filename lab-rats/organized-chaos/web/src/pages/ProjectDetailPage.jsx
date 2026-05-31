import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { api } from '../lib/api'

export default function ProjectDetailPage() {
  const { id } = useParams()
  const [project, setProject] = useState(null)
  const [tasks, setTasks] = useState([])
  const [milestones, setMilestones] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('tasks')
  const [showAddTask, setShowAddTask] = useState(false)

  useEffect(() => {
    Promise.all([
      api.getProject(id),
      api.getTasks(id),
      api.getMilestones(id),
    ])
      .then(([pData, tData, mData]) => {
        setProject(pData.project)
        setTasks(tData.tasks)
        setMilestones(mData.milestones)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [id])

  const handleAddTask = async (data) => {
    const result = await api.createTask({ ...data, project_id: id })
    setTasks(prev => [...prev, result.task])
    setShowAddTask(false)
  }

  const handleStatusChange = async (taskId, newStatus) => {
    await api.updateTask(taskId, { status: newStatus })
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: newStatus } : t))
  }

  if (loading) return <div className="p-8 text-oc-muted">Loading project...</div>
  if (!project) return <div className="p-8 text-red-400">Project not found</div>

  const tasksByStatus = groupBy(tasks, 'status')

  return (
    <div className="p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <Link to="/projects" className="text-oc-muted hover:text-slate-300 text-sm">← Projects</Link>
          </div>
          <h1 className="text-2xl font-bold text-slate-100">{project.title}</h1>
          {project.description && <p className="text-sm text-oc-muted mt-1 max-w-2xl">{project.description}</p>}
        </div>
        <Link
          to={`/projects/${id}/board`}
          className="px-4 py-2 rounded-lg border border-oc-accent/40 text-oc-accent-light text-sm hover:bg-oc-accent/10 transition-colors"
        >
          Open Board ▦
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <MiniStat label="Total Tasks" value={tasks.length} />
        <MiniStat label="Done" value={tasks.filter(t => t.status === 'done').length} />
        <MiniStat label="In Progress" value={tasks.filter(t => t.status === 'in_progress').length} />
        <MiniStat label="Milestones" value={milestones.length} />
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 border-b border-oc-border">
        {['tasks', 'milestones'].map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm capitalize transition-colors border-b-2 -mb-px ${
              tab === t ? 'border-oc-accent text-oc-accent-light' : 'border-transparent text-oc-muted hover:text-slate-300'
            }`}
          >{t}</button>
        ))}
      </div>

      {/* Tasks tab */}
      {tab === 'tasks' && (
        <div>
          <div className="flex justify-between items-center mb-4">
            <p className="text-sm text-oc-muted">{tasks.length} task{tasks.length !== 1 ? 's' : ''}</p>
            <button onClick={() => setShowAddTask(true)}
              className="px-3 py-1.5 rounded-lg bg-oc-accent/20 border border-oc-accent/40 text-oc-accent-light text-xs hover:bg-oc-accent/30 transition-colors">
              + Add Task
            </button>
          </div>

          {showAddTask && <AddTaskForm onSubmit={handleAddTask} onCancel={() => setShowAddTask(false)} milestones={milestones} />}

          <div className="space-y-2">
            {tasks.map(task => (
              <TaskRow key={task.id} task={task} onStatusChange={handleStatusChange} />
            ))}
            {!tasks.length && <p className="text-oc-muted text-sm py-4">No tasks yet.</p>}
          </div>
        </div>
      )}

      {/* Milestones tab */}
      {tab === 'milestones' && (
        <div className="space-y-3">
          {milestones.map(m => (
            <div key={m.id} className="glass-card p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-medium text-slate-200">{m.title}</h3>
                <span className="text-xs text-oc-muted">{m.due_date || 'No due date'}</span>
              </div>
              {m.description && <p className="text-sm text-oc-muted mt-1">{m.description}</p>}
              <div className="mt-2 flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-oc-border rounded-full overflow-hidden">
                  <div className="h-full bg-oc-success rounded-full" style={{ width: `${m.task_count > 0 ? (m.done_count / m.task_count * 100) : 0}%` }} />
                </div>
                <span className="text-xs text-oc-muted">{m.done_count}/{m.task_count}</span>
              </div>
            </div>
          ))}
          {!milestones.length && <p className="text-oc-muted text-sm">No milestones yet.</p>}
        </div>
      )}
    </div>
  )
}

function TaskRow({ task, onStatusChange }) {
  const statuses = ['backlog', 'todo', 'in_progress', 'in_review', 'done', 'cancelled', 'not_required']

  return (
    <div className="glass-card task-card p-3 flex items-center gap-3">
      <select
        value={task.status}
        onChange={e => onStatusChange(task.id, e.target.value)}
        className="text-xs px-2 py-1 bg-oc-bg border border-oc-border rounded text-slate-300 focus:outline-none focus:border-oc-accent"
      >
        {statuses.map(s => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
      </select>
      <span className="flex-1 text-sm text-slate-200 truncate">{task.title}</span>
      <span className={`text-xs priority-${task.priority}`}>●</span>
      {task.due_date && <span className="text-xs text-oc-muted">{task.due_date}</span>}
      {parseInt(task.subtask_count) > 0 && <span className="text-xs text-oc-muted">⊞ {task.subtask_count}</span>}
      {parseInt(task.comment_count) > 0 && <span className="text-xs text-oc-muted">💬 {task.comment_count}</span>}
    </div>
  )
}

function AddTaskForm({ onSubmit, onCancel, milestones }) {
  const [title, setTitle] = useState('')
  const [priority, setPriority] = useState('medium')
  const [status, setStatus] = useState('backlog')
  const [milestone_id, setMilestoneId] = useState('')
  const [due_date, setDueDate] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit({
      title,
      priority,
      status,
      milestone_id: milestone_id || undefined,
      due_date: due_date || undefined,
    })
  }

  return (
    <form onSubmit={handleSubmit} className="glass-card p-4 mb-4 space-y-3">
      <input type="text" value={title} onChange={e => setTitle(e.target.value)} required placeholder="Task title..."
        className="w-full px-3 py-2 bg-oc-bg border border-oc-border rounded-lg text-slate-200 focus:outline-none focus:border-oc-accent" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <select value={status} onChange={e => setStatus(e.target.value)}
          className="px-2 py-1.5 bg-oc-bg border border-oc-border rounded-lg text-sm text-slate-300 focus:outline-none focus:border-oc-accent">
          <option value="backlog">Backlog</option>
          <option value="todo">Todo</option>
          <option value="in_progress">In Progress</option>
        </select>
        <select value={priority} onChange={e => setPriority(e.target.value)}
          className="px-2 py-1.5 bg-oc-bg border border-oc-border rounded-lg text-sm text-slate-300 focus:outline-none focus:border-oc-accent">
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>
        <select value={milestone_id} onChange={e => setMilestoneId(e.target.value)}
          className="px-2 py-1.5 bg-oc-bg border border-oc-border rounded-lg text-sm text-slate-300 focus:outline-none focus:border-oc-accent">
          <option value="">No milestone</option>
          {milestones.map(m => <option key={m.id} value={m.id}>{m.title}</option>)}
        </select>
        <input type="date" value={due_date} onChange={e => setDueDate(e.target.value)}
          className="px-2 py-1.5 bg-oc-bg border border-oc-border rounded-lg text-sm text-slate-300 focus:outline-none focus:border-oc-accent" />
      </div>
      <div className="flex gap-2">
        <button type="submit" className="px-3 py-1.5 rounded-lg bg-oc-accent text-white text-sm hover:bg-oc-accent-light transition-colors">Add Task</button>
        <button type="button" onClick={onCancel} className="px-3 py-1.5 rounded-lg border border-oc-border text-slate-400 text-sm hover:text-slate-200 transition-colors">Cancel</button>
      </div>
    </form>
  )
}

function MiniStat({ label, value }) {
  return (
    <div className="glass-card p-3">
      <p className="text-xs text-oc-muted">{label}</p>
      <p className="text-xl font-bold text-slate-200 mt-0.5">{value}</p>
    </div>
  )
}

function groupBy(arr, key) {
  return arr.reduce((acc, item) => {
    (acc[item[key]] = acc[item[key]] || []).push(item)
    return acc
  }, {})
}
