import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-typescript.mjs';

function proxy({ token = 'student-cookie', status = 200 } = {}) {
  const calls = [];
  const route = loadModule('app/api/portal/[...path]/route.ts', {
    'next/headers': { cookies: async () => ({ get: key => { assert.equal(key, 'dau_portal_session'); return token ? { value: token } : undefined; } }) },
    '@/ultis/portalSession': { PORTAL_SESSION_COOKIE: 'dau_portal_session', clearPortalSession: response => { response.headers.set('Set-Cookie', 'dau_portal_session=; Max-Age=0'); return response; } },
    '@/ultis/serverSession': {
      apiError: (status, message) => Response.json({ message }, { status }),
      jsonResponse: (body, status) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } }),
      backendFetch: async (...args) => { calls.push(args); return Response.json({ data: {}, message: 'INTERNAL MODEL ERROR' }, { status }); },
    },
  });
  return { calls, read: (path = 'documents/12/extraction-results', search = '') => route.GET(
    { nextUrl: new URL(`https://portal.test/api/portal/${path}${search}`) }, { params: Promise.resolve({ path: path.split('/') }) }) };
}

test('Student extraction endpoint forwards only the public document-scoped read and portal cookie', async () => {
  const fixture = proxy();
  const response = await fixture.read();
  assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(fixture.calls[0][0], '/portal/documents/12/extraction-results'); assert.equal(fixture.calls[0][2], 'student-cookie');
  for (const path of ['forms/12/extraction-results', 'documents/0/extraction-results', 'documents/12/extraction-results/1',
    'documents/12/versions/4/extraction-results', 'extraction-runs/3/fields', 'extracted-fields/3/reviews']) assert.equal((await fixture.read(path)).status, 404);
  assert.equal(fixture.calls.length, 1);
  const absent = proxy({ token: null });
  assert.equal((await absent.read()).status, 401); assert.equal(absent.calls.length, 0);
});

test('Expired/hidden/error responses never leak extraction internals', async () => {
  for (const status of [401, 403, 404, 422, 500]) {
    const response = await proxy({ status }).read();
    assert.equal(response.status, status); assert.doesNotMatch(await response.text(), /INTERNAL/);
    assert.equal(response.headers.has('set-cookie'), status === 401);
  }
});

test('Client never selects a historical version and rejects results that belong to another PDF', async () => {
  for (const [document_id, version_id] of [[12, 4], [13, 4], [12, 5], [12, null]]) {
    const calls = [];
    const client = loadModule('apis/portalDocumentApis.ts', {}, { fetch: async (...args) => {
      calls.push(args); return Response.json({ data: { document_id, version_id, groups: [] } });
    } });
    const signal = new AbortController().signal;
    const request = client.getPortalExtractionResults(12, 4, signal);
    if (document_id === 12 && version_id === 4) assert.equal((await request).data.version_id, 4);
    else await assert.rejects(request, error => error.status === 409);
    assert.equal(calls[0][0], '/api/portal/documents/12/extraction-results');
    assert.equal(calls[0][1].signal, signal); assert.equal(calls[0][1].cache, 'no-store');
  }
});

