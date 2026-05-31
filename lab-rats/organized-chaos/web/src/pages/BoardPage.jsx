import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { api } from '../lib/api'
import { createBoardSocket } from '../lib/ws'

const COLUMNS = [
  { key: 'backlog', label: 'Backlog', color: 'border-slate-500' },
  { key: 'todo', label: 'Todo', color: 'border-blue-500' },
  { key: 'in_progress', label: 'In Progress', color: 'border-yellow-500' },
  { key: 'in_review', label: 'In Review', color: 'border-purple-500' },
  { key: 'done', label: 'Done', color: 'border-green-500' },
  { key: 'cancelled', label: 'Cancelled', color: 'border-red-500' },
  { key: 'not_required', label: 'Not Required', color: 'border-gray-500' },
]

export default function BoardPage() {
  const { id } = useParams()
  const [project, setProject] = useState(null)
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [dragging, setDragging] = useState(null)
  const wsRef = useRef(null)

  useEffect(() => {
    Promise.all([api.getProject(id), api.getTasks(id)])
      .then(([pData, tData]) => {
        setProject(pData.project)
        setTasks(tData.tasks)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [id])

  // WebSocket for real-time updates
  useEffect(() => {
    const socket = createBoardSocket((message) => {
      switch (message.type) {
        case 'connected':
          socket.joinProject(id)
          break
        case 'task-updated':
          setTasks(prev => prev.map(t =>
            t.id === message.payload.taskId
              ? { ...t, status: message.payload.toStatus, position: message.payload.position }
              : t
          ))
          break
        case 'task-created':
          setTasks(prev => [...prev, message.payload.task])
          break
      }
    })
    wsRef.current = socket
    return () => socket.close()
  }, [id])

  const handleDragStart = (e, task) => {
    setDragging(task)
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDrop = useCallback(async (e, targetStatus) => {
    e.preventDefault()
    if (!dragging || dragging.status === targetStatus) {
      setDragging(null)
      return
    }

    const fromStatus = dragging.status
    const columnTasks = tasks.filter(t => t.status === targetStatus)
    const newPosition = columnTasks.length

    // Optimistic update
    setTasks(prev => prev.map(t =>
      t.id === dragging.id ? { ...t, status: targetStatus, position: newPosition } : t
    ))

    try {
      await api.updateTask(dragging.id, { status: targetStatus, position: newPosition })
      // Notify via WebSocket
      wsRef.current?.notifyTaskMoved(id, dragging.id, fromStatus, targetStatus, newPosition)
    } catch (err) {
      // Revert on failure
      setTasks(prev => prev.map(t =>
        t.id === dragging.id ? { ...t, status: fromStatus } : t
      ))
    }

    setDragging(null)
  }, [dragging, tasks, id])

  const handleDragOver = (e) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  if (loading) return <div className="p-8 text-oc-muted">Loading board...</div>
  if (!project) return <div className="p-8 text-red-400">Project not found</div>

  const tasksByStatus = {}
  COLUMNS.forEach(col => { tasksByStatus[col.key] = tasks.filter(t => t.status === col.key).sort((a, b) => a.position - b.position) })

  return (
    <div className="p-6 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4 shrink-0">
        <Link to={`/projects/${id}`} className="text-oc-muted hover:text-slate-300 text-sm">← {project.title}</Link>
        <span className="text-slate-600">|</span>
        <h1 className="text-lg font-semibold text-slate-100">Kanban Board</h1>
        <span className="text-xs text-oc-muted ml-auto">{tasks.length} tasks</span>
      </div>

      {/* Board columns */}
      <div className="flex-1 flex gap-3 overflow-x-auto pb-4">
        {COLUMNS.map(col => (
          <div
            key={col.key}
            className={`flex-shrink-0 w-72 flex flex-col rounded-xl border-t-2 ${col.color} bg-oc-surface/50`}
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, col.key)}
          >
            {/* Column header */}
            <div className="p-3 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-300">{col.label}</span>
              <span className="text-xs text-oc-muted bg-oc-bg px-2 py-0.5 rounded-full">
                {tasksByStatus[col.key]?.length || 0}
              </span>
            </div>

            {/* Cards */}
            <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-2">
              {(tasksByStatus[col.key] || []).map(task => (
                <div
                  key={task.id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, task)}
                  className="task-card glass-card p-3 cursor-grab active:cursor-grabbing"
                >
                  <p className="text-sm text-slate-200 leading-snug">{task.title}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className={`text-xs priority-${task.priority}`}>● {task.priority}</span>
                    {task.due_date && <span className="text-xs text-oc-muted">{task.due_date}</span>}
                  </div>
                  {task.labels && JSON.parse(typeof task.labels === 'string' ? task.labels : '[]').length > 0 && (
                    <div className="flex gap-1 mt-2 flex-wrap">
                      {JSON.parse(typeof task.labels === 'string' ? task.labels : '[]').map(l => (
                        <span key={l.id} className="text-xs px-1.5 py-0.5 rounded" style={{ backgroundColor: l.color + '20', color: l.color }}>
                          {l.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
