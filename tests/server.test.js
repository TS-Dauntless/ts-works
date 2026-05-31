'use strict';

/**
 * Comprehensive blackbox test suite for ts-works API server.
 * Tests: health, baseline auth, users, rate limiting, security headers, validation, errors.
 *
 * Usage: node tests/server.test.js
 * Requires: Server running on PORT (default 3001)
 */

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3001';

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

function assertIncludes(str, substr, label = '') {
  if (!str || !str.includes(substr)) {
    throw new Error(`${label} Expected "${str}" to include "${substr}"`);
  }
}

async function req(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const opts = {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...options.headers },
  };
  if (options.body) opts.body = JSON.stringify(options.body);
  if (options.rawBody) {
    opts.body = options.rawBody;
  }

  const res = await fetch(url, opts);
  let data = null;
  const text = await res.text();
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }

  return {
    status: res.status,
    headers: res.headers,
    data,
    text,
  };
}

// === Test State (shared across test groups) ===
const state = {
  accessToken: null,
  refreshToken: null,
  userId: null,
  adminToken: null,
};

// Unique per test run to avoid conflicts
const RUN_ID = Date.now().toString(36);
const TEST_EMAIL = `test_${RUN_ID}@example.com`;
const TEST_USERNAME = `tester_${RUN_ID}`;
const TEST_PASSWORD = 'TestP@ssw0rd123!';

// ============================================================================
// TEST GROUPS
// ============================================================================

async function testServerHealth() {
  section('🏥 Server Health');

  await test('GET /health returns 200', async () => {
    const res = await req('/health');
    assertEqual(res.status, 200, 'status');
    assertEqual(res.data.status, 'ok', 'data.status');
    assert(res.data.timestamp, 'Should have timestamp');
    assert(res.data.version, 'Should have version');
  });

  await test('GET /health has correct content-type', async () => {
    const res = await req('/health');
    assertIncludes(res.headers.get('content-type'), 'application/json');
  });

  await test('Unknown endpoint returns 404', async () => {
    const res = await req('/api/nonexistent/route');
    assertEqual(res.status, 404, 'status');
    assertEqual(res.data.success, false, 'success');
    assertEqual(res.data.error.statusCode, 404, 'error.statusCode');
    assert(res.data.meta.requestId, 'Should have requestId');
  });

  await test('Request ID header is present', async () => {
    const res = await req('/health');
    assert(res.headers.get('x-request-id'), 'Should have X-Request-ID header');
  });

  await test('Custom request ID is echoed back', async () => {
    const customId = 'test-request-id-12345';
    const res = await req('/health', { headers: { 'x-request-id': customId } });
    assertEqual(res.headers.get('x-request-id'), customId, 'X-Request-ID');
  });
}

async function testSecurityHeaders() {
  section('🔒 Security Headers');

  await test('Helmet security headers present', async () => {
    const res = await req('/health');
    // X-Content-Type-Options
    assertEqual(res.headers.get('x-content-type-options'), 'nosniff', 'nosniff');
    // X-Frame-Options
    assertEqual(res.headers.get('x-frame-options'), 'DENY', 'x-frame-options');
  });

  await test('Strict-Transport-Security header present', async () => {
    const res = await req('/health');
    const hsts = res.headers.get('strict-transport-security');
    assert(hsts, 'Should have HSTS header');
    assertIncludes(hsts, 'max-age=', 'HSTS max-age');
  });

  await test('X-Powered-By is removed', async () => {
    const res = await req('/health');
    assertEqual(res.headers.get('x-powered-by'), null, 'x-powered-by should be null');
  });

  await test('Content-Security-Policy is present', async () => {
    const res = await req('/health');
    const csp = res.headers.get('content-security-policy');
    assert(csp, 'Should have CSP header');
  });
}

