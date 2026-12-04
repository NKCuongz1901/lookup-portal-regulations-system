import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';

// Requires STUDENT_EXTRACTION_SMOKE in the disposable test server, never live data.
const base = process.env.TEST_APP_URL || 'http://127.0.0.1:3100';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname));
async function login(role, portal) {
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

test('Staff confirmation → student four groups and exact source PDF → revoked/hidden/new-version protection', async () => {
  const student = await login('student', true), staff = await login('staff', false);
  const listed = await (await call('portal/documents?search=STUDENT-REVIEW-SMOKE', student)).json();
  assert.equal(listed.meta.total, 1);
  const id = listed.data[0].id;
  const docPath = `portal/documents/${id}`, api = `${docPath}/extraction-results`;
  const detail = await (await call(docPath, student)).json();
  const versionId = detail.data.current_version.id;
  const runs = await (await call(`backend/document-versions/${versionId}/extraction-runs`, staff)).json();
  const fields = (await (await call(`backend/extraction-runs/${runs.data[0].id}/fields`, staff)).json()).data;
  assert.equal(fields.length, 4);
  const read = async () => {
    const response = await call(api, student); assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store'); return (await response.json()).data;
  };
  assert.ok((await read()).groups.every(group => group.items.length === 0));
  const deadline = fields.find(field => field.field_key === 'deadline');
  for (const field of fields) {
    const payload = { action: field === deadline ? 'correct' : 'approve', expected_revision: 0, idempotency_key: randomUUID(),
      ...(field === deadline ? { corrected_value: '20/12/2026', note: 'PRIVATE STAFF NOTE' } : {}) };
    assert.equal((await call(`backend/extracted-fields/${field.id}/reviews`, staff, 'POST', payload)).status, 200);
  }
  const results = await read();
  assert.equal(results.version_id, versionId);
  assert.deepEqual(results.groups.map(group => group.field_key), ['deadline', 'obligation', 'applicable_subject', 'legal_basis']);
  assert.ok(results.groups.every(group => group.items.length === 1));
  assert.equal(results.groups[0].items[0].value, '20/12/2026');
  assert.equal(results.groups[0].items[0].evidences[0].quote, '15/12/2026');
  const source = results.groups[1].items[0].evidences[0];
  assert.equal(source.page_number, 3);
  assert.doesNotMatch(JSON.stringify(results), /PRIVATE STAFF NOTE|normalized_value|rule_id|storage_key|reviewer_name/);
  const pdf = await call(`${docPath}/versions/${results.version_id}/pdf`, student);
  assert.equal(pdf.status, 200); assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  const bytes = Buffer.from(await pdf.arrayBuffer());
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  assert.match(bytes.toString(), /\/Count 5\b/); // All evidence pages belong to this exact current file.
  assert.equal((await call(`${api}?version_id=${versionId}`, student)).status, 422);
  assert.equal((await call(`backend/extraction-runs/${runs.data[0].id}/fields`, student)).status, 401);
  assert.equal((await call(`backend/extracted-fields/${deadline.id}/reviews`, staff, 'POST', {
    action: 'reject', expected_revision: 1, idempotency_key: randomUUID(), note: 'Withdraw',
  })).status, 200);
  assert.equal((await read()).groups[0].items.length, 0);
  assert.equal((await call(`backend/documents/${id}/hide`, staff, 'PATCH')).status, 200);
  assert.equal((await call(api, student)).status, 404);
  assert.equal((await call(`${docPath}/versions/${versionId}/pdf`, student)).status, 404);
  assert.equal((await call(`backend/documents/${id}/publish`, staff, 'PATCH')).status, 200);
  const upload = new FormData(); upload.append('file', new File([bytes], 'new-version.pdf', { type: 'application/pdf' }));
  assert.equal((await call(`backend/documents/${id}/versions`, staff, 'POST', upload)).status, 201);
  assert.equal((await call(api, student)).status, 404); // New upload needs explicit republication.
  assert.equal((await call(`backend/documents/${id}/publish`, staff, 'PATCH')).status, 200);
  const current = await read();
  assert.notEqual(current.version_id, versionId); assert.ok(current.groups.every(group => group.items.length === 0));
  assert.equal((await call(`${docPath}/versions/${versionId}/pdf`, student)).status, 409);
});