const evidence = { id: 31, page_number: 3, section_title: 'Điều 5', quote: 'Nộp hồ sơ trước ngày 15/12/2026.' };
const field = { id: 21, value: '20/12/2026', reviewed_at: '2026-12-03T00:00:00Z', evidences: [evidence] };
const payload = { document_id: 12, version_id: 4, version_number: 2, groups: [
  { field_key: 'deadline', items: [field] }, { field_key: 'obligation', items: [] },
  { field_key: 'applicable_subject', items: [] }, { field_key: 'legal_basis', items: [] },
] };
function screen({ result = payload, error, loading = false, isPdf = true } = {}) {
  const buttons = [], selections = [], refreshes = [];
  const element = (tag) => ({ children }) => React.createElement(tag, null, children);
  const Button = props => { buttons.push(props); return React.createElement('button', { 'aria-label': props['aria-label'] }, props.children); };
  const Empty = ({ description }) => React.createElement('p', null, description);
  const Alert = ({ title, action }) => React.createElement('div', { role: 'alert' }, title, action);
  const icons = Object.fromEntries(['CalendarOutlined', 'CheckCircleOutlined', 'FileSearchOutlined', 'ReloadOutlined', 'SafetyCertificateOutlined', 'TeamOutlined', 'UnorderedListOutlined'].map(name => [name, () => null]));
  const { default: Component } = loadModule('Container/PublicPortal/StudentExtractionResults.tsx', {
    react: React, 'react/jsx-runtime': jsxRuntime,
    antd: { Alert, Button, Empty, Skeleton: () => null, Space: element('span'), Tag: element('span') }, '@ant-design/icons': icons,
    '@/apis/portalDocumentApis': { getPortalExtractionResults: () => {} },
    '@/hooks/usePortalResource': () => ({ loading, error, data: result ? { data: result } : undefined, reload: () => refreshes.push('results') }),
    '@/ultis/format': { formatDate: value => value.slice(0, 10) }, './PortalFailure': ({ error }) => React.createElement('p', null, error.message),
    './StudentExtractionResults.module.scss': {},
  });
  const html = renderToStaticMarkup(React.createElement(Component, { documentId: 12, versionId: 4, isPdf, returnPath: '/tra-cuu?document=12',
    reloadDetail: () => refreshes.push('detail'), onOpenEvidence: (...args) => selections.push(args) }));
  return { html, buttons, selections, refreshes };
}

test('Student UI renders four groups, corrected value, original evidence and opens the exact selected page', () => {
  const ui = screen();
  for (const title of ['Hạn chót', 'Nghĩa vụ', 'Đối tượng áp dụng', 'Căn cứ pháp lý']) assert.ok(ui.html.includes(title));
  assert.match(ui.html, /20\/12\/2026/); assert.match(ui.html, /15\/12\/2026/);
  const button = ui.buttons.find(button => button['aria-label'] === 'Xem bằng chứng ở trang 3 trong PDF');
  assert.ok(button); button.onClick();
  assert.equal(ui.selections[0][0].id, 21); assert.equal(ui.selections[0][1].page_number, 3); assert.equal(ui.selections[0][1].id, 31);
  ui.buttons.find(button => button.children === 'Làm mới').onClick();
  assert.deepEqual(ui.refreshes, ['results']);
});

test('All evidence occurrences can open their own page; null-page and DOCX evidence never guess page 1', () => {
  const result = structuredClone(payload);
  result.groups[0].items[0].evidences.push({ ...evidence, id: 32, page_number: 7 }, { ...evidence, id: 33, page_number: null });
  const ui = screen({ result });
  const links = ui.buttons.filter(button => button['aria-label']);
  assert.equal(links.length, 2); links[1].onClick(); assert.equal(ui.selections[0][1].page_number, 7);
  assert.match(ui.html, /Chưa xác định được trang nguồn/);
  const docx = screen({ isPdf: false });
  assert.equal(docx.buttons.filter(button => button['aria-label']).length, 0); assert.match(docx.html, /Tải file gốc/);
});

test('Missing approvals, changed versions and hostile PDF text render safely without stale values', () => {
  const empty = structuredClone(payload); empty.groups.forEach(group => { group.items = []; });
  const ui = screen({ result: empty });
  assert.match(ui.html, /Chưa có thông tin đã được xác nhận cho phiên bản này/); assert.doesNotMatch(ui.html, /20\/12\/2026/);
  const changed = screen({ error: { status: 409, message: 'Phiên bản đã thay đổi' } });
  assert.doesNotMatch(changed.html, /20\/12\/2026/);
  changed.buttons[0].onClick(); assert.deepEqual(changed.refreshes, ['detail']);
  const hostile = structuredClone(payload); hostile.groups[0].items[0].value = '<script>alert(1)</script>';
  hostile.groups[0].items[0].evidences[0].quote = '<img src=x onerror=alert(1)>';
  const escaped = screen({ result: hostile }).html;
  assert.doesNotMatch(escaped, /<script>|<img/); assert.match(escaped, /&lt;script&gt;/);
});
