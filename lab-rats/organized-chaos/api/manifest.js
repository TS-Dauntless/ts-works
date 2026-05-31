'use strict';

const { z } = require('zod');
const projects = require('./handlers/projects');
const tasks = require('./handlers/tasks');
const milestones = require('./handlers/milestones');
const comments = require('./handlers/comments');
const timeEntries = require('./handlers/time-entries');
const labels = require('./handlers/labels');
const dashboard = require('./handlers/dashboard');
const ws = require('./handlers/ws');

const uuidSchema = z.string().uuid();
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

module.exports = {
  name: 'organized-chaos',
  version: '0.1.0',
  enabled: true,

  routes: [
    // =========================================================================
    // Dashboard
    // =========================================================================
    {
      method: 'GET',
      path: '/dashboard',
      auth: 'authenticated',
      rateLimit: 'lab',
      handler: dashboard.get,
    },

    // =========================================================================
    // Projects
    // =========================================================================
    {
      method: 'GET',
      path: '/projects',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        query: z.object({
          status: z.enum(['planning', 'active', 'on_hold', 'completed', 'archived']).optional(),
          priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
          sort: z.enum(['title', 'status', 'priority', 'due_date', 'created_at', 'updated_at']).optional(),
          order: z.enum(['asc', 'desc']).optional(),
        }).optional(),
      },
      handler: projects.list,
    },
    {
      method: 'POST',
      path: '/projects',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        body: z.object({
          title: z.string().min(1).max(256),
          description: z.string().max(10000).optional(),
          status: z.enum(['planning', 'active', 'on_hold', 'completed', 'archived']).optional(),
          priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
          start_date: dateSchema.optional(),
          due_date: dateSchema.optional(),
        }),
      },
      handler: projects.create,
    },
    {
      method: 'GET',
      path: '/projects/:id',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: { params: z.object({ id: uuidSchema }) },
      handler: projects.get,
    },
    {
      method: 'PATCH',
      path: '/projects/:id',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        params: z.object({ id: uuidSchema }),
        body: z.object({
          title: z.string().min(1).max(256).optional(),
          description: z.string().max(10000).optional(),
          status: z.enum(['planning', 'active', 'on_hold', 'completed', 'archived']).optional(),
          priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
          start_date: dateSchema.optional().nullable(),
          due_date: dateSchema.optional().nullable(),
        }),
      },
      handler: projects.update,
    },
    {
      method: 'DELETE',
      path: '/projects/:id',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: { params: z.object({ id: uuidSchema }) },
      handler: projects.remove,
    },

    // =========================================================================
    // Tasks
    // =========================================================================
    {
      method: 'GET',
      path: '/projects/:id/tasks',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        params: z.object({ id: uuidSchema }),
        query: z.object({
          status: z.enum(['backlog', 'todo', 'in_progress', 'in_review', 'done', 'cancelled', 'not_required']).optional(),
          priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
          milestone_id: uuidSchema.optional(),
          assigned_to: uuidSchema.optional(),
        }).optional(),
      },
      handler: tasks.listByProject,
    },
    {
      method: 'POST',
      path: '/tasks',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        body: z.object({
          project_id: uuidSchema,
          milestone_id: uuidSchema.optional().nullable(),
          parent_task_id: uuidSchema.optional().nullable(),
          title: z.string().min(1).max(512),
          description: z.string().max(50000).optional(),
          status: z.enum(['backlog', 'todo', 'in_progress', 'in_review', 'done', 'cancelled', 'not_required']).optional(),
          priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
          assigned_to: uuidSchema.optional().nullable(),
          due_date: dateSchema.optional().nullable(),
          estimated_minutes: z.number().int().positive().optional().nullable(),
        }),
      },
      handler: tasks.create,
    },
    {
      method: 'GET',
      path: '/tasks/:id',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: { params: z.object({ id: uuidSchema }) },
      handler: tasks.get,
    },
    {
      method: 'PATCH',
      path: '/tasks/:id',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        params: z.object({ id: uuidSchema }),
        body: z.object({
          title: z.string().min(1).max(512).optional(),
          description: z.string().max(50000).optional().nullable(),
          status: z.enum(['backlog', 'todo', 'in_progress', 'in_review', 'done', 'cancelled', 'not_required']).optional(),
          priority: z.enum(['low', 'medium', 'high', 'critical']).optional(),
          assigned_to: uuidSchema.optional().nullable(),
          milestone_id: uuidSchema.optional().nullable(),
          due_date: dateSchema.optional().nullable(),
          estimated_minutes: z.number().int().positive().optional().nullable(),
          position: z.number().int().min(0).optional(),
        }),
      },
      handler: tasks.update,
    },
    {
      method: 'PATCH',
      path: '/tasks/reorder',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        body: z.object({
          tasks: z.array(z.object({
            id: uuidSchema,
            status: z.enum(['backlog', 'todo', 'in_progress', 'in_review', 'done', 'cancelled', 'not_required']),
            position: z.number().int().min(0),
          })).min(1).max(100),
        }),
      },
      handler: tasks.reorder,
    },
    {
      method: 'DELETE',
      path: '/tasks/:id',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: { params: z.object({ id: uuidSchema }) },
      handler: tasks.remove,
    },

    // =========================================================================
    // Milestones
    // =========================================================================
    {
      method: 'GET',
      path: '/projects/:id/milestones',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: { params: z.object({ id: uuidSchema }) },
      handler: milestones.listByProject,
    },
    {
      method: 'POST',
      path: '/milestones',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        body: z.object({
          project_id: uuidSchema,
          title: z.string().min(1).max(256),
          description: z.string().max(5000).optional(),
          due_date: dateSchema.optional().nullable(),
        }),
      },
      handler: milestones.create,
    },
    {
      method: 'PATCH',
      path: '/milestones/:id',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        params: z.object({ id: uuidSchema }),
        body: z.object({
          title: z.string().min(1).max(256).optional(),
          description: z.string().max(5000).optional().nullable(),
          due_date: dateSchema.optional().nullable(),
          completed_at: z.string().datetime().optional().nullable(),
          sort_order: z.number().int().min(0).optional(),
        }),
      },
      handler: milestones.update,
    },
    {
      method: 'DELETE',
      path: '/milestones/:id',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: { params: z.object({ id: uuidSchema }) },
      handler: milestones.remove,
    },

    // =========================================================================
    // Comments
    // =========================================================================
    {
      method: 'GET',
      path: '/tasks/:id/comments',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: { params: z.object({ id: uuidSchema }) },
      handler: comments.listByTask,
    },
    {
      method: 'POST',
      path: '/comments',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        body: z.object({
          task_id: uuidSchema,
          body: z.string().min(1).max(10000),
        }),
      },
      handler: comments.create,
    },
    {
      method: 'PATCH',
      path: '/comments/:id',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        params: z.object({ id: uuidSchema }),
        body: z.object({ body: z.string().min(1).max(10000) }),
      },
      handler: comments.update,
    },
    {
      method: 'DELETE',
      path: '/comments/:id',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: { params: z.object({ id: uuidSchema }) },
      handler: comments.remove,
    },

    // =========================================================================
    // Time Entries
    // =========================================================================
    {
      method: 'GET',
      path: '/projects/:id/time-entries',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        params: z.object({ id: uuidSchema }),
        query: z.object({
          start_date: dateSchema.optional(),
          end_date: dateSchema.optional(),
        }).optional(),
      },
      handler: timeEntries.listByProject,
    },
    {
      method: 'POST',
      path: '/time-entries',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        body: z.object({
          task_id: uuidSchema,
          duration_minutes: z.number().int().positive().max(1440),
          description: z.string().max(1000).optional(),
          logged_date: dateSchema.optional(),
        }),
      },
      handler: timeEntries.create,
    },
    {
      method: 'DELETE',
      path: '/time-entries/:id',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: { params: z.object({ id: uuidSchema }) },
      handler: timeEntries.remove,
    },

    // =========================================================================
    // Labels
    // =========================================================================
    {
      method: 'GET',
      path: '/labels',
      auth: 'authenticated',
      rateLimit: 'lab',
      handler: labels.list,
    },
    {
      method: 'POST',
      path: '/labels',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        body: z.object({
          name: z.string().min(1).max(64),
          color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        }),
      },
      handler: labels.create,
    },
    {
      method: 'PATCH',
      path: '/labels/:id',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        params: z.object({ id: uuidSchema }),
        body: z.object({
          name: z.string().min(1).max(64).optional(),
          color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        }),
      },
      handler: labels.update,
    },
    {
      method: 'DELETE',
      path: '/labels/:id',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: { params: z.object({ id: uuidSchema }) },
      handler: labels.remove,
    },
    {
      method: 'POST',
      path: '/task-labels',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        body: z.object({
          task_id: uuidSchema,
          label_id: uuidSchema,
        }),
      },
      handler: labels.addToTask,
    },
    {
      method: 'DELETE',
      path: '/tasks/:taskId/labels/:labelId',
      auth: 'authenticated',
      rateLimit: 'lab',
      request: {
        params: z.object({ taskId: uuidSchema, labelId: uuidSchema }),
      },
      handler: labels.removeFromTask,
    },
  ],

  // ===========================================================================
  // WebSocket Channels
  // ===========================================================================
  channels: [
    {
      path: '/board',
      auth: 'authenticated',
      rateLimit: 'lab',
      handler: {
        onConnect: ws.onConnect,
        onMessage: ws.onMessage,
        onClose: ws.onClose,
      },
    },
  ],
};
