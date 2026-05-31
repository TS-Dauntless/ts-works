const API_BASE = '/lab/organized-chaos';

async function request(path, options = {}) {
  const token = localStorage.getItem('accessToken');
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const json = await res.json();

  if (!json.success) {
    const err = new Error(json.error?.message || 'Request failed');
    err.statusCode = json.error?.statusCode || res.status;
    err.fields = json.error?.fields;
    throw err;
  }

  return json.data;
}

export const api = {
  // Dashboard
  getDashboard: () => request('/dashboard'),

  // Projects
  getProjects: (params) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return request(`/projects${qs}`);
  },
  getProject: (id) => request(`/projects/${id}`),
  createProject: (data) => request('/projects', { method: 'POST', body: JSON.stringify(data) }),
  updateProject: (id, data) => request(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteProject: (id) => request(`/projects/${id}`, { method: 'DELETE' }),

  // Tasks
  getTasks: (projectId, params) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return request(`/projects/${projectId}/tasks${qs}`);
  },
  getTask: (id) => request(`/tasks/${id}`),
  createTask: (data) => request('/tasks', { method: 'POST', body: JSON.stringify(data) }),
  updateTask: (id, data) => request(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  reorderTasks: (tasks) => request('/tasks/reorder', { method: 'PATCH', body: JSON.stringify({ tasks }) }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),

  // Milestones
  getMilestones: (projectId) => request(`/projects/${projectId}/milestones`),
  createMilestone: (data) => request('/milestones', { method: 'POST', body: JSON.stringify(data) }),
  updateMilestone: (id, data) => request(`/milestones/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteMilestone: (id) => request(`/milestones/${id}`, { method: 'DELETE' }),

  // Comments
  getComments: (taskId) => request(`/tasks/${taskId}/comments`),
  createComment: (data) => request('/comments', { method: 'POST', body: JSON.stringify(data) }),
  updateComment: (id, data) => request(`/comments/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteComment: (id) => request(`/comments/${id}`, { method: 'DELETE' }),

  // Time entries
  getTimeEntries: (projectId, params) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return request(`/projects/${projectId}/time-entries${qs}`);
  },
  createTimeEntry: (data) => request('/time-entries', { method: 'POST', body: JSON.stringify(data) }),
  deleteTimeEntry: (id) => request(`/time-entries/${id}`, { method: 'DELETE' }),

  // Labels
  getLabels: () => request('/labels'),
  createLabel: (data) => request('/labels', { method: 'POST', body: JSON.stringify(data) }),
  updateLabel: (id, data) => request(`/labels/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteLabel: (id) => request(`/labels/${id}`, { method: 'DELETE' }),
  addLabelToTask: (task_id, label_id) => request('/task-labels', { method: 'POST', body: JSON.stringify({ task_id, label_id }) }),
  removeLabelFromTask: (taskId, labelId) => request(`/tasks/${taskId}/labels/${labelId}`, { method: 'DELETE' }),
};
