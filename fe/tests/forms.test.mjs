import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/load-typescript.mjs';

const uploadConfig = loadModule('ultis/documentUpload.ts');
const upload = loadModule('ultis/serverUpload.ts', { 'server-only': {}, './documentUpload': uploadConfig }, { Response, Blob, File, FormData });
const routes = loadModule('routes/index.ts');
function proxy({ token = 'admin-cookie', origin = true, status = 200, fail = false, portal = false } = {}) {
  const calls = [], cookiesRead = [];
  const route = loadModule(`app/api/${portal ? 'portal' : 'backend'}/[...path]/route.ts`, {
    'next/headers': { cookies: async () => ({ get: key => { cookiesRead.push(key); return token ? { value: token } : undefined; } }) },
    '@/ultis/portalSession': { PORTAL_SESSION_COOKIE: 'dau_portal_session', clearPortalSession: response => { response.headers.set('Set-Cookie', 'dau_portal_session=; Max-Age=0'); return response; } },
    '@/ultis/documentUpload': uploadConfig, '@/ultis/serverUpload': upload,
    '@/ultis/serverSession': {
      SESSION_COOKIE: 'regula_session', sameOrigin: () => origin,
      apiError: (status, message) => Response.json({ message }, { status }),
      jsonResponse: (body, status) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } }),
      clearSession: response => { response.headers.set('Set-Cookie', 'regula_session=; Max-Age=0'); return response; },
      backendFetch: async (...args) => { calls.push(args); if (fail) throw new Error('Network'); return Response.json({ data: { id: 12 }, message: 'private storage_key' }, { status }); },
    },
  }, { AbortSignal });
  async function call(method, path, payload, query = '') {
    const url = new URL(`https://portal.test/api/${portal ? 'portal' : 'backend'}/${path}${query}`);
    const request = new Request(url, { method, ...(payload === undefined ? {} : payload instanceof FormData ? { body: payload } : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }) });
    request.nextUrl = url;
    return route[method](request, { params: Promise.resolve({ path: path.split('/') }) });
  }
  return { call, calls, cookiesRead, route };
}
const mutations = [['POST', 'forms', { code: 'BM-1', title: 'Đơn' }], ['PATCH', 'forms/12', { instructions: null }],
  ['PUT', 'forms/12/documents', { document_ids: [2, 7] }], ['PATCH', 'forms/12/publish'], ['PATCH', 'forms/12/hide'],
  ['PATCH', 'forms/12/archive'], ['DELETE', 'forms/12'], ['POST', 'procedure-groups', { code: 'HP', name: 'Học phí' }],
  ['PATCH', 'procedure-groups/2', { is_active: false }], ['DELETE', 'procedure-groups/2']];

