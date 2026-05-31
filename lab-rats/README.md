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
4. You lose hot-reload but gain credibility

## Survival Rate

Most experiments here will never see production. That's not failure — that's science. 🔬

---

*Part of the [ts-works](../README.md) monorepo — where bad ideas come to be tested and occasionally proven right.*