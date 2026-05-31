'use strict';

/**
 * WebSocket test suite for ts-works server.
 * Tests: connection lifecycle, auth, echo, rooms, rate limiting, error handling.
 *
 * Usage: node tests/ws.test.js
 * Requires: Server running on PORT (default 3001)
 *
 * Zero external dependencies — uses native WebSocket (Node 22+).
 */

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3001';
const WS_URL = BASE_URL.replace('http', 'ws');

// === Test Framework (zero deps) ===

let passed = 0;
let failed = 0;
let skipped = 0;
const failures = [];
const startTime = Date.now();

function section(name) {
  console.log(`\n${'═'.repeat(60)}`);
  console.log(`  ${name}`);
  console.log(`${'═'.repeat(60)}`);
}

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✅ ${name}`);
  } catch (err) {
    failed++;
    const msg = err.message || String(err);
    failures.push({ name, msg });
    console.log(`  ❌ ${name}`);
    console.log(`     → ${msg}`);
  }
}

function skip(name, reason) {
  skipped++;
  console.log(`  ⏭️  ${name} (${reason})`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message || 'Assertion failed');
}

function assertEqual(actual, expected, label = '') {
  if (actual !== expected) {
    throw new Error(`${label} Expected: ${JSON.stringify(expected)}, Got: ${JSON.stringify(actual)}`);
  }
}

// === WebSocket Helpers ===

/**
 * Connect to a WebSocket channel and return a helper with send/receive/close.
 */
function wsConnect(path, options = {}) {
  return new Promise((resolve, reject) => {
    const url = `${WS_URL}${path}`;
    const fullUrl = options.token ? `${url}?token=${options.token}` : url;
    const protocols = options.protocols || undefined;

    let ws;
    try {
      ws = new WebSocket(fullUrl, protocols);
    } catch (err) {
      reject(new Error(`WebSocket constructor failed: ${err.message}`));
      return;
    }

    const messages = [];
    const waiters = []; // Pending recv() resolvers
    let closed = false;
    let closeCode = null;
    let closeReason = '';

    const timeout = setTimeout(() => {
      ws.close();
      reject(new Error(`WebSocket connection timeout to ${path}`));
    }, 5000);

    // Single message listener — pushes to buffer or resolves a waiter
    ws.addEventListener('message', (event) => {
      let data;
      try { data = JSON.parse(event.data); } catch { data = event.data; }
      if (waiters.length > 0) {
        const waiter = waiters.shift();
        clearTimeout(waiter.timer);
        waiter.resolve(data);
      } else {
        messages.push(data);
      }
    });

    ws.addEventListener('close', (event) => {
      closed = true;
      closeCode = event.code;
      closeReason = event.reason;
    });

    ws.addEventListener('error', (err) => {
      clearTimeout(timeout);
      reject(new Error(`WebSocket error connecting to ${path}: ${err.message || 'unknown'}`));
    });

    ws.addEventListener('open', () => {
      clearTimeout(timeout);
      resolve({
        ws,
        messages,
        send(data) {
          const payload = typeof data === 'string' ? data : JSON.stringify(data);
          ws.send(payload);
        },
        /** Wait for the next message (or timeout). */
        async recv(timeoutMs = 3000) {
          if (messages.length > 0) return messages.shift();
          return new Promise((res, rej) => {
            const timer = setTimeout(() => {
              const idx = waiters.findIndex(w => w.resolve === res);
              if (idx >= 0) waiters.splice(idx, 1);
              rej(new Error('recv timeout'));
            }, timeoutMs);
            waiters.push({ resolve: res, timer });
          });
        },
        /** Drain all messages received so far. */
        drain() {
          const drained = [...messages];
          messages.length = 0;
          return drained;
        },
        close(code, reason) {
          ws.close(code, reason);
        },
        async waitClose(timeoutMs = 3000) {
          if (closed) return { code: closeCode, reason: closeReason };
          return new Promise((res, rej) => {
            const timer = setTimeout(() => rej(new Error('waitClose timeout')), timeoutMs);
            ws.addEventListener('close', (e) => {
              clearTimeout(timer);
              res({ code: e.code, reason: e.reason });
            });
          });
        },
        get isClosed() { return closed; },
        get readyState() { return ws.readyState; },
      });
    });
  });
}

/**
 * Attempt a WebSocket connection that we expect to fail at the HTTP level.
 * Returns the close event.
 */
function wsExpectReject(path, options = {}) {
  return new Promise((resolve, reject) => {
    const url = `${WS_URL}${path}`;
    const fullUrl = options.token ? `${url}?token=${options.token}` : url;
    const protocols = options.protocols || undefined;

    const ws = new WebSocket(fullUrl, protocols);

    const timeout = setTimeout(() => {
      ws.close();
      reject(new Error(`Expected connection to be rejected but it hung`));
    }, 5000);

    ws.addEventListener('open', () => {
      clearTimeout(timeout);
      ws.close();
      reject(new Error('Expected connection to be rejected but it connected successfully'));
    });

    ws.addEventListener('error', () => {
      // Expected — error fires before close for rejected connections
    });

    ws.addEventListener('close', (event) => {
      clearTimeout(timeout);
      resolve({ code: event.code, reason: event.reason });
    });
  });
}

/**
 * Fetch helper for REST calls (signup/login for getting tokens).
 */
async function httpReq(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const opts = {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...options.headers },
  };
  if (options.body) opts.body = JSON.stringify(options.body);
  const res = await fetch(url, opts);
  let data = null;
  const text = await res.text();
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

// === Test State ===

const RUN_ID = Date.now().toString(36);
const TEST_EMAIL = `wstest_${RUN_ID}@example.com`;
const TEST_USERNAME = `wstest_${RUN_ID}`;
const TEST_PASSWORD = 'WsT3st!Passw0rd';

let accessToken = null;
let adminToken = null;

// ============================================================================
// TEST GROUPS
// ============================================================================

async function setupAuth() {
  section('🔐 Auth Setup (create test user & get token)');

  await test('Sign up test user', async () => {
    const res = await httpReq('/api/baseline/auth/signup', {
      method: 'POST',
      body: { email: TEST_EMAIL, username: TEST_USERNAME, password: TEST_PASSWORD },
    });
    assertEqual(res.status, 201, 'signup status');
    const body = res.data;
    // Response format: { success, data: { user, tokens: { accessToken } }, meta }
    accessToken = body.data && body.data.tokens && body.data.tokens.accessToken;
    assert(accessToken, 'Should receive access token in data.tokens.accessToken');
  });

  await test('Verify token works via login', async () => {
    if (!accessToken) {
      const res = await httpReq('/api/baseline/auth/login', {
        method: 'POST',
        body: { email: TEST_EMAIL, password: TEST_PASSWORD },
      });
      assertEqual(res.status, 200, 'login status');
      const body = res.data;
      accessToken = body.data && body.data.tokens && body.data.tokens.accessToken;
    }
    assert(accessToken, 'Should have access token');
  });
}

async function testPublicChannel() {
  section('📡 Public Channel (echo)');

  await test('Connect to public echo channel', async () => {
    const conn = await wsConnect('/ws/lab/ws-echo/echo');
    const msg = await conn.recv();
    assertEqual(msg.type, 'connected', 'onConnect message type');
    assertEqual(msg.payload.channel, 'echo', 'channel name in payload');
    conn.close();
    await conn.waitClose();
  });

  await test('Echo text message', async () => {
    const conn = await wsConnect('/ws/lab/ws-echo/echo');
    await conn.recv(); // connected message
    conn.send(JSON.stringify({ hello: 'world' }));
    const msg = await conn.recv();
    assertEqual(msg.type, 'echo', 'echo type');
    assertEqual(msg.payload.hello, 'world', 'echoed payload');
    conn.close();
    await conn.waitClose();
  });

  await test('Echo raw string message', async () => {
    const conn = await wsConnect('/ws/lab/ws-echo/echo');
    await conn.recv(); // connected
    conn.ws.send('plain text');
    const msg = await conn.recv();
    assertEqual(msg.type, 'echo', 'type');
    assertEqual(msg.payload.raw, 'plain text', 'raw text echoed');
    conn.close();
    await conn.waitClose();
  });

  await test('Multiple messages in sequence', async () => {
    const conn = await wsConnect('/ws/lab/ws-echo/echo');
    await conn.recv(); // connected
    for (let i = 0; i < 5; i++) {
      conn.send({ count: i });
      const msg = await conn.recv();
      assertEqual(msg.type, 'echo', `echo type ${i}`);
      assertEqual(msg.payload.count, i, `echoed count ${i}`);
    }
    conn.close();
    await conn.waitClose();
  });
}

async function testAuthenticatedChannel() {
  section('🔒 Authenticated Channel');

  await test('Reject connection without token', async () => {
    const result = await wsExpectReject('/ws/lab/ws-echo/private');
    // Should have been closed (either 1006 for network error or close event)
    assert(result.code !== undefined, 'Should have close code');
  });

  await test('Reject connection with invalid token', async () => {
    const result = await wsExpectReject('/ws/lab/ws-echo/private', { token: 'invalid-jwt-token' });
    assert(result.code !== undefined, 'Should have close code');
  });

  await test('Connect with valid token (query string)', async () => {
    assert(accessToken, 'Need access token');
    const conn = await wsConnect('/ws/lab/ws-echo/private', { token: accessToken });
    const msg = await conn.recv();
    assertEqual(msg.type, 'connected', 'connected message');
    assertEqual(msg.payload.channel, 'private', 'channel');
    assertEqual(msg.payload.user, TEST_USERNAME, 'username from token');
    conn.close();
    await conn.waitClose();
  });

  await test('Send/receive on authenticated channel', async () => {
    assert(accessToken, 'Need access token');
    const conn = await wsConnect('/ws/lab/ws-echo/private', { token: accessToken });
    await conn.recv(); // connected
    conn.send({ greeting: 'hello from test' });
    const msg = await conn.recv();
    assertEqual(msg.type, 'private-echo', 'type');
    assertEqual(msg.payload.user, TEST_USERNAME, 'user echoed');
    assertEqual(msg.payload.message.greeting, 'hello from test', 'message echoed');
    conn.close();
    await conn.waitClose();
  });

  await test('Connect with token via Sec-WebSocket-Protocol header', async () => {
    assert(accessToken, 'Need access token');
    const conn = await wsConnect('/ws/lab/ws-echo/private', {
      protocols: [`auth_${accessToken}`, 'json'],
    });
    const msg = await conn.recv();
    assertEqual(msg.type, 'connected', 'connected via protocol header');
    conn.close();
    await conn.waitClose();
  });
}

async function testAdminChannel() {
  section('👑 Admin Channel');

  await test('Reject non-admin user from admin channel', async () => {
    assert(accessToken, 'Need access token');
    const result = await wsExpectReject('/ws/lab/ws-echo/admin', { token: accessToken });
    assert(result.code !== undefined, 'Should reject non-admin');
  });

  // Admin token would require creating a user with admin role — skip unless we have one
  skip('Connect with admin token', 'No admin user seeded in test');
}

async function testRoomOperations() {
  section('🏠 Room Operations');

  await test('Join and get room size', async () => {
    const conn = await wsConnect('/ws/lab/ws-echo/rooms');
    await conn.recv(); // connected

    conn.send({ action: 'join', room: 'test-room-1' });
    const joinMsg = await conn.recv();
    assertEqual(joinMsg.type, 'joined', 'joined type');
    assertEqual(joinMsg.payload.room, 'test-room-1', 'room name');

    conn.send({ action: 'size', room: 'test-room-1' });
    const sizeMsg = await conn.recv();
    assertEqual(sizeMsg.type, 'room-size', 'size type');
    assertEqual(sizeMsg.payload.size, 1, 'room has 1 member');

    conn.close();
    await conn.waitClose();
  });

  await test('Broadcast between connections in a room', async () => {
    const conn1 = await wsConnect('/ws/lab/ws-echo/rooms');
    const conn2 = await wsConnect('/ws/lab/ws-echo/rooms');
    await conn1.recv(); // connected
    await conn2.recv(); // connected

    // Both join the same room
    conn1.send({ action: 'join', room: 'broadcast-room' });
    await conn1.recv(); // joined

    conn2.send({ action: 'join', room: 'broadcast-room' });
    await conn2.recv(); // joined

    // conn1 broadcasts — conn2 should receive, conn1 should NOT (excludeSelf)
    conn1.send({ action: 'broadcast', room: 'broadcast-room', text: 'hello everyone' });
    const ack = await conn1.recv(); // broadcast-sent ack
    assertEqual(ack.type, 'broadcast-sent', 'broadcast ack');
    assertEqual(ack.payload.sent, 1, 'sent to 1 other connection');

    // conn2 should have received the room message
    const roomMsg = await conn2.recv();
    assertEqual(roomMsg.type, 'room-message', 'room message type');
    assertEqual(roomMsg.payload.text, 'hello everyone', 'broadcast text');

    conn1.close();
    conn2.close();
    await conn1.waitClose();
    await conn2.waitClose();
  });

  await test('Leave room stops receiving broadcasts', async () => {
    const conn1 = await wsConnect('/ws/lab/ws-echo/rooms');
    const conn2 = await wsConnect('/ws/lab/ws-echo/rooms');
    await conn1.recv(); // connected
    await conn2.recv(); // connected

    // Both join
    conn1.send({ action: 'join', room: 'leave-test' });
    await conn1.recv();
    conn2.send({ action: 'join', room: 'leave-test' });
    await conn2.recv();

    // conn2 leaves
    conn2.send({ action: 'leave', room: 'leave-test' });
    await conn2.recv(); // left

    // conn1 broadcasts — should send to 0
    conn1.send({ action: 'broadcast', room: 'leave-test', text: 'anyone there?' });
    const ack = await conn1.recv();
    assertEqual(ack.type, 'broadcast-sent', 'ack type');
    assertEqual(ack.payload.sent, 0, 'no one to send to');

    conn1.close();
    conn2.close();
    await conn1.waitClose();
    await conn2.waitClose();
  });

  await test('Unknown action returns error', async () => {
    const conn = await wsConnect('/ws/lab/ws-echo/rooms');
    await conn.recv(); // connected
    conn.send({ action: 'invalid' });
    const msg = await conn.recv();
    assertEqual(msg.type, 'error', 'error type');
    assert(msg.payload.message.includes('Unknown action'), 'error message');
    conn.close();
    await conn.waitClose();
  });
}

async function testNotFound() {
  section('🚫 404 — Unknown Channel');

  await test('Reject connection to non-existent channel', async () => {
    const result = await wsExpectReject('/ws/lab/ws-echo/nonexistent');
    assert(result.code !== undefined, 'Should reject');
  });

  await test('Reject connection to completely unknown path', async () => {
    const result = await wsExpectReject('/ws/unknown/path');
    assert(result.code !== undefined, 'Should reject');
  });
}

async function testRateLimiting() {
  section('⏱️ Rate Limiting');

  await test('Rate limit kicks in after max messages', async () => {
    // Lab tier: 60 messages per 60 seconds
    // We'll send messages rapidly and check for rate limit error
    const conn = await wsConnect('/ws/lab/ws-echo/echo');
    await conn.recv(); // connected

    let rateLimited = false;

    // Send 65 messages rapidly (lab limit is 60/min)
    for (let i = 0; i < 65; i++) {
      conn.send({ n: i });
    }

    // Wait for all responses to come back
    await new Promise(r => setTimeout(r, 500));

    // Drain all messages and check for rate limit error
    const allMessages = conn.drain();
    for (const msg of allMessages) {
      if (msg && msg.type === 'error' && msg.payload && msg.payload.message === 'Rate limit exceeded') {
        rateLimited = true;
        break;
      }
    }

    assert(rateLimited, `Should have received rate limit error (got ${allMessages.length} messages)`);
    conn.close();
    await conn.waitClose();
  });
}

async function testHealthEndpoint() {
  section('🏥 Health Endpoint (WS stats)');

  await test('GET /health includes ws stats', async () => {
    const res = await httpReq('/health');
    assertEqual(res.status, 200, 'status');
    assert(res.data.ws !== undefined, 'Should have ws field');
    assert(typeof res.data.ws.connections === 'number', 'ws.connections is a number');
    assert(typeof res.data.ws.rooms === 'number', 'ws.rooms is a number');
  });

  await test('WS stats update with active connection', async () => {
    const before = (await httpReq('/health')).data.ws.connections;
    const conn = await wsConnect('/ws/lab/ws-echo/echo');
    await conn.recv(); // connected

    // Small delay for registration
    await new Promise(r => setTimeout(r, 50));

    const during = (await httpReq('/health')).data.ws.connections;
    assert(during > before, `Connections should increase: before=${before}, during=${during}`);

    conn.close();
    await conn.waitClose();
    await new Promise(r => setTimeout(r, 50));

    const after = (await httpReq('/health')).data.ws.connections;
    assertEqual(after, before, 'Connections should return to baseline');
  });
}

async function testConnectionCleanup() {
  section('🧹 Connection Cleanup');

  await test('Server handles client abrupt close', async () => {
    const conn = await wsConnect('/ws/lab/ws-echo/echo');
    await conn.recv(); // connected
    // Abrupt close (no clean close frame in some cases)
    conn.ws.close();
    await conn.waitClose();
    // If we got here without timeout, server handled it
    assert(true, 'Server did not crash on abrupt close');
  });

  await test('Multiple connections same channel', async () => {
    const conns = [];
    for (let i = 0; i < 5; i++) {
      const conn = await wsConnect('/ws/lab/ws-echo/echo');
      await conn.recv(); // connected
      conns.push(conn);
    }

    // All should be functional
    for (let i = 0; i < 5; i++) {
      conns[i].send({ id: i });
      const msg = await conns[i].recv();
      assertEqual(msg.payload.id, i, `connection ${i} echoes correctly`);
    }

    // Close all
    for (const conn of conns) {
      conn.close();
      await conn.waitClose();
    }
  });
}

// ============================================================================
// RUN ALL TESTS
// ============================================================================

async function main() {
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║        ts-works WebSocket Test Suite                    ║');
  console.log('╠══════════════════════════════════════════════════════════╣');
  console.log(`║  Target: ${WS_URL.padEnd(47)}║`);
  console.log(`║  Run ID: ${RUN_ID.padEnd(47)}║`);
  console.log('╚══════════════════════════════════════════════════════════╝');

  // Ensure server is reachable
  try {
    const health = await httpReq('/health');
    if (health.status !== 200) throw new Error(`Health check returned ${health.status}`);
  } catch (err) {
    console.error(`\n❌ Server not reachable at ${BASE_URL}`);
    console.error(`   Start the server first: PORT=3001 node index.js`);
    console.error(`   Error: ${err.message}`);
    process.exit(1);
  }

  await setupAuth();
  await testPublicChannel();
  await testAuthenticatedChannel();
  await testAdminChannel();
  await testRoomOperations();
  await testNotFound();
  await testRateLimiting();
  await testHealthEndpoint();
  await testConnectionCleanup();

  // Summary
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`\n${'═'.repeat(60)}`);
  console.log(`  RESULTS: ${passed} passed, ${failed} failed, ${skipped} skipped (${elapsed}s)`);
  console.log(`${'═'.repeat(60)}`);

  if (failures.length > 0) {
    console.log('\n  FAILURES:');
    for (const f of failures) {
      console.log(`    ❌ ${f.name}`);
      console.log(`       ${f.msg}`);
    }
  }

  console.log('');
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(err => {
  console.error('Test runner error:', err);
  process.exit(1);
});
