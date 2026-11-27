import assert from 'node:assert/strict';
import test from 'node:test';
import { NextRequest, NextResponse } from 'next/server.js';
import { loadModule } from './helpers/load-typescript.mjs';

const student = { id: 42, email: 'student@example.test', full_name: 'Sinh viên thử nghiệm', is_active: true, roles: ['STUDENT'] };

test('Same-origin checks preserve the browser host despite NextURL localhost normalization', () => {
  const { sameOrigin } = loadModule('ultis/serverSession.ts', {
    'server-only': {}, 'next/headers': {}, 'next/server': { NextRequest, NextResponse },
  }, { process: { env: {} } });
  for (const url of ['http://127.0.0.1:3101', 'http://localhost:3101', 'https://portal.example.test']) {
    const request = origin => new NextRequest(`${url}/api/public/auth/login`, { headers: { host: new URL(url).host, origin } });
    assert.equal(sameOrigin(request(url)), true);
    for (const origin of ['https://evil.example', 'null', `${url}:9999`]) assert.equal(sameOrigin(request(origin)), false);
  }
});
function harness({ user = student, status = 200, origin = true, fail = false, cookie, remember = false } = {}) {
  const calls = [];
  const cookieReads = [];
  const jsonResponse = (body, code = 200) => {
    const response = Response.json(body, { status: code, headers: { 'Cache-Control': 'private, no-store' } });
    response.cookieWrites = [];
    response.cookies = { set: (...args) => response.cookieWrites.push(args) };
    return response;
  };
  const serverSession = {
    jsonResponse, apiError: (code, message) => jsonResponse({ message, data: null }, code),
    sameOrigin: () => origin,
    backendFetch: async (...args) => {
      calls.push(args);
      if (fail) throw new Error('offline');
      return Response.json({ data: args[0] === '/auth/login' ? { access_token: 'test-token', expires_in: 1800 } : user }, { status });
    },
  };
  const portal = loadModule('ultis/portalSession.ts', {
    'server-only': {}, '@/ultis/serverSession': serverSession,
    'next/headers': { cookies: async () => ({ get: name => { cookieReads.push(name); return cookie ? { value: cookie } : undefined; } }) },
  });
  const imports = { '@/ultis/serverSession': serverSession, '@/ultis/portalSession': portal };
  const loginRoute = loadModule('app/api/public/auth/login/route.ts', imports);
  const logoutRoute = loadModule('app/api/public/auth/logout/route.ts', imports);
  const sessionRoute = loadModule('app/api/public/auth/session/route.ts', imports);
  const request = (body = { email: ' student@example.test ', password: 'example-password', remember }) => ({ nextUrl: new URL('https://portal.example.test/api/public/auth/login'), json: async () => body });
  return { calls, cookieReads, portal, login: body => loginRoute.POST(request(body)), logout: () => logoutRoute.POST(request()), session: () => sessionRoute.GET() };
}

test('Student login verifies the backend identity and sets only a private portal cookie', async () => {
  const { login, calls } = harness({ remember: true });
  const response = await login();
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data, student);
  assert.equal(JSON.parse(calls[0][1].body).email, student.email);
  assert.equal(calls[1][0], '/auth/me');
  assert.equal(calls[1][2], 'test-token');
  assert.equal(response.cookieWrites.length, 1);
  const [name, value, options] = response.cookieWrites[0];
  assert.equal(name, 'dau_portal_session');
  assert.equal(value, 'test-token');
  assert.equal(options.httpOnly, true);
  assert.equal(options.secure, true);
  assert.equal(options.sameSite, 'lax');
  assert.equal(options.maxAge, 1800);
  assert.match(response.headers.get('cache-control'), /no-store/);
});

test('Without remember me the authentication cookie is session-only', async () => {
  const response = await harness().login();
  assert.equal(response.cookieWrites[0][2].maxAge, undefined);
});

test('Public sign-in rejects inactive accounts and unknown roles', async () => {
  for (const user of [{ ...student, is_active: false }, { ...student, roles: ['UNKNOWN'] }, { ...student, roles: [] }]) {
    const response = await harness({ user }).login();
    assert.equal(response.status, 403);
    assert.ok(response.cookieWrites.every(([name, , options]) => name === 'dau_portal_session' && options.maxAge === 0));
  }
});

test('Invalid credentials do not proceed to /auth/me or leak an access token', async () => {
  const { login, calls } = harness({ status: 401 });
  const response = await login();
  assert.equal(response.status, 401);
  assert.equal(calls.length, 1);
  assert.equal((await response.json()).data, null);
});

test('Login validates the request before contacting the backend', async () => {
  const { login, calls } = harness();
  for (const payload of [null, {}, { email: '', password: 'abc' }, { email: student.email, password: '' }, { email: student.email, password: 'abc', remember: 'yes' }]) {
    assert.equal((await login(payload)).status, 422);
  }
  assert.equal(calls.length, 0);
});

test('Cross-origin login and logout are rejected without backend calls or cookie writes', async () => {
  const { login, logout, calls } = harness({ origin: false });
  for (const response of [await login(), await logout()]) {
    assert.equal(response.status, 403);
    assert.equal(response.cookieWrites.length, 0);
  }
  assert.equal(calls.length, 0);
});

test('Logout clears only the portal cookie, preserving management authentication', async () => {
  const response = await harness().logout();
  assert.equal(response.status, 200);
  assert.equal(response.cookieWrites.length, 1);
  assert.equal(response.cookieWrites[0][0], 'dau_portal_session');
  assert.equal(response.cookieWrites[0][2].maxAge, 0);
});

test('Anonymous public pages do not require a backend authentication request', async () => {
  const { session, calls, cookieReads } = harness();
  assert.equal((await (await session()).json()).data, null);
  assert.equal(calls.length, 0);
  assert.deepEqual(cookieReads, ['dau_portal_session']);
});

test('Session validation reads the portal token and returns the authenticated student', async () => {
  const { session, calls, cookieReads } = harness({ cookie: 'portal-only-token' });
  const response = await session();
  assert.deepEqual((await response.json()).data, student);
  assert.deepEqual(cookieReads, ['dau_portal_session']);
  assert.equal(calls[0][2], 'portal-only-token');
  assert.equal(response.cookieWrites.length, 0);
});

test('Expired sessions are cleared but backend outages do not destroy a valid cookie', async () => {
  const expired = await harness({ cookie: 'expired', status: 401 }).session();
  assert.equal((await expired.json()).data, null);
  assert.equal(expired.cookieWrites[0][2].maxAge, 0);
  const unavailable = await harness({ cookie: 'valid', fail: true }).session();
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.cookieWrites.length, 0);
});

test('Network failures return a controlled error instead of a successful sign-in', async () => {
  const response = await harness({ fail: true }).login();
  assert.equal(response.status, 503);
  assert.equal(response.cookieWrites.length, 0);
});

test('Post-login destinations cannot redirect students externally or into admin routes', () => {
  const { portalReturnPath } = loadModule('ultis/portalNavigation.ts');
  assert.equal(portalReturnPath('/tra-cuu'), '/tra-cuu');
  for (const next of [null, undefined, '/', '/dashboard', '//example.org', 'https://example.org', '/\\example.org', '/tra-cuu?next=evil']) {
    assert.equal(portalReturnPath(next), '/');
  }
});
