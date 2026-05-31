# 🌍 Mothership

> *"The front door. If our websites were a solar system, this is the sun. Everything orbits here."*

This is the main landing page for [tsworks.in](https://tsworks.in) — the digital lobby where visitors figure out what this whole operation is about.

## What's Inside

```
mothership/
├── serve/
│   └── index.html        ← The one HTML file to rule them all
└── api/
    ├── manifest.js       ← Route declarations (the server reads this)
    └── handlers/
        └── health.handlers.js
```

## Running Locally

Open `serve/index.html` in a browser. That's it. No build step. No webpack. No existential crisis.

```bash
# Or if you're fancy:
cd mothership/serve && npx serve .
```

## Tech

- Plain HTML + Tailwind CSS (via CDN)
- Zero frontend dependencies (we live dangerously simple)
- API routes served by the [duct-tape server](../duct-tape/server/README.md)

---

## 🔌 API Integration

The mothership has server-side routes that plug into the shared API server. No Express setup needed — just a manifest and handlers.

### How It Works

1. Create `api/manifest.js` with your route declarations
2. Create handler files in `api/handlers/`
3. Start the server from the monorepo root — your routes auto-mount at `/api/mothership/...`

### Your Manifest

```js
// mothership/api/manifest.js
'use strict';

const { z } = require('zod');
const handlers = require('./handlers/my.handlers');

module.exports = {
  name: 'mothership',
  version: '1.0.0',
  enabled: true,

  routes: [
    {
      method: 'GET',
      path: '/dashboard',          // Becomes: /api/mothership/dashboard
      auth: 'authenticated',
      rateLimit: 'general',
      handler: handlers.dashboard,
    },
  ],
};
```

### Your Handlers

```js
// mothership/api/handlers/my.handlers.js
'use strict';

exports.dashboard = async (ctx) => {
  // ctx.user is guaranteed to exist (auth: 'authenticated')
  const stats = await ctx.db.query(
    'SELECT COUNT(*) as total FROM some_table WHERE user_id = $1',
    [ctx.user.id]
  );
  return { total: parseInt(stats.rows[0].total) };
};
```

### URL Prefix

All mothership routes mount at **`/api/mothership/`**:

| Manifest Path | Full URL |
|---------------|----------|
| `/status` | `GET /api/mothership/status` |
| `/me` | `GET /api/mothership/me` |
| `/dashboard` | `GET /api/mothership/dashboard` |

### What You DON'T Do

- ❌ Import Express
- ❌ Configure middleware
- ❌ Handle CORS/auth/validation yourself
- ❌ Format response envelopes
- ❌ Worry about rate limiting

The [duct-tape server](../duct-tape/server/README.md) handles all of that. You just write the business logic.

---

## 🗄️ Database Migrations

The mothership has its own migration directory for database schema changes specific to mothership functionality.

### Directory Structure

```
mothership/
└── db/
    └── migrations/
        └── postgres/
            ├── V001__description.sql
            └── V001__description.down.sql
```

### Creating a Migration

```bash
cd duct-tape/db
node migrator.js create "add dashboard stats" --source=mothership --name=mothership
```

This creates:
- `mothership/db/migrations/postgres/V001__add_dashboard_stats.sql` (up)
- `mothership/db/migrations/postgres/V001__add_dashboard_stats.down.sql` (down)

### Running Migrations

```bash
# Apply all pending (all sources, in execution order)
DB_PASSWORD='...' node duct-tape/db/migrator.js up

# Apply only mothership migrations
DB_PASSWORD='...' node duct-tape/db/migrator.js up --source=mothership --name=mothership

# Rollback last mothership migration
DB_PASSWORD='...' node duct-tape/db/migrator.js down --source=mothership --name=mothership

# Check status
DB_PASSWORD='...' node duct-tape/db/migrator.js status --source=mothership
```

### Execution Order

Mothership migrations run **after** baseline (core schema) and **before** ships/lab-rats. This means mothership can depend on core tables but not on any ship or lab-rat tables.

---

## 🔌 WebSocket Channels

The mothership can declare WebSocket channels alongside REST routes in its manifest.

### Adding Channels to the Manifest

```js
// mothership/api/manifest.js
const wsHandlers = require('./handlers/ws.handlers');

module.exports = {
  name: 'mothership',
  version: '1.0.0',
  enabled: true,

  routes: [ /* existing REST routes */ ],

  channels: [
    {
      path: '/notifications',       // ws://host/ws/mothership/notifications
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

All mothership WS channels are accessible at: **`ws://host/ws/mothership/{path}`**

| Channel Path | Full WebSocket URL |
|---|---|
| `/notifications` | `ws://host/ws/mothership/notifications` |
| `/live` | `ws://host/ws/mothership/live` |

### Handler Example

```js
// mothership/api/handlers/ws.handlers.js
'use strict';

exports.onConnect = async (ctx) => {
  ctx.room.join(`user:${ctx.user.id}`);
  ctx.ws.send({ type: 'connected', payload: { userId: ctx.user.id } });
};

exports.onMessage = async (ctx, message) => {
  // message is auto-parsed JSON or raw string
  ctx.log.info({ type: message.type }, 'WS message received');
};

exports.onClose = async (ctx, code, reason) => {
  ctx.log.info({ code }, 'WS disconnected');
};
```

See the [server WebSocket docs](../duct-tape/server/README.md#-websocket-support) for the full `ctx` API (rooms, broadcast, rate limiting, auth).

---

*Part of the [ts-works](../README.md) monorepo — the sun at the center of the solar system.*

*Part of the [ts-works](../README.md) monorepo — where side projects come to live.*