import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/load-typescript.mjs';

function proxy({ token = 'student-cookie', origin = true, status = 200, offline = false } = {}) {
  const calls = [], cookiesRead = [];
  const { proxyBookmarks } = loadModule('ultis/portalBookmarkProxy.ts', {
    'server-only': {},
    'next/headers': { cookies: async () => ({ get: key => { cookiesRead.push(key); return token ? { value: token } : undefined; } }) },
    './portalSession': { PORTAL_SESSION_COOKIE: 'dau_portal_session', clearPortalSession: response => { response.headers.set('Set-Cookie', 'dau_portal_session=; Max-Age=0'); return response; } },
    './serverSession': {
      sameOrigin: () => origin,
      apiError: (status, message) => Response.json({ message }, { status }),
      jsonResponse: (body, status) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } }),
      backendFetch: async (...args) => { calls.push(args); if (offline) throw new Error('Offline'); return Response.json({ data: [], message: 'internal storage_key secret' }, { status }); },
    },
  });
  const imports = { '@/ultis/portalBookmarkProxy': { proxyBookmarks } };
  const reads = loadModule('app/api/portal/bookmarks/route.ts', imports);
  const writes = loadModule('app/api/portal/bookmarks/[kind]/[targetId]/route.ts', imports);
  return { calls, cookiesRead, call: (method = 'GET', kind = 'document', targetId = '12', query = '') => {
    const request = { nextUrl: new URL(`https://portal.test/api/portal/bookmarks${query}`) };
    return method === 'GET' ? reads.GET(request) : writes[method](request, { params: Promise.resolve({ kind, targetId }) });
  } };
}

test('Bookmark BFF forwards only account-scoped list and idempotent mutations using the portal cookie', async () => {
  const fixture = proxy();
  assert.equal((await fixture.call('GET', undefined, undefined, '?kind=form&page=2&search=hoc')).status, 200);
  assert.equal(fixture.calls[0][0], '/portal/bookmarks?kind=form&page=2&search=hoc');
  for (const kind of ['document', 'form']) for (const method of ['PUT', 'DELETE']) {
    const response = await fixture.call(method, kind);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const [path, init, token] = fixture.calls.at(-1);
    assert.equal(path, `/portal/bookmarks/${kind}/12`);
    assert.equal(init.method, method); assert.equal(init.body, undefined); assert.equal(token, 'student-cookie');
  }
  assert.ok(fixture.cookiesRead.every(key => key === 'dau_portal_session'));
});

test('Bookmark mutations reject foreign origin, missing session and arbitrary target paths before forwarding', async () => {
  for (const method of ['PUT', 'DELETE']) {
    for (const options of [{ token: null }, { origin: false }]) {
      const fixture = proxy(options);
      assert.equal((await fixture.call(method)).status, options.token === null ? 401 : 403);
      assert.equal(fixture.calls.length, 0);
    }
    for (const [kind, id] of [['users', '12'], ['document', '0'], ['document', '-1'], ['document', '12/publish'], ['form', '../12']]) {
      const fixture = proxy();
      assert.equal((await fixture.call(method, kind, id)).status, 404); assert.equal(fixture.calls.length, 0);
    }
  }
  const missing = proxy({ token: null });
  assert.equal((await missing.call()).status, 401); assert.equal(missing.calls.length, 0);
});

test('Bookmark failures are sanitized, clear expired portal sessions, and never retry writes', async () => {
  for (const status of [401, 403, 404, 422, 500]) {
    const fixture = proxy({ status });
    const response = await fixture.call('PUT');
    assert.equal(response.status, status); assert.doesNotMatch(await response.text(), /storage_key|secret/);
    assert.equal(response.headers.has('set-cookie'), status === 401); assert.equal(fixture.calls.length, 1);
  }
  const offline = proxy({ offline: true });
  assert.equal((await offline.call('DELETE')).status, 503); assert.equal(offline.calls.length, 1);
});

test('Client bookmarks persist server-side and distinguish overlapping document/form IDs', async () => {
  const errors = loadModule('apis/portalDocumentApis.ts');
  const calls = [];
  const { setBookmark, listBookmarks } = loadModule('apis/bookmarkApis.ts', { './portalDocumentApis': errors }, {
    fetch: async (...args) => { calls.push(args); return Response.json({ data: { is_bookmarked: args[1].method === 'PUT' } }); },
  });
  assert.equal((await setBookmark('document', 12, true)).data.is_bookmarked, true);
  assert.equal(calls.at(-1)[0], '/api/portal/bookmarks/document/12');
  await setBookmark('form', 12, false);
  assert.equal(calls.at(-1)[0], '/api/portal/bookmarks/form/12'); assert.equal(calls.at(-1)[1].method, 'DELETE');
  const signal = new AbortController().signal;
  await listBookmarks('page=2', signal);
  assert.equal(calls.at(-1)[0], '/api/portal/bookmarks?page=2'); assert.equal(calls.at(-1)[1].signal, signal);
  assert.ok(calls.every(call => call[1].cache === 'no-store' && call[1].body === undefined));
});

test('Lookup keeps exact subject codes, all five validity filters, bounded pagination and safe IDs', () => {
  const { readDocumentLookup, validityOptions } = loadModule('ultis/documentLookup.ts');
  for (const { value } of validityOptions) {
    const subject = 'Sinh viên chương trình đào tạo chính quy';
    const result = readDocumentLookup(new URLSearchParams({ validity_status: value, subject_code: subject, page: '2', document: '12', tag_id: '3' }));
    assert.equal(result.filters.subject_code, subject); assert.equal(result.filters.validity_status, value);
    const query = new URLSearchParams(result.query);
    assert.equal(query.get('subject_code'), subject); assert.equal(query.get('validity_status'), value); assert.equal(query.get('page'), '2');
    assert.equal(result.selectedId, 12); assert.ok(!query.has('document'));
  }
  const invalid = readDocumentLookup(new URLSearchParams('validity_status=published&page=9000000&tag_id=9007199254740992&issuing_unit_id=-1&user_id=5&document=0'));
  assert.equal(invalid.page, 1000000); assert.equal(invalid.selectedId, undefined);
  assert.deepEqual(Object.keys(invalid.filters), []); assert.ok(!invalid.query.includes('user_id'));
});

test('Login returns to saved documents or exact lookup filters without accepting external redirects', () => {
  const { portalReturnPath } = loadModule('ultis/portalNavigation.ts');
  for (const path of ['/tai-lieu-da-luu', '/tai-lieu-da-luu?kind=form&page=2&form=3', '/tra-cuu?subject_code=STUDENT&validity_status=expired&document=12']) assert.equal(portalReturnPath(path), path);
  for (const path of ['/tai-lieu-da-luu?user_id=2', '/tai-lieu-da-luu?next=//evil.test', '//evil.test', '/tai-lieu-da-luu/../dashboard', '/tai-lieu-da-luu#x']) assert.equal(portalReturnPath(path), '/');
});
