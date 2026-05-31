# 🧪 Lab Rats

> *"Wild ideas, half-baked prototypes, and code that said 'hold my beer'. Enter at your own risk."*

This is the experimentation zone. Nothing here is guaranteed to work, make sense, or follow best practices. That's the point.

## What Lives Here

- Proof-of-concept projects
- "What if I tried..." code
- Tech spikes and learning experiments
- Things that might become [ships](../ships/) someday (or might be quietly deleted at 2 AM)

## Structure

```
lab-rats/
├── experiment-echo/       ← Example: has API routes
│   └── api/
│       ├── manifest.js
│       └── handlers.js
├── weird-idea-that-worked/
├── weird-idea-that-didnt/
└── ...
```

## Rules of the Lab

1. **No judgment** — bad code is just code that hasn't found its purpose yet
2. **Document the "why"** — future-you won't remember what 3 AM you was thinking
3. **Break things freely** — that's literally what this folder is for
4. **Promote graduates** — if something works, move it to `ships/`

---

## 🔌 API Integration (a.k.a. "The Leash")

Lab rats get full access to the API server. Same security, same database, same auth — but with hot-reload and their own sandboxed URL namespace. Think of it as a playground with guardrails.

### Getting Started

```bash
# 1. Create your experiment folder
mkdir -p lab-rats/my-experiment/api

# 2. Create the manifest
touch lab-rats/my-experiment/api/manifest.js

# 3. Create your handlers
touch lab-rats/my-experiment/api/handlers.js

# 4. Start the server — your routes auto-mount
cd /path/to/ts-works
DB_PASSWORD='...' PORT=3001 node duct-tape/server/index.js
# Look for: "Manifest mounted" { name: 'my-experiment', prefix: '/lab/my-experiment' }
```

### The Manifest (Minimum Viable Experiment)

```js
// lab-rats/my-experiment/api/manifest.js
'use strict';

const { z } = require('zod');
const handlers = require('./handlers');

module.exports = {
  name: 'my-experiment',
  version: '0.1.0',
  enabled: true,    // Flip to false when your experiment catches fire

  routes: [
    {
      method: 'GET',
      path: '/test',            // Becomes: /lab/my-experiment/test
      auth: 'public',          // No login needed
      rateLimit: 'lab',        // 60 req/min (generous but not infinite)
      handler: handlers.test,
    },
    {
      method: 'POST',
      path: '/analyze',
      auth: 'authenticated',   // Requires login
      rateLimit: 'lab',
      request: {
        body: z.object({
          data: z.array(z.number()).min(1),
        }),
      },
      handler: handlers.analyze,
    },
  ],
};
```

### Your Handlers

```js
// lab-rats/my-experiment/api/handlers.js
'use strict';

exports.test = async (ctx) => {
  // You get the same ctx as everyone else
  return { alive: true, experiment: 'my-experiment' };
};

exports.analyze = async (ctx) => {
  const { data } = ctx.body;  // Already validated by Zod

  // Full database access
  await ctx.db.query(
    'INSERT INTO some_experiment_table (data, user_id) VALUES ($1, $2)',
    [JSON.stringify(data), ctx.user.id]
  );

  // Scoped logging
  ctx.log.info('Analysis complete', { dataPoints: data.length });

  return { mean: data.reduce((a, b) => a + b, 0) / data.length };
};
```

### URL Prefix

All lab-rat routes mount at **`/lab/{experiment-name}/`**:

| Manifest Path | Full URL |
|---------------|----------|
| `/test` | `GET /lab/my-experiment/test` |
| `/analyze` | `POST /lab/my-experiment/analyze` |

### Hot Reload 🔥

In development, the server watches `lab-rats/` for changes. Edit a handler, save it, hit the endpoint — no restart needed. Your experiment picks up changes in real-time.

```
// You'll see this in the console:
🔄 Lab-rat file changed — reloading
```

> Ships and mothership don't get this luxury. They require a full server restart. Consider it motivation to graduate.

### What You Get For Free

- ✅ Rate limiting (lab tier: 60 req/min)
- ✅ Authentication (JWT + cookies)
- ✅ Request validation (Zod schemas)
- ✅ Audit logging (mutating requests tracked)
- ✅ Error handling (throw errors, they get formatted)
- ✅ Response envelope (consistent `{ success, data, meta }`)
- ✅ Database access (`ctx.db`)
- ✅ Scoped logging (`ctx.log`)
- ✅ Hot reload (dev only)

### What You DON'T Do

- ❌ Import Express
- ❌ Call `req` or `res` directly
- ❌ Configure middleware
- ❌ Set up CORS or Helmet
- ❌ Format error responses

### Graduating to Ships

When your experiment is ready for production:

