import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/load-typescript.mjs';

const context = (documentId = '3', versionId = '7') => ({ params: Promise.resolve({ documentId, versionId }) });
const request = () => ({ signal: new AbortController().signal });
function proxy({ token = 'student', status = 200, file = {}, storageStatus = 200, body = '%PDF-test', headers = {}, fail = false, limit = 20 * 1024 * 1024 } = {}) {
  const calls = [], cookieNames = [], storageCalls = [];
  const route = loadModule('app/api/portal/documents/[documentId]/versions/[versionId]/pdf/route.ts', {
    'next/headers': { cookies: async () => ({ get: name => { cookieNames.push(name); return name === 'dau_portal_session' && token ? { value: token } : undefined; } }) },
    '@/ultis/portalSession': { PORTAL_SESSION_COOKIE: 'dau_portal_session', clearPortalSession: response => { response.headers.set('Set-Cookie', 'dau_portal_session=; Max-Age=0'); return response; } },
    '@/ultis/documentUpload': { DOCUMENT_MAX_FILE_SIZE: limit },
    '@/ultis/serverSession': {
      apiError: (status, message) => Response.json({ message }, { status, headers: { 'Cache-Control': 'private, no-store' } }),
      backendFetch: async (...args) => {
        calls.push(args);
        return Response.json({ message: 'storage_key=secret', data: { document_id: 3, version_id: 7, mime_type: 'application/pdf', size_bytes: 9, url: 'https://test.r2.cloudflarestorage.com/file?signed=1', ...file } }, { status });
      },
    },
  }, { Response, AbortSignal, TransformStream, fetch: async (...args) => {
    storageCalls.push(args);
    if (fail) throw new Error('network or redirect failure');
    return new Response(body, { status: storageStatus, headers });
  } });
  return { route, calls, cookieNames, storageCalls };
}

test('Student preview reauthorizes the current version through portal API and streams PDF without exposing credentials', async () => {
  const { route, calls, cookieNames, storageCalls } = proxy();
  const response = await route.GET(request(), context());
  assert.equal(await response.text(), '%PDF-test');
  assert.deepEqual(cookieNames, ['dau_portal_session']);
  assert.equal(calls[0][0], '/portal/documents/3/download-url');
  assert.equal(calls[0][2], 'student');
  assert.equal(storageCalls[0][1].headers, undefined);
  assert.equal(storageCalls[0][1].redirect, 'error');
  assert.equal(storageCalls[0][1].cache, 'no-store');
  assert.equal(response.headers.get('content-type'), 'application/pdf');
  assert.equal(response.headers.get('content-disposition'), 'inline');
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
});

test('Missing student session cannot use an admin session; invalid identifiers never reach backend', async () => {
  const absent = proxy({ token: null });
  assert.equal((await absent.route.GET(request(), context())).status, 401);
  assert.deepEqual(absent.cookieNames, ['dau_portal_session']);
  assert.equal(absent.calls.length, 0);
  for (const ids of [['0', '7'], ['3', '-1'], ['3', '9007199254740992'], ['../admin', '7']]) {
    const { route, calls } = proxy();
    assert.equal((await route.GET(request(), context(...ids))).status, 404);
    assert.equal(calls.length, 0);
  }
});

for (const status of [401, 403, 404, 409, 502]) {
  test(`Publication/access failure ${status} blocks storage and sanitizes backend errors`, async () => {
    const { route, storageCalls } = proxy({ status });
    const response = await route.GET(request(), context());
    assert.equal(response.status, status);
    assert.equal(storageCalls.length, 0);
    assert.ok(!(await response.text()).includes('secret'));
    assert.equal(response.headers.has('set-cookie'), status === 401);
    if (status === 401) assert.match(response.headers.get('set-cookie'), /^dau_portal_session=/);
  });
}

for (const [file, expected] of [
  [{ version_id: 8 }, 409], [{ document_id: 4 }, 502], [{ mime_type: 'text/html' }, 415],
  [{ size_bytes: 0 }, 413], [{ size_bytes: 21 * 1024 * 1024 }, 413],
  [{ url: 'http://test.r2.cloudflarestorage.com/file' }, 502], [{ url: 'https://evil.test/file' }, 502],
  [{ url: 'https://test.r2.cloudflarestorage.com.evil.test/file' }, 502],
  [{ url: 'https://user:password@test.r2.cloudflarestorage.com/file' }, 502],
  [{ url: 'https://test.r2.cloudflarestorage.com:8080/file' }, 502],
]) {
  test(`Invalid file metadata never reaches storage: ${JSON.stringify(file)}`, async () => {
    const { route, storageCalls } = proxy({ file });
    assert.equal((await route.GET(request(), context())).status, expected);
    assert.equal(storageCalls.length, 0);
  });
}

test('Storage outages, redirects and oversized responses fail safely', async () => {
  assert.equal((await proxy({ storageStatus: 403 }).route.GET(request(), context())).status, 502);
  assert.equal((await proxy({ fail: true }).route.GET(request(), context())).status, 503);
  assert.equal((await proxy({ headers: { 'Content-Length': '999' }, limit: 10 }).route.GET(request(), context())).status, 413);
  const response = await proxy({ limit: 10, body: '%PDF-too-large' }).route.GET(request(), context());
  await assert.rejects(response.text(), /exceeds preview limit/);
});

test('Portal PDF client preserves typed errors, no-store, cancellation and version expectation', async () => {
  const calls = [], controller = new AbortController();
  const client = loadModule('apis/portalDocumentApis.ts', {}, { fetch: async (...args) => {
    calls.push(args); return Response.json({ message: 'Phiên bản đã thay đổi' }, { status: 409 });
  } });
  await assert.rejects(client.getPortalPdf(3, 7, controller.signal), error => error.status === 409 && error.message === 'Phiên bản đã thay đổi');
  assert.equal(calls[0][0], '/api/portal/documents/3/versions/7/pdf');
  assert.equal(calls[0][1].cache, 'no-store');
  assert.equal(calls[0][1].signal, controller.signal);
  const success = loadModule('apis/portalDocumentApis.ts', {}, { fetch: async () => new Response('%PDF-test', { headers: { 'Content-Type': 'application/pdf' } }) });
  const blob = await success.getPortalPdf(3, 7, controller.signal);
  assert.equal(blob.type, 'application/pdf');
  assert.equal(await blob.text(), '%PDF-test');
});
