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
| REST URL prefix | `/lab/{name}/` | `/api/{name}/` |
| WS URL prefix | `/ws/lab/{name}/` | `/ws/{name}/` |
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

> **Database migrations**: If your lab-rat had migrations in `lab-rats/{name}/db/migrations/postgres/`, they stay applied in the DB under `source=lab-rats`. New migrations go in `ships/{name}/db/migrations/postgres/` and are tracked under `source=ships`. The migrator detects this graduation automatically.

---

## � WebSocket Channels

Ships can declare real-time WebSocket channels alongside REST routes.

### Adding Channels

```js
// ships/my-ship/api/manifest.js
const wsHandlers = require('./handlers/ws.handlers');

module.exports = {
  name: 'my-ship',
  version: '1.0.0',
  enabled: true,

  routes: [ /* REST routes */ ],

  channels: [
    {
      path: '/live',                 // ws://host/ws/my-ship/live
      auth: 'authenticated',
      rateLimit: 'general',
      handler: {
        onConnect: wsHandlers.onConnect,
        onMessage: wsHandlers.onMessage,
        onClose: wsHandlers.onClose,
      },
    },
  ],
};
```

### WebSocket URL

Ship WS channels mount at: **`ws://host/ws/{ship-name}/{path}`**

### Handler Example

```js
// ships/my-ship/api/handlers/ws.handlers.js
'use strict';

exports.onConnect = async (ctx) => {
  ctx.log.info('Client connected to ship');
  ctx.room.join('ship:my-ship:lobby');
  ctx.ws.send({ type: 'welcome', payload: { ship: 'my-ship' } });
};

exports.onMessage = async (ctx, message) => {
  if (message.type === 'chat') {
    ctx.room.broadcast('ship:my-ship:lobby', {
      type: 'chat',
      payload: { from: ctx.user.username, text: message.payload.text },
    });
  }
};

exports.onClose = async (ctx, code, reason) => {
  ctx.log.info({ code }, 'Client disconnected');
};
```

### What You Get (same as REST)

- ✅ JWT auth on upgrade (query string, cookie, or protocol header)
- ✅ Rate limiting per connection (message flooding protection)
- ✅ Heartbeat (dead connections auto-cleaned every 30s)
- ✅ Rooms/pub-sub (`ctx.room.join`, `ctx.room.broadcast`)
- ✅ Scoped logging (`ctx.log`)
- ✅ Database access (`ctx.db`)

See the [server WebSocket docs](../duct-tape/server/README.md#-websocket-support) for the full API.

---

## �🗄️ Database Migrations

Each ship can have its own database migrations, independent from the core schema and other ships.

### Directory Structure

```
ships/
└── my-ship/
    ├── api/
    │   └── ...
    └── db/
        └── migrations/
            └── postgres/
                ├── V001__create_items_table.sql
                ├── V001__create_items_table.down.sql
                ├── V002__add_item_tags.sql
                └── V002__add_item_tags.down.sql
```

### Creating a Migration

```bash
cd duct-tape/db
node migrator.js create "create items table" --source=ships --name=my-ship
```

### Running Migrations

```bash
# Apply all pending (all sources, in execution order)
DB_PASSWORD='...' node duct-tape/db/migrator.js up

# Apply only my-ship migrations
DB_PASSWORD='...' node duct-tape/db/migrator.js up --source=ships --name=my-ship

# Rollback last migration for my-ship
DB_PASSWORD='...' node duct-tape/db/migrator.js down --source=ships --name=my-ship

# Rollback to specific version
DB_PASSWORD='...' node duct-tape/db/migrator.js down --source=ships --name=my-ship --target=1

# Check status for all ships
DB_PASSWORD='...' node duct-tape/db/migrator.js status --source=ships
```

### Execution Order

Ship migrations run **after** baseline + mothership and **before** lab-rats. Ships are processed alphabetically. Each ship has its own independent version sequence (V001, V002, ...).

### Graduation Detection

When running migrations for a ship, the migrator automatically checks:
1. Does a `lab-rats/{ship-name}/` folder exist? → Shows "graduated from lab-rats" notice
2. Does `lab-rats/{ship-name}` have applied migrations in the DB? → Same notice
3. Neither exists? → Shows orphan warning (ship never went through lab-rats)

This is informational only — it doesn't block migration execution.

---

## Deployment

Each project manages its own deployment. Check individual project READMEs for specifics.

---

*Part of the [ts-works](../README.md) monorepo — where side projects graduate into real websites.*