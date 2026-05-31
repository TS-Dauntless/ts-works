# 🏗️ The Server (a.k.a. "Duct Tape That Actually Holds")

> *"One server to rule them all, one server to find them, one server to bring them all and in the middleware bind them."*

The ts-works API server lives here. It's the single secured Express instance that every website (mothership, ships, and lab-rats) plugs into. You don't build your own server. You don't configure CORS. You don't think about rate limiting. You write a manifest, hand it over, and the duct-tape handles the rest.

## Architecture at a Glance

```
              ┌─────────────────────────────────────────────────────────┐
              │                     duct-tape/server                     │
              │                                                         │
  Request →   │  [Helmet] → [CORS] → [Rate Limit] → [Auth] → [Validate] │
              │                          ↓                              │
              │              ┌───────────┼───────────┐                  │
              │              ↓           ↓           ↓                  │
              │         /api/baseline  /api/*    /lab/*                  │
              │         (auth+users)  (manifests) (manifests)            │
              │              ↓           ↓           ↓                  │
              │         [Handler]    [Handler]   [Handler]               │
              │              ↓           ↓           ↓                  │
              │         ← Response Envelope (standard JSON format) ←    │
              └─────────────────────────────────────────────────────────┘
```

## How It Works

You don't touch Express. You don't import `req` or `res`. You declare a **manifest** — a plain JS object that describes your routes — and the server does everything else:

1. **Rate limiting** — per-tier sliding window (auth, general, lab)
2. **Authentication** — JWT verification + cookie fallback  
3. **Validation** — Zod schemas for body/params/query (declared in your manifest)
4. **Audit logging** — automatic INSERT into `audit_logs` for mutating requests
5. **Error handling** — catches throws, formats them, never leaks stack traces in prod
6. **Response envelope** — every response wrapped in `{ success, data, meta }`

Your handler receives a clean **context object** (`ctx`) and returns a plain object. That's it.

## The ctx Object

Every handler gets this:

```js
async function myHandler(ctx) {
  ctx.params    // URL params (validated if schema provided)
  ctx.query     // Query string (validated if schema provided)
  ctx.body      // Request body (validated if schema provided)
  ctx.user      // { id, email, username, roles, website } or null
  ctx.headers   // Request headers
  ctx.ip        // Client IP
  ctx.website   // Origin website (from JWT)
  ctx.requestId // Unique request ID (UUIDv4)
  ctx.db        // DatabaseClient instance (query, transaction)
  ctx.log       // Scoped Pino logger (info, warn, error, debug)
}
```

## Quick Start

```bash
# From the monorepo root
cd /path/to/ts-works

# Install everything
npm install

# Start the server (development mode)
DB_PASSWORD='your-db-password' PORT=3001 node duct-tape/server/index.js

# Or use the npm script
cd duct-tape/server && npm run dev
```

## Baseline Endpoints (Built-In)

These are the core auth and user management routes. They exist before any manifests load:

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/api/baseline/auth/signup` | public | Create account, get tokens |
| `POST` | `/api/baseline/auth/login` | public | Authenticate, get tokens |
| `POST` | `/api/baseline/auth/refresh` | public | Exchange refresh → access token |
| `POST` | `/api/baseline/auth/logout` | authenticated | Invalidate session |
| `GET` | `/api/baseline/users/me` | authenticated | Get own profile |
| `PATCH` | `/api/baseline/users/me` | authenticated | Update own profile |
| `GET` | `/api/baseline/users/:id` | admin | Get any user (admin only) |
| `GET` | `/health` | none | Server health check |

## Writing a Manifest

A manifest is a JS module that exports route declarations. Here's the minimum viable manifest:

```js
// your-project/api/manifest.js
'use strict';

const { z } = require('zod');
const handlers = require('./handlers');

module.exports = {
  name: 'my-project',        // Unique name
  version: '1.0.0',          // Semver
  enabled: true,             // Set false to disable without deleting

  routes: [
    {
      method: 'GET',              // GET, POST, PUT, PATCH, DELETE
      path: '/hello',            // Relative to your mount prefix
      auth: 'public',            // 'public' | 'authenticated' | 'admin'
      rateLimit: 'general',      // 'general' | 'auth' | 'lab' | custom tier
      handler: handlers.hello,   // async (ctx) => { ... }
    },
    {
      method: 'POST',
      path: '/widgets',
      auth: 'authenticated',
      rateLimit: 'general',
      request: {                 // Optional: Zod validation schemas
        body: z.object({
          name: z.string().min(1).max(100),
          color: z.enum(['red', 'blue', 'green']),
        }),
      },
      handler: handlers.createWidget,
    },
  ],
};
```

## Writing Handlers

```js
// your-project/api/handlers.js
'use strict';

