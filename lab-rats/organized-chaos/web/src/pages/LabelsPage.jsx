import { useState, useEffect } from 'react'
import { api } from '../lib/api'

export default function LabelsPage() {
  const [labels, setLabels] = useState([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)

  const loadLabels = () => {
    api.getLabels()
      .then(d => setLabels(d.labels))
      .catch(console.error)
      .finally(() => setLoading(false))
  }

  useEffect(loadLabels, [])

  const handleCreate = async (data) => {
    await api.createLabel(data)
    setShowCreate(false)
    loadLabels()
  }

  const handleDelete = async (id) => {
    await api.deleteLabel(id)
    setLabels(prev => prev.filter(l => l.id !== id))
  }

  if (loading) return <div className="p-8 text-oc-muted">Loading labels...</div>

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-slate-100">Labels</h1>
        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-lg bg-oc-accent hover:bg-oc-accent-light text-white text-sm font-medium transition-colors"
        >
          + New Label
        </button>
      </div>

      {showCreate && <CreateLabelForm onSubmit={handleCreate} onCancel={() => setShowCreate(false)} />}

      <div className="space-y-2">
        {labels.map(label => (
          <div key={label.id} className="glass-card p-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-4 h-4 rounded-full" style={{ backgroundColor: label.color }} />
              <span className="text-sm text-slate-200">{label.name}</span>
              <span className="text-xs text-oc-muted">{label.color}</span>
            </div>
            <button
              onClick={() => handleDelete(label.id)}
              className="text-xs text-oc-muted hover:text-red-400 transition-colors"
            >
              Delete
            </button>
          </div>
        ))}
        {!labels.length && !showCreate && (
          <p className="text-oc-muted text-sm text-center py-8">No labels yet. Create one to categorize your tasks.</p>
        )}
      </div>
    </div>
  )
}

function CreateLabelForm({ onSubmit, onCancel }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState('#6366f1')

  const presetColors = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#06b6d4', '#ef4444', '#8b5cf6', '#f97316']

  const handleSubmit = (e) => {
    e.preventDefault()
    onSubmit({ name, color })
  }

  return (
    <form onSubmit={handleSubmit} className="glass-card p-4 mb-4 space-y-3">
      <div className="flex gap-3">
        <input type="text" value={name} onChange={e => setName(e.target.value)} required placeholder="Label name..."
          className="flex-1 px-3 py-2 bg-oc-bg border border-oc-border rounded-lg text-slate-200 focus:outline-none focus:border-oc-accent" />
        <input type="color" value={color} onChange={e => setColor(e.target.value)}
          className="w-10 h-10 bg-oc-bg border border-oc-border rounded-lg cursor-pointer" />
      </div>
      <div className="flex gap-2 flex-wrap">
        {presetColors.map(c => (
          <button key={c} type="button" onClick={() => setColor(c)}
            className={`w-6 h-6 rounded-full border-2 transition-all ${color === c ? 'border-white scale-110' : 'border-transparent'}`}
            style={{ backgroundColor: c }} />
        ))}
      </div>
      <div className="flex gap-2">
        <button type="submit" className="px-3 py-1.5 rounded-lg bg-oc-accent text-white text-sm hover:bg-oc-accent-light transition-colors">Create</button>
        <button type="button" onClick={onCancel} className="px-3 py-1.5 rounded-lg border border-oc-border text-slate-400 text-sm hover:text-slate-200 transition-colors">Cancel</button>
      </div>
    </form>
  )
}
