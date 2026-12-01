import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';

// Requires tests/run-forms-smoke.sh. Never target application data.
const base = process.env.TEST_APP_URL || 'http://127.0.0.1:3100';
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname));
async function session(role, portal = false) {
  const response = await fetch(`${base}/api/${portal ? 'public/' : ''}auth/login`, {
    method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `test-${role}@example.com`, password: 'Regula-test-only-2026!' }),
  });
  assert.equal(response.status, 200);
  return { Cookie: response.headers.get('set-cookie').split(';')[0], Origin: base };
}
async function call(path, headers, method = 'GET', body) {
  return fetch(`${base}/api/${path}`, { method, headers: { ...headers, ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}) });
}
for (const role of ['admin', 'staff']) test(`${role}: actual FE BFF → BE → PostgreSQL form lifecycle and student visibility`, async () => {
  const manager = await session(role), student = await session('student', true);
  const code = `UI-${randomUUID()}`;
  const group = await call('backend/procedure-groups', manager, 'POST', { code, name: 'Nhóm kiểm thử UI' });
  assert.equal(group.status, 201); const groupId = (await group.json()).data.id;
  const create = await call('backend/forms', manager, 'POST', { code, title: 'Đơn kiểm thử FE đầy đủ', procedure_group_id: groupId, applicable_subject_codes: ['STUDENT'] });
  assert.equal(create.status, 201); const id = (await create.json()).data.id;
  const path = `backend/forms/${id}`, portal = `portal/forms/${id}`;
  assert.equal((await call(portal, student)).status, 404);
  assert.equal((await call(`${path}/publish`, manager, 'PATCH')).status, 409);
  const file = () => { const body = new FormData(); body.append('file', new File(['%PDF-1.7\n%%EOF'], 'Đơn kiểm thử.pdf', { type: 'application/pdf' })); body.append('change_note', 'Ghi chú bản mới'); return body; };
  const first = await call(`${path}/versions`, manager, 'POST', file());
  assert.equal(first.status, 201); const firstId = (await first.json()).data.id;
  assert.equal((await call(`${path}/documents`, manager, 'PUT', { document_ids: [2] })).status, 200);
  assert.equal((await call(`${path}/publish`, manager, 'PATCH')).status, 200);
  const detail = await call(portal, student); assert.equal(detail.status, 200);
  const text = await detail.text(); assert.ok(!text.includes('storage_key')); assert.ok(text.includes('expired'));
  const reverse = await call(`portal/documents/2/forms?search=${code}`, student);
  assert.equal((await reverse.json()).data[0].id, id);
  const download = await call(`${portal}/download-url`, student);
  assert.equal(download.status, 200); assert.equal((await download.json()).data.version_id, firstId);
  assert.equal((await call(`${portal}/download-url?version_id=${firstId}`, student)).status, 422);
  assert.equal((await call(`${path}/versions`, manager, 'POST', file())).status, 201);
  assert.equal((await call(portal, student)).status, 404);
  assert.equal((await call(`${path}/download-url?version_id=${firstId}`, manager)).status, 200);
  assert.equal((await call(`${path}/publish`, manager, 'PATCH')).status, 200);
  assert.equal((await call(path, manager, 'PATCH', { instructions: 'Hướng dẫn mới' })).status, 200);
  assert.equal((await call(`${path}/hide`, manager, 'PATCH')).status, 200);
  assert.equal((await call(`${portal}/download-url`, student)).status, 404);
  assert.equal((await call(`${path}/archive`, manager, 'PATCH')).status, 200);
  assert.equal((await call(path, manager, 'DELETE')).status, 200);
  const events = (await (await call(`${path}/history`, manager)).json()).data;
  assert.equal(events[0].action, 'delete'); assert.ok(events.some(event => event.action === 'link_documents'));
  assert.equal((await call(`backend/procedure-groups/${groupId}`, manager, 'DELETE')).status, 409);
  assert.equal((await call(`backend/procedure-groups/${groupId}`, manager, 'PATCH', { is_active: false })).status, 200);
  assert.equal((await call(`backend/procedure-groups/${groupId}`, manager)).status, 200);
  // Even a portal token manually put in a manager cookie cannot grant API permissions.
  const forged = { ...student, Cookie: student.Cookie.replace('dau_portal_session=', 'regula_session=') };
  assert.equal((await call('backend/forms', forged)).status, 403);
  for (const page of ['/forms', '/procedure-groups']) assert.equal((await fetch(base + page, { headers: manager })).status, 200);
  assert.equal((await fetch(base + '/bieu-mau', { headers: student })).status, 200);
});
test('Unauthenticated form deep links redirect through student login and preserve selection', async () => {
  const response = await fetch(`${base}/bieu-mau?form=1&subject_code=STUDENT`, { redirect: 'manual' });
  const location = response.headers.get('location');
  if (location) assert.match(decodeURIComponent(location), /dang-nhap\?next=\/bieu-mau\?form=1&subject_code=STUDENT/);
  else assert.match(await response.text(), /dang-nhap/); // streamed App Router redirect
});
