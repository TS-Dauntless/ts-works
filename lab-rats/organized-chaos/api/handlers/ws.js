'use strict';

/**
 * WebSocket handlers for Organized Chaos.
 * 
 * Provides real-time updates for:
 * - Task status changes (kanban drag-and-drop)
 * - New comments
 * - Project activity feed
 * 
 * Clients join a project room and receive broadcasts when changes occur.
 */

exports.onConnect = async (ctx) => {
  ctx.log.info('WS client connected', { userId: ctx.user.id });
  // Send welcome + connection confirmation
  ctx.ws.send({ type: 'connected', payload: { connectionId: ctx.connectionId, userId: ctx.user.id } });
};

exports.onMessage = async (ctx, message) => {
  switch (message.type) {
    case 'join-project': {
      const projectId = message.payload?.projectId;
      if (!projectId) {
        ctx.ws.send({ type: 'error', payload: { message: 'Missing projectId' } });
        return;
      }

      // Verify ownership before allowing room join
      const check = await ctx.db.query(
        'SELECT id FROM oc_projects WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL',
        [projectId, ctx.user.id]
      );
      if (!check.rows.length) {
        ctx.ws.send({ type: 'error', payload: { message: 'Project not found' } });
        return;
      }

      ctx.room.join(`oc:project:${projectId}`);
      ctx.ws.send({ type: 'joined-project', payload: { projectId } });
      break;
    }

    case 'leave-project': {
      const projectId = message.payload?.projectId;
      if (projectId) {
        ctx.room.leave(`oc:project:${projectId}`);
        ctx.ws.send({ type: 'left-project', payload: { projectId } });
      }
      break;
    }

    case 'task-moved': {
      // Broadcast kanban drag-drop to other connected clients on the same project
      const { projectId, taskId, fromStatus, toStatus, position } = message.payload || {};
      if (!projectId || !taskId) {
        ctx.ws.send({ type: 'error', payload: { message: 'Missing projectId or taskId' } });
        return;
      }

      ctx.room.broadcast(`oc:project:${projectId}`, {
        type: 'task-updated',
        payload: { taskId, fromStatus, toStatus, position, movedBy: ctx.user.username },
      });
      break;
    }

    case 'task-created': {
      const { projectId, task } = message.payload || {};
      if (projectId && task) {
        ctx.room.broadcast(`oc:project:${projectId}`, {
          type: 'task-created',
          payload: { task, createdBy: ctx.user.username },
        });
      }
      break;
    }

    case 'comment-added': {
      const { projectId, taskId, comment } = message.payload || {};
      if (projectId && taskId) {
        ctx.room.broadcast(`oc:project:${projectId}`, {
          type: 'comment-added',
          payload: { taskId, comment, author: ctx.user.username },
        });
      }
      break;
    }

    case 'ping':
      ctx.ws.send({ type: 'pong', payload: { time: Date.now() } });
      break;

    default:
      ctx.ws.send({ type: 'error', payload: { message: `Unknown message type: ${message.type}` } });
  }
};

exports.onClose = async (ctx, code, reason) => {
  ctx.log.info({ code, reason }, 'WS client disconnected');
};