exports.hello = async (ctx) => {
  // Return any object — it gets wrapped in the response envelope
  return { message: 'Hello, world!', requestedBy: ctx.user?.username };
};

exports.createWidget = async (ctx) => {
  // ctx.body is already validated by Zod at this point
  const { name, color } = ctx.body;

  const result = await ctx.db.query(
    'INSERT INTO widgets (name, color, created_by) VALUES ($1, $2, $3) RETURNING *',
    [name, color, ctx.user.id]
  );

  ctx.log.info('Widget created', { widgetId: result.rows[0].id });

  // Set custom status code with _statusCode
  return { _statusCode: 201, widget: result.rows[0] };
};
```

## Where Manifests Get Mounted

| Source | Manifest Location | URL Prefix |
|--------|-------------------|------------|
| Mothership | `mothership/api/manifest.js` | `/api/mothership/...` |
| Ships | `ships/{name}/api/manifest.js` | `/api/{name}/...` |
| Lab Rats | `lab-rats/{name}/api/manifest.js` | `/lab/{name}/...` |

## Response Format

Every response follows this envelope:

```json
// Success (200)
{
  "success": true,
  "data": { "user": { "id": "...", "email": "..." } },
  "meta": { "timestamp": "2026-05-31T...", "requestId": "uuid" }
}

// Error (4xx/5xx)
{
  "success": false,
  "error": { "message": "Something went wrong", "statusCode": 400 },
  "meta": { "timestamp": "2026-05-31T..." }
}

// Validation Error (400)
{
  "success": false,
  "error": {
    "message": "Validation failed",
    "statusCode": 400,
    "fields": [{ "location": "body", "path": "email", "message": "Invalid email", "code": "invalid_string" }]
  },
  "meta": { "timestamp": "..." }
}
```

## Throwing Errors

Don't call `res.status(...)`. Throw an error with a `statusCode`:

```js
exports.getWidget = async (ctx) => {
  const widget = await findWidget(ctx.params.id);

  if (!widget) {
    const err = new Error('Widget not found');
    err.statusCode = 404;
    throw err;
  }

  return { widget };
};
```

## Authentication Levels

| Level | Who can access | JWT required? |
|-------|---------------|---------------|
| `'public'` | Everyone, including unauthenticated | No |
| `'authenticated'` | Any logged-in user | Yes |
| `'admin'` | Users with `admin` role | Yes + role check |

## Rate Limit Tiers

| Tier | Window | Max Requests | Use for |
|------|--------|--------------|---------|
| `general` | 60s | 120 | Most endpoints |
| `auth` | 60s | 10 | Login/signup/reset |
| `lab` | 60s | 60 | Lab-rat experiments |
| `password_reset` | 1hr | 5 | Password reset requests |
| `email_verification` | 1hr | 5 | Email verification |
| `file_upload` | 60s | 20 | File uploads |

## Hot Reload (Lab Rats Only)

In development, lab-rat files are watched via chokidar. Edit a handler, save, hit the endpoint again — no restart needed. Ships and mothership require a server restart.

---

## 🔌 WebSocket Support

The server supports WebSocket connections using the same manifest-based pattern as REST. Declare `channels` in your manifest alongside `routes`, and the server handles upgrade authentication, connection management, heartbeat, rate limiting, and rooms/pub-sub.

### WebSocket Architecture

```
              ┌─────────────────────────────────────────────────────┐
              │                   HTTP Server                        │
              │                                                     │
  ws://host → │  [Upgrade] → [Auth (JWT)] → [ws-builder routing]   │
              │                      ↓                              │
              │          ┌───────────┼───────────┐                  │
              │          ↓           ↓           ↓                  │
              │     /ws/baseline  /ws/*      /ws/lab/*               │
              │                      ↓                              │
              │    onConnect → onMessage → onClose                   │
              │          ↓                                          │
              │    [WsManager: heartbeat, rooms, broadcast]          │
              └─────────────────────────────────────────────────────┘
```

### Declaring WebSocket Channels

Add a `channels` array to any manifest:

```js
// your-project/api/manifest.js
module.exports = {
  name: 'my-project',
  version: '1.0.0',
  enabled: true,

  routes: [ /* existing REST routes */ ],

  channels: [
    {
      path: '/updates',              // WS URL: ws://host/ws/{name}/updates
      auth: 'authenticated',         // 'public' | 'authenticated' | 'admin'
      rateLimit: 'general',          // Messages per window (same tiers as REST)
      handler: {
        onConnect: handlers.wsConnect,   // (ctx) => void
        onMessage: handlers.wsMessage,   // (ctx, message) => void
        onClose: handlers.wsClose,       // (ctx, code, reason) => void
      },
    },
  ],
};
```

### WebSocket URL Prefixes

| Source | WS URL Pattern |
|--------|----------------|
| Baseline | `ws://host/ws/baseline/{path}` |
| Mothership | `ws://host/ws/mothership/{path}` |
| Ships | `ws://host/ws/{ship-name}/{path}` |
| Lab Rats | `ws://host/ws/lab/{rat-name}/{path}` |

