import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/load-typescript.mjs';

const config = loadModule('ultis/studentImport.ts');
function harness({ cookie = 'manager-token', origin = true, status = 200, fail = false } = {}) {
  const calls = [], cookieNames = [];
  const session = {
    SESSION_COOKIE: 'regula_session', sameOrigin: () => origin,
    apiError: (status, message) => Response.json({ message }, { status }),
    jsonResponse: (data, status) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } }),
    clearSession: response => { response.headers.set('Set-Cookie', 'regula_session=; Max-Age=0'); return response; },
    backendFetch: async (...args) => { calls.push(args); if (fail) throw new Error('offline'); return Response.json({ data: { created: 2 } }, { status }); },
  };
  const cookies = { cookies: async () => ({ get: name => { cookieNames.push(name); return cookie ? { value: cookie } : undefined; } }) };
  const imports = { 'server-only': {}, 'next/headers': cookies, './serverSession': session, './studentImport': config };
  const { studentImportProxy } = loadModule('ultis/serverStudentImport.ts', imports, { Response, Blob, File, FormData, AbortSignal });
  const activation = loadModule('app/api/public/auth/activation/[[...action]]/route.ts', { '@/ultis/serverSession': session });
  const resend = loadModule('app/api/backend/users/[userId]/activation/resend/route.ts', { 'next/headers': cookies, '@/ultis/serverSession': session });
  return { calls, cookieNames, studentImportProxy, activation, resend };
}
function roster({ name = 'students.csv', content = 'student_code,full_name,email\n001,A,a@example.edu.vn', hash = 'a'.repeat(64) } = {}) {
  const form = new FormData(); form.append('file', new File([content], name));
  if (hash !== null) form.append('sha256', hash);
  return form;
}
const request = body => new Request('https://portal.test/api/import', { method: 'POST', body });

test('Preview and import forward the exact bounded file and use only the manager cookie', async () => {
  for (const preview of [true, false]) {
    const fixture = harness();
    const response = await fixture.studentImportProxy(request(roster()), preview);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /no-store/);
    const [path, init, token] = fixture.calls[0];
    assert.equal(path, `/users/students/import${preview ? '/preview' : ''}`);
    assert.equal(init.method, 'POST'); assert.equal(token, 'manager-token');
    assert.equal(init.body.get('file').name, 'students.csv');
    assert.match(await init.body.get('file').text(), /001,A/);
    assert.equal(init.body.get('sha256'), preview ? null : 'a'.repeat(64));
    assert.deepEqual(fixture.cookieNames, ['regula_session']);
  }
});
test('Import rejects missing sessions and foreign origins before reading files', async () => {
  for (const [options, status] of [[{ cookie: null }, 401], [{ origin: false }, 403]]) {
    const fixture = harness(options);
    assert.equal((await fixture.studentImportProxy(request(roster()), true)).status, status);
    assert.equal(fixture.calls.length, 0);
  }
});
test('Import requires preview digest and rejects unexpected fields and file types', async () => {
  for (const form of [roster({ hash: null }), roster({ hash: 'wrong' }), roster({ name: 'roster.exe' }), roster({ content: '' })]) {
    const fixture = harness();
    assert.equal((await fixture.studentImportProxy(request(form), false)).status, 422);
    assert.equal(fixture.calls.length, 0);
  }
  for (const mutate of [form => form.append('role', 'ADMIN'), form => form.append('file', new File(['x'], 'second.csv'))]) {
    const form = roster(); mutate(form); const fixture = harness();
    assert.equal((await fixture.studentImportProxy(request(form), true)).status, 422);
    assert.equal(fixture.calls.length, 0);
  }
});
test('Streaming size limit applies without Content-Length', async () => {
  const fixture = harness();
  const response = await fixture.studentImportProxy(request(roster({ content: 'x'.repeat(config.STUDENT_IMPORT_MAX_BYTES + 65537) })), false);
  assert.equal(response.status, 413); assert.equal(fixture.calls.length, 0);
});
test('Uncertain import is not retried and expired manager session is cleared', async () => {
  const failed = harness({ fail: true });
  assert.equal((await failed.studentImportProxy(request(roster()), false)).status, 503);
  assert.equal(failed.calls.length, 1);
  const expired = harness({ status: 401 });
  assert.match((await expired.studentImportProxy(request(roster()), false)).headers.get('set-cookie'), /Max-Age=0/);
});
test('CSV export escapes formulas and quotes', () => {
  assert.equal(config.safeCsvCell('00123'), '"00123"');
  assert.equal(config.safeCsvCell('=HYPERLINK("evil")'), '"\'=HYPERLINK(""evil"")"');
  assert.equal(config.safeCsvCell(' @SUM(1)'), '"\' @SUM(1)"');
});

const activationRequest = body => new Request('https://portal.test/api/public/auth/activation', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
test('Activation uses explicit token POST, no authenticated cookies and no identity overrides', async () => {
  const fixture = harness();
  const body = { token: 'x'.repeat(43), password: 'private-password', student_code: 'ATTACK', role: 'ADMIN' };
  for (const action of [[], ['inspect']]) {
    const response = await fixture.activation.POST(activationRequest(body), { params: Promise.resolve({ action }) });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control'), /no-store/);
    const [path, init, token] = fixture.calls.at(-1);
    assert.equal(path, `/auth/activation${action.length ? '/inspect' : ''}`);
    assert.equal(token, undefined);
    assert.deepEqual(JSON.parse(init.body), action.length ? { token: body.token } : { token: body.token, password: body.password });
  }
  assert.deepEqual(fixture.cookieNames, []);
});
test('Activation rejects invalid tokens, weak passwords, cross-origin requests and arbitrary actions', async () => {
  const fixture = harness();
  for (const body of [{}, { token: 'x' }, { token: 'x'.repeat(43), password: 'short' }, { token: 'x'.repeat(43), password: 'x'.repeat(129) }]) {
    assert.equal((await fixture.activation.POST(activationRequest(body), { params: Promise.resolve({}) })).status, 422);
  }
  assert.equal((await fixture.activation.POST(activationRequest({}), { params: Promise.resolve({ action: ['other'] }) })).status, 404);
  assert.equal(fixture.calls.length, 0);
  const foreign = harness({ origin: false });
  assert.equal((await foreign.activation.POST(activationRequest({}), { params: Promise.resolve({}) })).status, 403);
});
test('Resend preserves errors and requires management session and same-origin', async () => {
  const context = { params: Promise.resolve({ userId: '23' }) };
  const fixture = harness({ status: 429 });
  assert.equal((await fixture.resend.POST(request(), context)).status, 429);
  assert.equal(fixture.calls[0][0], '/users/23/activation/resend');
  assert.equal(fixture.calls[0][2], 'manager-token');
  assert.equal((await harness({ cookie: null }).resend.POST(request(), context)).status, 401);
  assert.equal((await harness({ origin: false }).resend.POST(request(), context)).status, 403);
});