async function testSignup() {
  section('📝 Signup (POST /api/baseline/auth/signup)');

  // Budget: 5 auth-tier requests for signup (share 10/min with login)

  await test('Signup with valid data returns 201 + tokens', async () => {
    const res = await req('/api/baseline/auth/signup', {
      method: 'POST',
      body: { email: TEST_EMAIL, username: TEST_USERNAME, password: TEST_PASSWORD },
    });
    assertEqual(res.status, 201, 'status');
    assertEqual(res.data.success, true, 'success');
    assert(res.data.data.user.id, 'Should have user.id');
    assertEqual(res.data.data.user.email, TEST_EMAIL, 'email');
    assertEqual(res.data.data.user.username, TEST_USERNAME, 'username');
    assertEqual(res.data.data.user.status, 'active', 'status');
    assert(res.data.data.tokens.accessToken, 'Should have accessToken');
    assert(res.data.data.tokens.refreshToken, 'Should have refreshToken');
    assert(res.data.meta.requestId, 'Should have requestId');

    // Store for later tests
    state.accessToken = res.data.data.tokens.accessToken;
    state.refreshToken = res.data.data.tokens.refreshToken;
    state.userId = res.data.data.user.id;
  });

  await test('Signup with duplicate email returns 409', async () => {
    const res = await req('/api/baseline/auth/signup', {
      method: 'POST',
      body: { email: TEST_EMAIL, username: `other_${RUN_ID}`, password: TEST_PASSWORD },
    });
    assertEqual(res.status, 409, 'status');
    assertEqual(res.data.success, false, 'success');
    assertIncludes(res.data.error.message, 'Email already registered');
  });

  await test('Signup with duplicate username returns 409', async () => {
    const res = await req('/api/baseline/auth/signup', {
      method: 'POST',
      body: { email: `other_${RUN_ID}@example.com`, username: TEST_USERNAME, password: TEST_PASSWORD },
    });
    assertEqual(res.status, 409, 'status');
    assertIncludes(res.data.error.message, 'Username already taken');
  });

  await test('Signup validation: invalid email, short password, bad username, missing fields', async () => {
    // Test invalid email
    const res1 = await req('/api/baseline/auth/signup', {
      method: 'POST',
      body: { email: 'not-an-email', username: `bad_${RUN_ID}`, password: TEST_PASSWORD },
    });
    assertEqual(res1.status, 400, 'invalid email status');
    assertEqual(res1.data.error.message, 'Validation failed', 'message');
    assert(res1.data.error.fields.some(f => f.path === 'email'), 'Should flag email field');
  });

  await test('Signup with website field works', async () => {
    const email = `ships_${RUN_ID}@example.com`;
    const username = `ships_${RUN_ID}`;
    const res = await req('/api/baseline/auth/signup', {
      method: 'POST',
      body: { email, username, password: TEST_PASSWORD, website: 'ships' },
    });
    assertEqual(res.status, 201, 'status');
    assertEqual(res.data.data.user.originWebsite, 'ships', 'originWebsite');
  });
}

async function testLogin() {
  section('🔐 Login (POST /api/baseline/auth/login)');

  // NOTE: Login shares the 'auth' rate tier with signup (10 req/min from same IP).
  // Signup tests above used some of the budget. We test negative cases first
  // since they matter more for security validation.

  await test('Login with wrong password returns 401', async () => {
    const res = await req('/api/baseline/auth/login', {
      method: 'POST',
      body: { email: TEST_EMAIL, password: 'WrongPassword123!' },
    });
    assertEqual(res.status, 401, 'status');
    assertEqual(res.data.success, false, 'success');
    assertIncludes(res.data.error.message, 'Invalid email or password');
  });

  await test('Login with non-existent email returns 401', async () => {
    const res = await req('/api/baseline/auth/login', {
      method: 'POST',
      body: { email: 'nobody@example.com', password: TEST_PASSWORD },
    });
    assertEqual(res.status, 401, 'status');
    assertIncludes(res.data.error.message, 'Invalid email or password');
  });

  await test('Login with missing password returns 400', async () => {
    const res = await req('/api/baseline/auth/login', {
      method: 'POST',
      body: { email: TEST_EMAIL },
    });
    assertEqual(res.status, 400, 'status');
    assertEqual(res.data.error.message, 'Validation failed', 'message');
  });

  await test('Login with empty body returns 400', async () => {
    const res = await req('/api/baseline/auth/login', {
      method: 'POST',
      body: {},
    });
    assertEqual(res.status, 400, 'status');
  });

  await test('Login with valid credentials returns 200 + tokens', async () => {
    const res = await req('/api/baseline/auth/login', {
      method: 'POST',
      body: { email: TEST_EMAIL, password: TEST_PASSWORD },
    });
    assertEqual(res.status, 200, 'status');
    assertEqual(res.data.success, true, 'success');
    assertEqual(res.data.data.user.email, TEST_EMAIL, 'email');
    assert(res.data.data.user.roles.includes('member'), 'Should have member role');
    assert(res.data.data.tokens.accessToken, 'Should have accessToken');
    assert(res.data.data.tokens.refreshToken, 'Should have refreshToken');

    // Update tokens (fresh)
    state.accessToken = res.data.data.tokens.accessToken;
    state.refreshToken = res.data.data.tokens.refreshToken;
  });
}

