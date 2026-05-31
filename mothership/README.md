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

*Part of the [ts-works](../README.md) monorepo — the sun at the center of the solar system.*

*Part of the [ts-works](../README.md) monorepo — where side projects come to live.*