# ⛵ Ships

> *"These made it past `localhost`. They're deployed. They're alive. They might even work."*

This folder contains projects that have graduated from the lab, survived QA (a.k.a. the developer squinting at the screen), and are now deployed for the public to use.

## Structure

Each ship gets its own subfolder:

```
ships/
├── project-alpha/
│   ├── README.md
│   └── api/
│       ├── manifest.js      ← Route declarations
│       └── handlers/
│           └── *.handlers.js
├── project-beta/
│   └── ...
└── ...
```

## What Qualifies as a Ship?

A project earns its place here when it:

- ✅ Has a live URL
- ✅ Doesn't immediately crash on open
- ✅ Has its own README explaining what it does
- ✅ The developer isn't embarrassed to show it (optional but preferred)
- ✅ Has a working `api/manifest.js` (if it needs a backend)

---

## 🔌 API Integration

Ships get the same API server access as the mothership. Same middleware stack, same security, same response format. The only differences from lab-rats: no hot-reload (you're a grown-up now), and your URLs are under `/api/` instead of `/lab/`.

### Getting Started

```bash
# 1. Create your ship folder with api structure
mkdir -p ships/my-ship/api/handlers

# 2. Create your manifest
touch ships/my-ship/api/manifest.js

# 3. Create handlers
touch ships/my-ship/api/handlers/main.handlers.js

# 4. Start the server — routes auto-mount at /api/my-ship/...
```

### The Manifest

```js
// ships/my-ship/api/manifest.js
'use strict';

const { z } = require('zod');
const handlers = require('./handlers/main.handlers');

module.exports = {
  name: 'my-ship',
  version: '1.0.0',
  enabled: true,

  routes: [
    {
      method: 'GET',
      path: '/items',              // Becomes: /api/my-ship/items
      auth: 'authenticated',
      rateLimit: 'general',
      handler: handlers.listItems,
    },
    {
      method: 'POST',
      path: '/items',
      auth: 'authenticated',
      rateLimit: 'general',
      request: {
        body: z.object({
          title: z.string().min(1).max(200),
          description: z.string().max(2000).optional(),
        }),
      },
      handler: handlers.createItem,
    },
    {
      method: 'GET',
      path: '/items/:id',
      auth: 'authenticated',
      rateLimit: 'general',
      request: {
        params: z.object({ id: z.string().uuid() }),
      },
      handler: handlers.getItem,
    },
  ],
};
```

### Your Handlers

```js
// ships/my-ship/api/handlers/main.handlers.js
'use strict';

exports.listItems = async (ctx) => {
  const result = await ctx.db.query(
    'SELECT * FROM items WHERE user_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC',
    [ctx.user.id]
  );
  return { items: result.rows };
};

exports.createItem = async (ctx) => {
  const { title, description } = ctx.body;

  const result = await ctx.db.query(
    'INSERT INTO items (title, description, user_id) VALUES ($1, $2, $3) RETURNING *',
    [title, description || null, ctx.user.id]
  );

  ctx.log.info('Item created', { itemId: result.rows[0].id });
  return { _statusCode: 201, item: result.rows[0] };
};

exports.getItem = async (ctx) => {
  const result = await ctx.db.query(
    'SELECT * FROM items WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
    [ctx.params.id, ctx.user.id]
  );

  if (result.rows.length === 0) {
    const err = new Error('Item not found');
    err.statusCode = 404;
    throw err;
  }

  return { item: result.rows[0] };
};
```

### URL Prefix

All ship routes mount at **`/api/{ship-name}/`**:

| Manifest Path | Full URL |
|---------------|----------|
| `/items` | `GET /api/my-ship/items` |
| `/items` | `POST /api/my-ship/items` |
| `/items/:id` | `GET /api/my-ship/items/:id` |

### Ships vs Lab Rats

| Feature | Lab Rats | Ships |
|---------|----------|-------|
| URL prefix | `/lab/{name}/` | `/api/{name}/` |
| Hot reload | ✅ Yes (dev) | ❌ No |
| Rate limit default | `lab` (60/min) | `general` (120/min) |
| Expected stability | "LOL" | "Mostly works" |
| Server restart needed | No (dev) | Yes |

### What You Get For Free

Same as everyone else — the duct-tape server handles:
- Rate limiting, authentication, validation, audit logging, error handling, response formatting, database access, and scoped logging.

You just write business logic.

### Migrating from Lab Rats

```bash
# 1. Move the folder
mv lab-rats/my-experiment ships/my-experiment

# 2. That's it. Routes change from /lab/... to /api/...
# 3. Restart server. Celebrate. 🎉
```

## Deployment

Each project manages its own deployment. Check individual project READMEs for specifics.

---

*Part of the [ts-works](../README.md) monorepo — where side projects graduate into real websites.*