1. Move the folder from `lab-rats/` to `ships/`
2. Update the manifest `name` if needed
3. Routes change from `/lab/{name}/...` to `/api/{name}/...`
4. WS channels change from `ws://host/ws/lab/{name}/...` to `ws://host/ws/{name}/...`
5. You lose hot-reload but gain credibility
6. Database migrations stay applied under `source=lab-rats`; new ones go in `ships/{name}/db/migrations/postgres/`

---

## 🔌 WebSocket Channels

Lab-rats get full WebSocket support with hot-reload. Declare channels alongside routes and experiment with real-time features.

### Adding Channels

```js
// lab-rats/my-experiment/api/manifest.js
const wsHandlers = require('./ws-handlers');

module.exports = {
  name: 'my-experiment',
  version: '0.1.0',
  enabled: true,

  routes: [ /* REST routes */ ],

  channels: [
    {
      path: '/stream',               // ws://host/ws/lab/my-experiment/stream
      auth: 'authenticated',
      rateLimit: 'lab',              // 60 messages/min
      handler: {
        onConnect: wsHandlers.onConnect,
        onMessage: wsHandlers.onMessage,
        onClose: wsHandlers.onClose,
      },
    },
    {
      path: '/public-feed',
      auth: 'public',                // No auth needed
      rateLimit: 'lab',
      handler: {
        onConnect: wsHandlers.feedConnect,
        onMessage: wsHandlers.feedMessage,
      },
    },
  ],
};
```

### WebSocket URL

Lab-rat WS channels mount at: **`ws://host/ws/lab/{experiment-name}/{path}`**

| Channel Path | Full WebSocket URL |
|---|---|
| `/stream` | `ws://host/ws/lab/my-experiment/stream` |
| `/public-feed` | `ws://host/ws/lab/my-experiment/public-feed` |

### Handler Example

```js
// lab-rats/my-experiment/api/ws-handlers.js
'use strict';

exports.onConnect = async (ctx) => {
  ctx.log.info('Experiment client connected');
  ctx.ws.send({ type: 'hello', payload: { experiment: 'my-experiment' } });
};

exports.onMessage = async (ctx, message) => {
  // Echo back for testing
  ctx.ws.send({ type: 'echo', payload: message });
};

exports.onClose = async (ctx, code, reason) => {
  ctx.log.info({ code }, 'Client left the experiment');
};
```

### Hot Reload 🔥

WebSocket handlers in lab-rats are hot-reloaded too. When you edit a handler file:
1. Existing connections receive a close with code `1012` (Service Restart)
2. New connections use the updated handlers
3. No server restart needed

### Browser Client

```js
const ws = new WebSocket('ws://localhost:3000/ws/lab/my-experiment/stream?token=YOUR_JWT');
ws.onmessage = (e) => console.log(JSON.parse(e.data));
ws.send(JSON.stringify({ type: 'ping' }));
```

See the [server WebSocket docs](../duct-tape/server/README.md#-websocket-support) for the full `ctx` API.

---

## 🗄️ Database Migrations

Lab-rats can have their own database migrations for experiment-specific tables.

### Directory Structure

```
lab-rats/
└── my-experiment/
    ├── api/
    │   └── ...
    └── db/
        └── migrations/
            └── postgres/
                ├── V001__create_experiment_table.sql
                └── V001__create_experiment_table.down.sql
```

### Creating a Migration

```bash
cd duct-tape/db
node migrator.js create "create experiment table" --source=lab-rats --name=my-experiment
```

### Running Migrations

```bash
# Apply all pending (all sources, in execution order)
DB_PASSWORD='...' node duct-tape/db/migrator.js up

# Apply only my-experiment migrations
DB_PASSWORD='...' node duct-tape/db/migrator.js up --source=lab-rats --name=my-experiment

# Rollback last migration
DB_PASSWORD='...' node duct-tape/db/migrator.js down --source=lab-rats --name=my-experiment

# Check status for all lab-rats
DB_PASSWORD='...' node duct-tape/db/migrator.js status --source=lab-rats
```

### Execution Order

Lab-rat migrations run **last** — after baseline, mothership, and ships. Lab-rats are processed alphabetically. Each experiment has its own independent version sequence.

### What Happens on Graduation?

When you move a lab-rat to `ships/`:
- Applied migrations remain in the DB under `source=lab-rats, source_name=my-experiment`
- The migrator won't try to re-apply them
- New migrations should be created under `ships/{name}/db/migrations/postgres/`
- The migrator will show a "graduated from lab-rats" notice when running ship migrations

### Cleanup (Optional)

If you want to drop experiment tables after deleting a lab-rat:

```bash
# Rollback all migrations for the deleted experiment
DB_PASSWORD='...' node duct-tape/db/migrator.js down --source=lab-rats --name=my-experiment --target=0
```

Without this, the migrator's `status` command will flag them as orphaned migrations.

---

## Survival Rate

Most experiments here will never see production. That's not failure — that's science. 🔬

---

*Part of the [ts-works](../README.md) monorepo — where bad ideas come to be tested and occasionally proven right.*