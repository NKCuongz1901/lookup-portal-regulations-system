import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';

// Only run against serve_backend.py's disposable PostgreSQL schema.
const base = process.env.TEST_APP_URL || 'http://127.0.0.1:3100';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
async function session(role, portal = true) {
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

test('Real BFF and database: login gate, combined filters, bookmarks, account isolation and publication changes', async () => {
  const gate = await fetch(`${base}/tai-lieu-da-luu?kind=form&page=2`, { redirect: 'manual' });
  assert.equal(gate.status, 307);
  assert.match(gate.headers.get('location'), /dang-nhap\?next=/);
  const student = await session('student'), other = await session('staff'), manager = await session('admin', false);
  const page = await fetch(`${base}/tai-lieu-da-luu`, { headers: student });
  assert.equal(page.status, 200); assert.match(await page.text(), /Tài liệu đã lưu/);

  // Existing public document fixture has a file and subject STUDENT.
  const metadata = { applicable_subject_codes: ['STUDENT', 'K2026'], effective_from: '2020-01-01', effective_until: '2021-01-01' };
  assert.equal((await call('backend/documents/2', manager, 'PATCH', metadata)).status, 200);
  const filtered = await call('portal/documents?subject_code=K2026&validity_status=expired&itemsPerPage=1', student);
  assert.equal(filtered.status, 200);
  const filteredData = await filtered.json();
  assert.equal(filteredData.meta.total, 1); assert.equal(filteredData.data[0].id, 2);
  assert.equal(filteredData.data[0].validity.status, 'expired');
  const options = await (await call('portal/documents/filters', student)).json();
  assert.ok(options.data.subject_codes.includes('K2026'));

  const code = `SAVE-${randomUUID()}`;
  const created = await call('backend/forms', manager, 'POST', { code, title: 'Biểu mẫu đã lưu' });
  assert.equal(created.status, 201); const formId = (await created.json()).data.id;
  const upload = new FormData(); upload.append('file', new File(['%PDF-1.7\n%%EOF'], 'form.pdf', { type: 'application/pdf' }));
  assert.equal((await call(`backend/forms/${formId}/versions`, manager, 'POST', upload)).status, 201);
  assert.equal((await call(`backend/forms/${formId}/publish`, manager, 'PATCH')).status, 200);

  for (const [kind, id] of [['document', 2], ['form', formId]]) {
    const path = `portal/bookmarks/${kind}/${id}`;
    for (let index = 0; index < 2; index++) assert.equal((await call(path, student, 'PUT')).status, 200);
    const detail = await (await call(`portal/${kind}s/${id}`, student)).json();
    assert.equal(detail.data.is_bookmarked, true);
    const otherDetail = await (await call(`portal/${kind}s/${id}`, other)).json();
    assert.equal(otherDetail.data.is_bookmarked, false);
  }
  let saved = await (await call('portal/bookmarks?itemsPerPage=1', student)).json();
  assert.equal(saved.meta.total, 2); assert.equal(saved.data.length, 1);
  assert.equal(saved.data[0].kind, 'form');
  assert.equal((await (await call('portal/bookmarks', other)).json()).meta.total, 0);
  assert.equal((await call(`portal/bookmarks/form/${formId}`, { ...student, Origin: 'https://evil.invalid' }, 'DELETE')).status, 403);
  assert.equal((await call('portal/bookmarks', manager)).status, 401); // Admin cookie cannot replace the portal cookie.
  assert.equal((await call(`portal/bookmarks/form/${formId}?user_id=1`, student, 'PUT')).status, 422);

  const freshSession = await session('student');
  assert.equal((await (await call('portal/bookmarks', freshSession)).json()).meta.total, 2);
  assert.equal((await call(`backend/forms/${formId}/hide`, manager, 'PATCH')).status, 200);
  saved = await (await call('portal/bookmarks', student)).json();
  assert.equal(saved.meta.total, 1); assert.equal(saved.data[0].kind, 'document');
  assert.equal((await call(`portal/bookmarks/form/${formId}`, student, 'PUT')).status, 404);
  assert.equal((await call(`backend/forms/${formId}/publish`, manager, 'PATCH')).status, 200);
  assert.equal((await (await call('portal/bookmarks?kind=form', student)).json()).meta.total, 1);
  for (const [kind, id] of [['document', 2], ['form', formId]]) {
    assert.equal((await call(`portal/bookmarks/${kind}/${id}`, student, 'DELETE')).status, 200);
    assert.equal((await (await call(`portal/${kind}s/${id}`, student)).json()).data.is_bookmarked, false);
  }
  assert.equal((await (await call('portal/bookmarks', student)).json()).meta.total, 0);
});