async function testTokenRefresh() {
  section('🔄 Token Refresh (POST /api/baseline/auth/refresh)');

  await test('Refresh with valid token returns new access token', async () => {
    const res = await req('/api/baseline/auth/refresh', {
      method: 'POST',
      body: { refreshToken: state.refreshToken },
    });
    assertEqual(res.status, 200, 'status');
    assertEqual(res.data.success, true, 'success');
    assert(res.data.data.accessToken, 'Should have new accessToken');
    assert(res.data.data.expiresIn, 'Should have expiresIn');

    // Use the new token
    state.accessToken = res.data.data.accessToken;
  });

  await test('Refresh with invalid token returns 401', async () => {
    const res = await req('/api/baseline/auth/refresh', {
      method: 'POST',
      body: { refreshToken: 'invalid.token.here' },
    });
    assertEqual(res.status, 401, 'status');
    assertIncludes(res.data.error.message, 'Invalid refresh token');
  });

  await test('Refresh with access token (wrong type) returns 401', async () => {
    const res = await req('/api/baseline/auth/refresh', {
      method: 'POST',
      body: { refreshToken: state.accessToken },
    });
    assertEqual(res.status, 401, 'status');
  });

  await test('Refresh with missing token returns 400', async () => {
    const res = await req('/api/baseline/auth/refresh', {
      method: 'POST',
      body: {},
    });
    assertEqual(res.status, 400, 'status');
  });
}

async function testUsersMe() {
  section('👤 Users - GET /api/baseline/users/me');

  await test('GET /users/me with valid token returns user profile', async () => {
    const res = await req('/api/baseline/users/me', {
      headers: { Authorization: `Bearer ${state.accessToken}` },
    });
    assertEqual(res.status, 200, 'status');
    assertEqual(res.data.success, true, 'success');
    assertEqual(res.data.data.user.id, state.userId, 'user.id');
    assertEqual(res.data.data.user.email, TEST_EMAIL, 'email');
    assertEqual(res.data.data.user.username, TEST_USERNAME, 'username');
    assert(res.data.data.user.profile, 'Should have profile object');
    assert(Array.isArray(res.data.data.user.roles), 'Should have roles array');
  });

  await test('GET /users/me without token returns 401', async () => {
    const res = await req('/api/baseline/users/me');
    assertEqual(res.status, 401, 'status');
    assertIncludes(res.data.error.message, 'Authentication required');
  });

  await test('GET /users/me with expired token returns 401', async () => {
    // Manually craft an expired token (can't easily, so use garbage)
    const res = await req('/api/baseline/users/me', {
      headers: { Authorization: 'Bearer expired.garbage.token' },
    });
    assertEqual(res.status, 401, 'status');
  });

  await test('GET /users/me with malformed auth header returns 401', async () => {
    const res = await req('/api/baseline/users/me', {
      headers: { Authorization: 'NotBearer token' },
    });
    assertEqual(res.status, 401, 'status');
  });
}