### The WebSocket ctx Object

Handlers get a context object that mirrors the REST pattern:

```js
exports.wsConnect = async (ctx) => {
  ctx.connectionId  // Unique connection ID
  ctx.user          // { id, email, username, roles } or null (if public)
  ctx.ip            // Client IP
  ctx.headers       // Upgrade request headers
  ctx.ws            // WebSocket methods
  ctx.ws.send(data) // Send to this client (auto JSON.stringify)
  ctx.ws.close()    // Close this connection
  ctx.room          // Room/pub-sub utilities
  ctx.room.join(name)              // Join a room
  ctx.room.leave(name)             // Leave a room
  ctx.room.broadcast(name, data)   // Send to all in room (except self)
  ctx.room.size(name)              // Get room member count
  ctx.db            // DatabaseClient instance
  ctx.log           // Scoped Pino logger
};
```

### Writing WebSocket Handlers

```js
// your-project/api/ws-handlers.js
'use strict';

exports.wsConnect = async (ctx) => {
  ctx.log.info('Client connected');
  ctx.room.join(`user:${ctx.user.id}`);
  ctx.ws.send({ type: 'welcome', payload: { connectionId: ctx.connectionId } });
};

exports.wsMessage = async (ctx, message) => {
  // message is auto-parsed from JSON if valid, otherwise raw string
  switch (message.type) {
    case 'ping':
      ctx.ws.send({ type: 'pong', payload: { time: Date.now() } });
      break;

    case 'join-room':
      ctx.room.join(message.payload.room);
      ctx.ws.send({ type: 'joined', payload: { room: message.payload.room } });
      break;

    case 'broadcast':
      ctx.room.broadcast(message.payload.room, {
        type: 'message',
        payload: { from: ctx.user.username, text: message.payload.text },
      });
      break;

    default:
      ctx.ws.send({ type: 'error', payload: { message: 'Unknown message type' } });
  }
};

exports.wsClose = async (ctx, code, reason) => {
  ctx.log.info({ code, reason }, 'Client disconnected');
};
```

### Authentication for WebSocket

Since browsers can't send custom headers on WebSocket connections, auth tokens are accepted from:

1. **Query string** (recommended for browser clients): `ws://host/ws/path?token=JWT`
2. **Cookie** (automatic if using same domain): session cookie is read from upgrade request
3. **Sec-WebSocket-Protocol header** (fallback): send as `auth_YOUR_JWT_TOKEN`

```js
// Browser client example
const ws = new WebSocket(`ws://localhost:3000/ws/my-ship/updates?token=${accessToken}`);

ws.onopen = () => console.log('Connected');
ws.onmessage = (e) => console.log('Got:', JSON.parse(e.data));
ws.send(JSON.stringify({ type: 'ping' }));
```

### Message Format Convention

Messages should follow this envelope:

```json
// Client → Server
{ "type": "action-name", "payload": { ... } }

// Server → Client
{ "type": "response-type", "payload": { ... } }

// Error
{ "type": "error", "payload": { "message": "Rate limit exceeded" } }
```

### Rate Limiting (Messages)

WebSocket messages are rate-limited per connection using the same tier system as REST:
- `general`: 120 messages per 60s
- `lab`: 60 messages per 60s
- `auth`: 10 messages per 60s

When exceeded, the client receives an error message (connection stays open).

### Heartbeat

The server pings all connections every 30 seconds. Connections that don't respond with a pong are terminated. This is automatic — no handler code needed.

### Health Check

The `/health` endpoint includes WebSocket stats:

```json
{
  "status": "ok",
  "ws": { "connections": 5, "rooms": 2, "channels": 3, "roomDetails": { "chat:general": 3 } }
}
```

---

## Logging

Every handler gets `ctx.log` — a scoped Pino logger that includes:
- Source (e.g., `lab:experiment-echo`)
- IP, method, endpoint
- Request ID

```js
ctx.log.info('Something happened', { customData: 42 });
ctx.log.warn('This might be bad');
ctx.log.error('This is definitely bad', { err });
```

Logs write to `logs/server_YYYY-MM-DD.log` (JSON) and console (pretty-printed in dev).

## Database Access

`ctx.db` is a `DatabaseClient` instance:

```js
// Simple query
const result = await ctx.db.query('SELECT * FROM users WHERE id = $1', [userId]);

