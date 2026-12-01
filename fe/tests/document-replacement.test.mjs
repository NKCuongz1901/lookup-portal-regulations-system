import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/load-typescript.mjs';

function proxy({ token = 'manager-session', origin = true, status = 200 } = {}) {
  const calls = [], cookiesRead = [];
  const route = loadModule('app/api/backend/[...path]/route.ts', {
    'next/headers': { cookies: async () => ({ get: name => { cookiesRead.push(name); return token ? { value: token } : undefined; } }) },
    '@/ultis/documentUpload': {}, '@/ultis/serverUpload': {},
    '@/ultis/serverSession': {
      SESSION_COOKIE: 'regula_session', sameOrigin: () => origin,
      apiError: (status, message) => Response.json({ message }, { status }),
      jsonResponse: (body, status) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } }),
      clearSession: response => { response.headers.set('Set-Cookie', 'regula_session=; Max-Age=0'); return response; },
      backendFetch: async (...args) => { calls.push(args); return Response.json({ data: { id: 12 }, message: 'Result' }, { status }); },
    },
  });
  return { route, calls, cookiesRead };
}
const context = (path = 'documents/12/replacement') => ({ params: Promise.resolve({ path: path.split('/') }) });
const payload = { target_document_id: 15, effective_on: '2027-01-01' };
const request = (body = payload, type = 'application/json') => new Request('http://localhost/api/backend/documents/12/replacement', {
  method: 'PUT', headers: { 'Content-Type': type }, body: JSON.stringify(body),
});

test('Replacement PUT preserves confirmed date and uses management session; DELETE removes only the relation', async () => {
  const { route, calls, cookiesRead } = proxy();
  const response = await route.PUT(request(), context());
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal(calls[0][0], '/documents/12/replacement');
  assert.equal(calls[0][1].method, 'PUT');
  assert.deepEqual(JSON.parse(calls[0][1].body), payload);
  assert.equal(calls[0][2], 'manager-session');
  assert.equal((await route.DELETE({}, context())).status, 200);
  assert.equal(calls[1][0], '/documents/12/replacement');
  assert.equal(calls[1][1].method, 'DELETE');
  assert.equal(calls[1][1].body, undefined);
  assert.deepEqual(cookiesRead, ['regula_session', 'regula_session']);
});

test('Both replacement mutations enforce authentication and same-origin protection', async () => {
  for (const method of ['PUT', 'DELETE']) {
    for (const [options, status] of [[{ token: null }, 401], [{ origin: false }, 403]]) {
      const { route, calls } = proxy(options);
      assert.equal((await route[method]({}, context())).status, status);
      assert.equal(calls.length, 0);
    }
  }
});

test('Replacement PUT is narrowly allowlisted and rejects malformed JSON bodies', async () => {
  const { route, calls } = proxy();
  for (const path of ['documents/12', 'documents/0/replacement', 'users/12/replacement', 'documents/12/replacement/extra', 'portal/documents/12/replacement']) {
    assert.equal((await route.PUT({}, context(path))).status, 404);
  }
  for (const body of [null, [], 'text']) assert.equal((await route.PUT(request(body), context())).status, 422);
  assert.equal((await route.PUT(request(payload, 'text/plain'), context())).status, 415);
  assert.equal(calls.length, 0);
});

test('Replacement errors remain visible and expired sessions clear only the management cookie', async () => {
  for (const method of ['PUT', 'DELETE']) {
    for (const status of [401, 403, 404, 409, 422, 503]) {
      const { route } = proxy({ status });
      const response = await route[method](request(), context());
      assert.equal(response.status, status);
      assert.equal(response.headers.has('set-cookie'), status === 401);
      if (status === 401) assert.match(response.headers.get('set-cookie'), /^regula_session=/);
    }
  }
});

test('Client calls replacement endpoint without changing document publication or deleting the document', async () => {
  const calls = [];
  const response = { data: { id: 12, validity: { status: 'replaced' } } };
  const client = loadModule('apis/documentApis.ts', {
    '@/axios': { __esModule: true, default: {
      put: async (...args) => { calls.push(['PUT', ...args]); return { data: response }; },
      delete: async (...args) => { calls.push(['DELETE', ...args]); return { data: response }; },
    } },
    '@/routes': { API_ROUTES: { documents: '/backend/documents' } }, '@/ultis/documentUpload': {},
  });
  assert.equal(await client.setDocumentReplacement(12, payload), response);
  assert.equal(await client.removeDocumentReplacement(12), response);
  assert.deepEqual(calls, [['PUT', '/backend/documents/12/replacement', payload], ['DELETE', '/backend/documents/12/replacement']]);
});