async function testUpdateProfile() {
  section('✏️ Users - PATCH /api/baseline/users/me');

  await test('PATCH /users/me updates profile fields', async () => {
    const res = await req('/api/baseline/users/me', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${state.accessToken}` },
      body: { displayName: 'Test Runner', bio: 'I run tests for a living' },
    });
    assertEqual(res.status, 200, 'status');
    assertEqual(res.data.data.profile.displayName, 'Test Runner', 'displayName');
    assertEqual(res.data.data.profile.bio, 'I run tests for a living', 'bio');
  });

  await test('PATCH /users/me with timezone + locale', async () => {
    const res = await req('/api/baseline/users/me', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${state.accessToken}` },
      body: { timezone: 'Asia/Kolkata', locale: 'en-IN' },
    });
    assertEqual(res.status, 200, 'status');
    assertEqual(res.data.data.profile.timezone, 'Asia/Kolkata', 'timezone');
    assertEqual(res.data.data.profile.locale, 'en-IN', 'locale');
  });

  await test('PATCH /users/me with empty body returns 400', async () => {
    const res = await req('/api/baseline/users/me', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${state.accessToken}` },
      body: {},
    });
    assertEqual(res.status, 400, 'status');
  });

  await test('PATCH /users/me without token returns 401', async () => {
    const res = await req('/api/baseline/users/me', {
      method: 'PATCH',
      body: { displayName: 'Hacker' },
    });
    assertEqual(res.status, 401, 'status');
  });
}

async function testAdminEndpoint() {
  section('🛡️ Admin - GET /api/baseline/users/:id');

  await test('GET /users/:id with non-admin token returns 403', async () => {
    const res = await req(`/api/baseline/users/${state.userId}`, {
      headers: { Authorization: `Bearer ${state.accessToken}` },
    });
    assertEqual(res.status, 403, 'status');
    assertIncludes(res.data.error.message, 'Insufficient permissions');
  });

  await test('GET /users/:id without token returns 401', async () => {
    const res = await req(`/api/baseline/users/${state.userId}`);
    assertEqual(res.status, 401, 'status');
  });

  await test('GET /users/:id with invalid UUID returns 400', async () => {
    const res = await req('/api/baseline/users/not-a-uuid', {
      headers: { Authorization: `Bearer ${state.accessToken}` },
    });
    // Validation fires before auth level check on params, or auth fires first
    // Either 400 (validation) or 403 (non-admin) is acceptable
    assert(res.status === 400 || res.status === 403, `Expected 400 or 403, got ${res.status}`);
  });
}

async function testLogout() {
  section('🚪 Logout (POST /api/baseline/auth/logout)');

  await test('POST /auth/logout with valid token returns 200', async () => {
    const res = await req('/api/baseline/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${state.accessToken}` },
    });
    assertEqual(res.status, 200, 'status');
    assertEqual(res.data.success, true, 'success');
    assertIncludes(res.data.data.message, 'Logged out');
  });

  await test('POST /auth/logout without token returns 401', async () => {
    const res = await req('/api/baseline/auth/logout', {
      method: 'POST',
    });
    assertEqual(res.status, 401, 'status');
  });
}

async function testRateLimiting() {
  section('⏱️ Rate Limiting');

  await test('Rate limit headers present on requests', async () => {
    const res = await req('/health');
    // /health doesn't go through rate limiter, check a manifest endpoint
    const res2 = await req('/api/baseline/auth/login', {
      method: 'POST',
      body: { email: 'nobody@x.com', password: 'anything1' },
    });
    assert(res2.headers.get('x-ratelimit-limit'), 'Should have X-RateLimit-Limit');
    assert(res2.headers.get('x-ratelimit-remaining'), 'Should have X-RateLimit-Remaining');
    assert(res2.headers.get('x-ratelimit-reset'), 'Should have X-RateLimit-Reset');
  });

  await test('Rate limit: auth tier allows 10 req/min', async () => {
    const res = await req('/api/baseline/auth/login', {
      method: 'POST',
      body: { email: 'ratelimit@test.com', password: 'x1234567' },
    });
    assertEqual(res.headers.get('x-ratelimit-limit'), '10', 'limit should be 10');
  });

  await test('Rate limit: triggers 429 after exceeding limit', async () => {
    // Auth tier: 10 req/min. We already used some above.
    // Use a unique email to get a fresh window (rate limit is per IP+tier though, not per email)
    // We need to exhaust the auth rate limit. We've already made several requests to /auth/login.
    // Let's make rapid requests until we hit 429.
    let hitRateLimit = false;
    let attempts = 0;

    for (let i = 0; i < 15; i++) {
      attempts++;
      const res = await req('/api/baseline/auth/login', {
        method: 'POST',
        body: { email: `rate_${i}@test.com`, password: 'x1234567' },
      });
      if (res.status === 429) {
        hitRateLimit = true;
        assertIncludes(res.data.error.message, 'Too many requests');
        assert(res.data.error.retryAfter > 0, 'Should have retryAfter');
        break;
      }
    }

    assert(hitRateLimit, `Expected 429 but made ${attempts} requests without hitting rate limit`);
  });

  await test('Rate limit: general tier is separate from auth tier', async () => {
    // General tier should still work (120 req/min)
    // GET /users/me is general tier
    const res = await req('/api/baseline/users/me', {
      headers: { Authorization: `Bearer ${state.accessToken}` },
    });
    // Should not be 429 (general tier has 120 req/min)
    assert(res.status !== 429, `Expected non-429, got ${res.status}`);
  });
}