// Transaction
const newUser = await ctx.db.transaction(async (client) => {
  const user = await client.query('INSERT INTO users ... RETURNING *', [...]);
  await client.query('INSERT INTO user_profiles ...', [...]);
  return user.rows[0];
});
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 3000 | Server port |
| `NODE_ENV` | development | Environment |
| `DB_HOST` | localhost | PostgreSQL host |
| `DB_PORT` | 5432 | PostgreSQL port |
| `DB_NAME` | ts_works | Database name |
| `DB_USER` | ts_works_admin | Database user |
| `DB_PASSWORD` | — | Database password (required) |
| `JWT_ACCESS_SECRET` | dev-* | JWT signing secret (must change in prod) |
| `JWT_REFRESH_SECRET` | dev-* | Refresh token secret (must change in prod) |
| `COOKIE_SECRET` | dev-* | Cookie signing secret (must change in prod) |
| `CORS_ORIGINS` | localhost:3000,localhost:5173 | Comma-separated allowed origins |
| `TRUST_PROXY` | false | Set true behind nginx/LB |

## File Structure

```
duct-tape/server/
├── index.js              # Entry point + graceful shutdown + WS upgrade
├── app.js                # Express factory + manifest mounting + WS channel registration
├── config.js             # Centralized config with prod validation
├── baseline/             # Core auth + user routes
│   ├── manifest.js
│   ├── schemas.js
│   ├── auth.handlers.js
│   └── users.handlers.js
├── loader/               # Manifest discovery + route/WS building
│   ├── manifest-loader.js
│   ├── route-builder.js
│   └── ws-builder.js     # WebSocket channel registration + upgrade routing
├── middleware/           # Security middleware stack
│   ├── auth.js
│   ├── audit.js
│   ├── cors.js
│   ├── error-handler.js
│   ├── helmet.js
│   ├── rate-limiter.js
│   ├── validate.js
│   └── ws-auth.js        # WebSocket upgrade authentication
├── utils/                # Shared utilities
│   ├── db.js
│   ├── logger.js
│   ├── response.js
│   └── ws-manager.js     # Connection registry, heartbeat, rooms
└── scripts/              # Maintenance scripts
    └── archive-server-logs.js
```

## Testing

The server has a comprehensive blackbox test suite at `tests/server.test.js` (58 tests). Zero external dependencies — just Node.js native `fetch`.

```bash
# 1. Start the server
DB_PASSWORD='...' PORT=3001 node duct-tape/server/index.js &

# 2. Run the tests
node tests/server.test.js
# Or:
npm test
```

### What's Tested

| Category | Tests | Covers |
|----------|-------|--------|
| Server Health | 5 | `/health`, request IDs, 404 handling |
| Security Headers | 4 | Helmet, HSTS, CSP, X-Powered-By removal |
| Signup | 5 | Valid signup, duplicates, validation, multi-website |
| Login | 5 | Valid login, wrong password, non-existent user, validation |
| Token Refresh | 4 | Valid refresh, invalid/expired tokens, wrong type |
| Users (GET) | 4 | Profile retrieval, auth enforcement |
| Users (PATCH) | 4 | Profile updates, validation, auth |
| Admin | 3 | Role-based access control (403 for non-admin) |
| Logout | 2 | Authenticated logout, auth enforcement |
| Manifests | 8 | Mothership + lab-rat endpoint integration |
| Response Format | 3 | Envelope structure consistency |
| Error Handling | 5 | Malformed JSON, wrong content-type, CORS, long URLs |
| S3 Archival | 2 | Dry-run validation of both archival scripts |
| Rate Limiting | 4 | Headers, tier enforcement, 429 response |

### Environment Variables for Tests

| Variable | Default | Description |
|----------|---------|-------------|
| `TEST_BASE_URL` | `http://localhost:3001` | Server URL to test against |

### Rate Limit Budget

The auth tier allows 10 requests per minute per IP. The test suite is designed to use exactly 10 auth-tier requests (5 signup + 5 login), so it must run against a freshly started server or after the 60-second window resets.

---

*"You focus on what your endpoint does. We focus on making sure nobody exploits it."*