test('Management reads forward IDs, pagination and historical version selection with the manager cookie', async () => {
  const fixture = proxy();
  for (const path of ['forms', 'forms/12', 'forms/12/versions', 'forms/12/history', 'forms/12/download-url', 'procedure-groups', 'procedure-groups/2']) {
    const response = await fixture.call('GET', path, undefined, '?page=2&version_id=8');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(fixture.calls.at(-1)[0], `/${path}?page=2&version_id=8`);
  }
  assert.ok(fixture.cookiesRead.every(key => key === 'regula_session'));
});
test('All form and group mutations forward the exact method and payload', async () => {
  const fixture = proxy();
  for (const [method, path, payload] of mutations) {
    assert.equal((await fixture.call(method, path, payload)).status, 200);
    const [upstream, init, token] = fixture.calls.at(-1);
    assert.equal(upstream, `/${path}`); assert.equal(init.method, method); assert.equal(token, 'admin-cookie');
    assert.equal(init.body, payload === undefined ? undefined : JSON.stringify(payload));
  }
});
test('Mutation sessions and same-origin checks cannot be bypassed by the new paths', async () => {
  for (const [method, path, payload] of mutations) {
    const missing = proxy({ token: null });
    assert.equal((await missing.call(method, path, payload)).status, 401); assert.equal(missing.calls.length, 0);
    const foreign = proxy({ origin: false });
    assert.equal((await foreign.call(method, path, payload)).status, 403); assert.equal(foreign.calls.length, 0);
  }
});
test('Allowlist excludes arbitrary routes, invalid IDs and mutation of immutable versions/history', async () => {
  const fixture = proxy();
  for (const [method, path] of [['GET', 'forms/0'], ['GET', 'forms/-1'], ['GET', 'forms/12/storage-key'], ['POST', 'forms/12/history'],
    ['DELETE', 'forms'], ['DELETE', 'forms/12/versions'], ['PATCH', 'forms/12/versions/2'], ['PUT', 'forms/12'],
    ['GET', 'procedure-groups/2/versions'], ['PATCH', 'procedure-groups/2/publish']]) {
    assert.equal((await fixture.call(method, path, method === 'GET' ? undefined : {})).status, 404);
  }
  assert.equal(fixture.calls.length, 0);
});
test('Backend conflicts/validation pass through and expired sessions are cleared; writes are never retried', async () => {
  for (const status of [401, 403, 404, 409, 422]) {
    const fixture = proxy({ status });
    const response = await fixture.call('PATCH', 'forms/12', { code: 'DUPLICATE' });
    assert.equal(response.status, status); assert.equal(response.headers.has('set-cookie'), status === 401);
    assert.equal(fixture.calls.length, 1);
  }
  const fixture = proxy({ fail: true });
  assert.equal((await fixture.call('POST', 'forms', {})).status, 503); assert.equal(fixture.calls.length, 1);
});
function multipart(note = 'Cập nhật hướng dẫn') {
  const body = new FormData(); body.append('file', new File(['%PDF-1.7'], 'Đơn.pdf', { type: 'application/pdf' }));
  if (note !== null) body.append('change_note', note);
  return body;
}
test('Form upload preserves file and change note; document uploads still disallow extra fields', async () => {
  const fixture = proxy({ status: 201 });
  assert.equal((await fixture.call('POST', 'forms/12/versions', multipart())).status, 201);
  const form = fixture.calls[0][1].body;
  assert.equal(form.get('change_note'), 'Cập nhật hướng dẫn');
  assert.equal(form.get('file').name, 'Đơn.pdf');
  assert.equal(await form.get('file').text(), '%PDF-1.7');
  assert.equal((await fixture.call('POST', 'documents/12/versions', multipart())).status, 422);
  assert.equal(fixture.calls.length, 1);
});
test('Upload rejects duplicate notes, file notes, oversized notes, unknown fields and multiple files before upstream', async () => {
  for (const mutate of [body => body.append('change_note', 'duplicate'), body => body.set('change_note', new File(['x'], 'note.txt')),
    body => body.set('change_note', 'x'.repeat(2001)), body => body.append('form_id', '99'), body => body.append('file', new File(['%PDF-1.7'], 'second.pdf'))]) {
    const body = multipart(); mutate(body); const fixture = proxy();
    assert.equal((await fixture.call('POST', 'forms/12/versions', body)).status, 422); assert.equal(fixture.calls.length, 0);
  }
});
test('Upload timeout reports uncertain result rather than retrying and creating a duplicate version', async () => {
  const fixture = proxy({ fail: true });
  const response = await fixture.call('POST', 'forms/12/versions', multipart());
  assert.equal(response.status, 503); assert.match((await response.json()).message, /Refresh versions/); assert.equal(fixture.calls.length, 1);
});
test('Portal supports only published-form reads and reverse document links under the portal cookie', async () => {
  const fixture = proxy({ portal: true, token: 'student-cookie' });
  for (const path of ['forms', 'forms/filters', 'forms/12', 'forms/12/download-url', 'documents/5/forms']) {
    assert.equal((await fixture.call('GET', path)).status, 200);
    assert.equal(fixture.calls.at(-1)[0], `/portal/${path}`);
  }
  assert.ok(fixture.cookiesRead.every(key => key === 'dau_portal_session'));
  for (const path of ['forms/12/versions', 'forms/12/history', 'forms/12/publish', 'procedure-groups', 'forms/0']) assert.equal((await fixture.call('GET', path)).status, 404);
  for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) assert.equal(fixture.route[method], undefined);
});
test('Portal failure does not leak internal storage information and never uses a manager session', async () => {
  assert.equal((await proxy({ portal: true, token: null }).call('GET', 'forms')).status, 401);
  const response = await proxy({ portal: true, status: 401 }).call('GET', 'forms/12/download-url');
  assert.equal(response.status, 401); assert.doesNotMatch(await response.text(), /storage_key/);
  assert.match(response.headers.get('set-cookie'), /^dau_portal_session=/);
});
test('Portal login preserves form selection and filters but rejects external and management destinations', () => {
  const { portalReturnPath } = loadModule('ultis/portalNavigation.ts');
  const target = '/bieu-mau?form=12&procedure_group_id=3&subject_code=STUDENT&page=2';
  assert.equal(portalReturnPath(target), target);
  for (const path of ['/forms', '/bieu-mau/../forms', '//evil.test', '/bieu-mau?next=/forms', '/bieu-mau#evil']) assert.equal(portalReturnPath(path), '/');
});
test('Student filter parsing bounds pages and strings, rejects unsafe IDs, and never forwards private query fields', () => {
  const { readFormLookup } = loadModule('ultis/formLookup.ts');
  const result = readFormLookup(new URLSearchParams('page=9000000&form=12&procedure_group_id=-2&tag_id=9007199254740992&search=học+phí&version_id=3'));
  assert.equal(result.page, 1000000); assert.equal(result.selectedId, 12);
  assert.equal(result.filters.search, 'học phí'); assert.equal(result.filters.tag_id, undefined);
  assert.ok(!result.query.includes('version_id')); assert.ok(!result.query.includes('procedure_group_id'));
});
test('Form API client keeps metadata, links, version IDs and upload note scoped to the selected form', async () => {
  const calls = [];
  const api = Object.fromEntries(['get', 'post', 'patch', 'put', 'delete'].map(method => [method, async (...args) => { calls.push([method, ...args]); return { data: { data: { id: 12 } } }; }]));
  const client = loadModule('apis/formApis.ts', { '@/axios': api, '@/routes': routes, '@/ultis/documentUpload': uploadConfig }, { FormData });
  await client.createForm({ code: 'BM-1', title: 'Đơn' });
  assert.equal(calls.at(-1)[1], '/backend/forms');
  await client.linkFormDocuments(12, [3, 7]); assert.equal(JSON.stringify(calls.at(-1)[2]), '{"document_ids":[3,7]}');
  const signal = new AbortController().signal;
  await client.getFormDownload(12, 8, signal); assert.equal(calls.at(-1)[1], '/backend/forms/12/download-url'); assert.equal(calls.at(-1)[2].params.version_id, 8);
  await client.uploadFormVersion(12, new File(['%PDF-'], 'file.pdf'), '  Chỉnh sửa  ', () => {}, signal);
  assert.equal(calls.at(-1)[2].get('change_note'), 'Chỉnh sửa'); assert.equal(calls.at(-1)[3].signal, signal);
});
test('Form options load every page, including inactive records so existing selections remain readable', async () => {
  const calls = [];
  const api = { get: async (path, config) => { calls.push([path, config]); return { data: { data: [{ id: config.params.page }], meta: { totalPages: 2 } } }; } };
  const client = loadModule('apis/formApis.ts', { '@/axios': api, '@/routes': routes, '@/ultis/documentUpload': uploadConfig });
  const result = await client.getFormOptions(new AbortController().signal);
  assert.equal(calls.length, 6); assert.equal(result.groups.length, 2); assert.equal(result.units.length, 2); assert.equal(result.tags.length, 2);
});
test('Portal download client never chooses a historical version and propagates cancellation/expiry', async () => {
  const { PortalApiError } = loadModule('apis/portalDocumentApis.ts');
  const calls = [];
  const client = loadModule('apis/portalFormApis.ts', { '@/apis/portalDocumentApis': { PortalApiError } }, { fetch: async (...args) => { calls.push(args); return Response.json({ message: 'expired' }, { status: 401 }); } });
  const signal = new AbortController().signal;
  await assert.rejects(client.getPortalFormDownload(12, signal), error => error.status === 401);
  assert.equal(calls[0][0], '/api/portal/forms/12/download-url'); assert.equal(calls[0][1].signal, signal); assert.equal(calls[0][1].cache, 'no-store');
});
