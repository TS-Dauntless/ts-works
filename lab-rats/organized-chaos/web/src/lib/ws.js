/**
 * WebSocket client for Organized Chaos real-time board updates.
 */

const WS_BASE = `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws/lab/organized-chaos`;

export function createBoardSocket(onMessage) {
  const token = localStorage.getItem('accessToken');
  const ws = new WebSocket(`${WS_BASE}/board?token=${token}`);

  ws.onopen = () => {
    console.log('[OC-WS] Connected');
  };

  ws.onmessage = (event) => {
    try {
      const message = JSON.parse(event.data);
      onMessage(message);
    } catch (e) {
      console.warn('[OC-WS] Failed to parse message', e);
    }
  };

  ws.onclose = (event) => {
    console.log('[OC-WS] Disconnected', event.code, event.reason);
  };

  ws.onerror = (err) => {
    console.error('[OC-WS] Error', err);
  };

  return {
    send: (type, payload) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type, payload }));
      }
    },
    joinProject: (projectId) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'join-project', payload: { projectId } }));
      }
    },
    leaveProject: (projectId) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'leave-project', payload: { projectId } }));
      }
    },
    notifyTaskMoved: (projectId, taskId, fromStatus, toStatus, position) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'task-moved', payload: { projectId, taskId, fromStatus, toStatus, position } }));
      }
    },
    notifyTaskCreated: (projectId, task) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'task-created', payload: { projectId, task } }));
      }
    },
    notifyCommentAdded: (projectId, taskId, comment) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'comment-added', payload: { projectId, taskId, comment } }));
      }
    },
    close: () => ws.close(),
    get readyState() { return ws.readyState; },
  };
}
