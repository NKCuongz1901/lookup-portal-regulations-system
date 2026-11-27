import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/load-typescript.mjs';

function proxy({ token = 'student-cookie', status = 200, fail = false } = {}) {
  const calls = []; const cookiesRead = [];
  const route = loadModule('app/api/portal/[...path]/route.ts', {
    'next/headers': { cookies: async () => ({ get: name => { cookiesRead.push(name); return token ? { value: token } : undefined; } }) },
    '@/ultis/portalSession': { PORTAL_SESSION_COOKIE: 'dau_portal_session', clearPortalSession: response => { response.headers.set('Set-Cookie', 'dau_portal_session=; Max-Age=0'); return response; } },
    '@/ultis/serverSession': {
      apiError: (code, message) => Response.json({ message, data: null }, { status: code }),
      jsonResponse: (body, status) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } }),
      backendFetch: async (...args) => { calls.push(args); if (fail) throw new Error('Offline'); return Response.json({ data: [], message: 'internal storage_key secret' }, { status }); },
    },
  });
  return { calls, cookiesRead, read: (path = 'documents', query = '') => route.GET({ nextUrl: new URL(`https://portal.test/api/portal/${path}${query}`) }, { params: Promise.resolve({ path: path.split('/') }) }) };
}

test('Student BFF only forwards reads to portal endpoints using the portal cookie', async () => {
  const { read, calls, cookiesRead } = proxy();
  for (const path of ['documents', 'documents/filters', 'documents/12', 'documents/12/download-url']) {
    const response = await read(path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  assert.ok(cookiesRead.every(name => name === 'dau_portal_session'));
  assert.ok(calls.every(call => call[0].startsWith('/portal/documents') && call[2] === 'student-cookie'));
});

test('Missing portal session never falls back to management cookies', async () => {
  const { read, calls } = proxy({ token: null });
  assert.equal((await read()).status, 401);
  assert.equal(calls.length, 0);
});

test('Portal proxy does not expose management, historical versions, reviews or arbitrary routes', async () => {
  const { read, calls } = proxy();
  for (const path of ['users', 'documents/12/publish', 'documents/12/versions', 'documents/12/versions/1/pdf', 'extraction-runs/1', '../documents', 'documents/0', 'documents/-1', 'documents/filters/extra']) {
    assert.equal((await read(path)).status, 404);
  }
  assert.equal(calls.length, 0);
});

test('Search, paging and filters are forwarded without rewriting their values', async () => {
  const { read, calls } = proxy();
  const query = '?search=H%E1%BB%8Dc+ph%C3%AD&page=2&tag_id=3';
  await read('documents', query);
  assert.equal(calls[0][0], `/portal/documents${query}`);
});

test('Upstream errors are sanitized and expiry only clears the portal cookie', async () => {
  for (const status of [401, 403, 404, 409, 422, 502]) {
    const response = await proxy({ status }).read();
    assert.equal(response.status, status);
    assert.ok(!(await response.text()).includes('storage_key'));
    assert.equal(response.headers.has('set-cookie'), status === 401);
    if (status === 401) assert.match(response.headers.get('set-cookie'), /^dau_portal_session=/);
  }
  assert.equal((await proxy({ fail: true }).read()).status, 503);
});

test('Login preserves lookup selection and filters but rejects external and admin destinations', () => {
  const { portalReturnPath } = loadModule('ultis/portalNavigation.ts');
  const target = '/tra-cuu?search=hoc+phi&page=2&document=12';
  assert.equal(portalReturnPath(target), target);
  for (const target of ['//evil.test', '/tra-cuu/../dashboard', '/tra-cuu?next=https://evil.test', '/dashboard', '/tra-cuu#evil']) assert.equal(portalReturnPath(target), '/');
});

test('Portal client fetches current download with no version override and surfaces expired sessions', async () => {
  const calls = [];
  const client = loadModule('apis/portalDocumentApis.ts', {}, { fetch: async (...args) => { calls.push(args); return Response.json({ message: 'Expired' }, { status: 401 }); } });
  await assert.rejects(client.getPortalDownload(12), error => error.status === 401);
  assert.equal(calls[0][0], '/api/portal/documents/12/download-url');
  assert.equal(calls[0][1].cache, 'no-store');
});