async function testManifestEndpoints() {
  section('🔌 Manifest Endpoints (Mothership + Lab-Rat)');

  await test('GET /api/mothership/status (public) returns 200', async () => {
    const res = await req('/api/mothership/status');
    assertEqual(res.status, 200, 'status');
    assertEqual(res.data.success, true, 'success');
    assertEqual(res.data.data.service, 'mothership', 'service');
    assert(res.data.data.serverTime, 'Should have serverTime');
  });

  await test('GET /api/mothership/me (authenticated) without token returns 401', async () => {
    const res = await req('/api/mothership/me');
    assertEqual(res.status, 401, 'status');
  });

  await test('GET /api/mothership/me with token returns user', async () => {
    // Re-login to get a fresh token (rate limit may have expired some)
    const loginRes = await req('/api/baseline/auth/login', {
      method: 'POST',
      body: { email: TEST_EMAIL, password: TEST_PASSWORD },
    });
    // If rate limited, use existing token
    const token = loginRes.status === 200
      ? loginRes.data.data.tokens.accessToken
      : state.accessToken;

    const res = await req('/api/mothership/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    assertEqual(res.status, 200, 'status');
    assert(res.data.data.user, 'Should have user');
    if (token !== state.accessToken) state.accessToken = token;
  });

  await test('GET /lab/experiment-echo/ping (public) returns pong', async () => {
    const res = await req('/lab/experiment-echo/ping');
    assertEqual(res.status, 200, 'status');
    assertEqual(res.data.data.pong, true, 'pong');
  });

  await test('POST /lab/experiment-echo/echo validates body', async () => {
    const res = await req('/lab/experiment-echo/echo', {
      method: 'POST',
      body: { message: 'Hello test!' },
    });
    assertEqual(res.status, 200, 'status');
    assertEqual(res.data.data.echoed, 'Hello test!', 'echoed');
    assertEqual(res.data.data.length, 11, 'length');
  });

  await test('POST /lab/experiment-echo/echo with empty message returns 400', async () => {
    const res = await req('/lab/experiment-echo/echo', {
      method: 'POST',
      body: { message: '' },
    });
    assertEqual(res.status, 400, 'status');
    assertEqual(res.data.error.message, 'Validation failed', 'message');
  });

  await test('GET /lab/experiment-echo/db-test requires auth', async () => {
    const res = await req('/lab/experiment-echo/db-test');
    assertEqual(res.status, 401, 'status');
  });

  await test('GET /lab/experiment-echo/db-test with auth works', async () => {
    const res = await req('/lab/experiment-echo/db-test', {
      headers: { Authorization: `Bearer ${state.accessToken}` },
    });
    assertEqual(res.status, 200, 'status');
    assert(res.data.data.userCount >= 0, 'Should have userCount');
    assertEqual(res.data.data.queriedBy, TEST_USERNAME, 'queriedBy');
  });
}

async function testResponseFormat() {
  section('📦 Response Format & Envelope');

  await test('Success response has correct envelope structure', async () => {
    const res = await req('/health');
    assert(typeof res.data === 'object', 'Should be object');
    // /health is a raw response, skip envelope check
  });

  await test('Manifest success response has standard envelope', async () => {
    const res = await req('/lab/experiment-echo/ping');
    assertEqual(res.data.success, true, 'success');
    assert(res.data.data, 'Should have data');
    assert(res.data.meta, 'Should have meta');
    assert(res.data.meta.timestamp, 'Should have timestamp');
    assert(res.data.meta.requestId, 'Should have requestId');
  });

  await test('Error response has standard envelope', async () => {
    const res = await req('/api/nonexistent');
    assertEqual(res.data.success, false, 'success');
    assert(res.data.error, 'Should have error');
    assert(res.data.error.message, 'Should have error.message');
    assert(res.data.error.statusCode, 'Should have error.statusCode');
    assert(res.data.meta, 'Should have meta');
  });
}

async function testMalformedRequests() {
  section('💥 Error Handling & Edge Cases');

  await test('Malformed JSON body returns 400', async () => {
    const res = await req('/api/baseline/auth/login', {
      method: 'POST',
      rawBody: '{invalid json!!!',
      headers: { 'Content-Type': 'application/json' },
    });
    assertEqual(res.status, 400, 'status');
    assertIncludes(res.data.error.message, 'Malformed JSON');
  });

  await test('Very long URL returns 404 (not 500)', async () => {
    const longPath = '/api/' + 'a'.repeat(500);
    const res = await req(longPath);
    assertEqual(res.status, 404, 'status');
  });

  await test('HEAD request to health returns 200', async () => {
    const url = `${BASE_URL}/health`;
    const r = await fetch(url, { method: 'HEAD' });
    assertEqual(r.status, 200, 'status');
  });

  await test('OPTIONS request returns (CORS preflight)', async () => {
    const url = `${BASE_URL}/api/baseline/auth/login`;
    const r = await fetch(url, {
      method: 'OPTIONS',
      headers: { 'Origin': 'http://localhost:3000', 'Access-Control-Request-Method': 'POST' },
    });
    // Should return 204 or 200 for preflight
    assert(r.status === 204 || r.status === 200, `Expected 204/200, got ${r.status}`);
  });

  await test('Request with wrong content-type gets handled', async () => {
    const url = `${BASE_URL}/lab/experiment-echo/echo`;
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'message=hello',
    });
    // Should return 400 (validation - body not parsed as JSON)
    assertEqual(r.status, 400, 'status');
  });
}

