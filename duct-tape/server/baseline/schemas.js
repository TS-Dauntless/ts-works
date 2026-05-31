'use strict';

const { z } = require('zod');

const signup = z.object({
  email: z.string().email().max(320).toLowerCase().trim(),
  username: z.string().min(3).max(64).trim()
    .regex(/^[a-zA-Z0-9_-]+$/, 'Username may only contain letters, numbers, underscores, and hyphens'),
  password: z.string().min(8).max(128),
  website: z.enum(['mothership', 'ships', 'lab']).optional().default('mothership'),
});

const login = z.object({
  email: z.string().email().max(320).toLowerCase().trim(),
  password: z.string().min(1).max(128),
  website: z.enum(['mothership', 'ships', 'lab']).optional().default('mothership'),
});

const refresh = z.object({
  refreshToken: z.string().min(1),
});

const updateProfile = z.object({
  displayName: z.string().max(128).trim().optional(),
  bio: z.string().max(2000).trim().optional(),
  timezone: z.string().max(64).optional(),
  locale: z.string().max(16).optional(),
});

const getUserParams = z.object({
  id: z.string().uuid(),
});

module.exports = { signup, login, refresh, updateProfile, getUserParams };