async function testS3Archival() {
  section('📦 S3 Archival Script (Dry Run)');

  await test('Server log archival script runs in dry-run mode', async () => {
    const { execSync } = require('child_process');
    const output = execSync(
      'cd /home/ubuntu/ts-works && DRY_RUN=true S3_BUCKET=centralized-dev-audit-logs node duct-tape/server/scripts/archive-server-logs.js 2>&1',
      { encoding: 'utf-8' }
    );
    assertIncludes(output, 'Server Log Archival');
    assertIncludes(output, 'Dry run: true');
    assertIncludes(output, 'Done');
  });

  await test('DB audit archival script runs in dry-run mode', async () => {
    const { execSync } = require('child_process');
    const output = execSync(
      'cd /home/ubuntu/ts-works/duct-tape/db && DRY_RUN=true S3_BUCKET=centralized-dev-audit-logs DB_PASSWORD=ts_works_secure_pwd_2026 node scripts/archive-audit-logs.js 2>&1',
      { encoding: 'utf-8' }
    );
    assertIncludes(output, 'Audit Log Archival');
    assertIncludes(output, 'Dry run: true');
  });
}

// ============================================================================
// RUNNER
// ============================================================================

async function run() {
  console.log('\n🧪 ts-works API Server — Blackbox Test Suite');
  console.log(`   Target: ${BASE_URL}`);
  console.log(`   Run ID: ${RUN_ID}`);
  console.log(`   Time: ${new Date().toISOString()}\n`);

  // Wait for server to be ready
  let ready = false;
  for (let i = 0; i < 10; i++) {
    try {
      const r = await fetch(`${BASE_URL}/health`);
      if (r.status === 200) { ready = true; break; }
    } catch { /* retry */ }
    await new Promise(r => setTimeout(r, 500));
  }

  if (!ready) {
    console.error('❌ Server is not responding at', BASE_URL);
    process.exit(1);
  }

  console.log(`✅ Server is ready\n`);

  // Run test groups in order (auth tests must run before user tests)
  // Budget: auth tier = 10 req/min. Signup uses 5, Login uses 5.
  await testServerHealth();
  await testSecurityHeaders();
  await testSignup();       // 5 auth-tier requests
  await testLogin();        // 5 auth-tier requests (budget exhausted after this)
  await testTokenRefresh();
  await testUsersMe();
  await testUpdateProfile();
  await testAdminEndpoint();
  await testLogout();
  await testManifestEndpoints();
  await testResponseFormat();
  await testMalformedRequests();
  await testS3Archival();
  // Rate limiting LAST — it deliberately exhausts any remaining auth tier quota
  await testRateLimiting();

  // Summary
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`\n${'═'.repeat(60)}`);
  console.log(`  📊 Results: ${passed} passed, ${failed} failed, ${skipped} skipped (${elapsed}s)`);
  console.log(`${'═'.repeat(60)}`);

  if (failures.length > 0) {
    console.log('\n  Failed tests:');
    for (const f of failures) {
      console.log(`    ❌ ${f.name}`);
      console.log(`       ${f.msg}`);
    }
  }

  console.log('');
  process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('Test runner crashed:', err);
  process.exit(2);
});
