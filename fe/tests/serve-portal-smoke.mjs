// Isolated UI smoke environment: no real database or authentication service.
// Run after npm run build, then visit http://127.0.0.1:3101.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { portalPdfFixture } from './helpers/portal-pdf-fixture.mjs';

const student = { id: 42, email: 'student@example.test', full_name: 'Sinh viên kiểm thử', student_code: 'TEST42', is_active: true, roles: ['STUDENT'] };
const token = 'portal-smoke-token-not-a-real-credential';
const kind = { id: 1, name: 'Quy chế' };
const unit = { id: 1, name: 'Phòng Đào tạo' };
const tag = { id: 1, name: 'Sinh viên' };
const documents = Array.from({ length: 12 }, (_, index) => ({
  id: index + 1, code: `QC-${String(index + 1).padStart(3, '0')}/DAU`,
  title: index === 0 ? 'Quy định về học phí và chính sách hỗ trợ sinh viên' : index === 1 ? 'Quy chế đào tạo trình độ đại học' : `Hướng dẫn thủ tục học vụ dành cho sinh viên — mục ${index + 1}`,
  document_type: kind, issuing_unit: unit, tags: [tag], issue_date: '2026-09-01',
  effective_from: '2026-09-01', effective_until: null, academic_year: '2026-2027',
}));
const backend = http.createServer(async (req, res) => {
  const reply = (status, data, message = 'OK', meta = null) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status_code: status, message, data, meta }));
  };
  if (req.url === '/api/v1/auth/login' && req.method === 'POST') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    let body;
    try { body = JSON.parse(raw); } catch { return reply(422, null, 'Invalid body'); }
    if (body.email !== student.email || body.password !== 'portal-test-only') return reply(401, null, 'Invalid credentials');
    return reply(200, { access_token: token, token_type: 'bearer', expires_in: 1800 });
  }
  if (req.url === '/api/v1/auth/me' && req.method === 'GET') {
    return req.headers.authorization === `Bearer ${token}` ? reply(200, student) : reply(401, null, 'Unauthorized');
  }
  const url = new URL(req.url, 'http://smoke.test');
  if (url.pathname.startsWith('/api/v1/portal/documents') && req.method === 'GET') {
    if (req.headers.authorization !== `Bearer ${token}`) return reply(401, null, 'Unauthorized');
    if (url.pathname.endsWith('/filters')) return reply(200, { document_types: [kind], issuing_units: [unit], tags: [tag], academic_years: ['2026-2027'] });
    const match = url.pathname.match(/\/documents\/(\d+)(\/download-url)?$/);
    if (match) {
      const doc = documents.find(row => row.id === Number(match[1]));
      if (!doc) return reply(404, null, 'Not found');
      const file = { original_name: `document-${doc.id}.${doc.id === 2 ? 'docx' : 'pdf'}`, mime_type: doc.id === 2 ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf', size_bytes: portalPdfFixture.length };
      if (match[2]) {
        // Document 3 exercises the error/retry UI; others use a synthetic PDF.
        if (doc.id === 3) return reply(502, null, 'Storage unavailable in isolated UI smoke');
        return reply(200, { document_id: doc.id, version_id: 20 + doc.id, file_name: file.original_name, mime_type: file.mime_type, size_bytes: file.size_bytes, url: 'https://portal-smoke.r2.cloudflarestorage.com/student.pdf', expires_in: 60 });
      }
      return reply(200, { ...doc, description: 'Dữ liệu thử nghiệm giao diện, không phải văn bản do Nhà trường ban hành.', applicable_subject_codes: ['STUDENT'], published_at: '2026-09-01T00:00:00Z',
        current_version: { id: 20 + doc.id, version_number: 2, file } });
    }
    if (url.pathname === '/api/v1/portal/documents') {
      const search = (url.searchParams.get('search') || '').toLocaleLowerCase();
      const filtered = documents.filter(row => `${row.title} ${row.code}`.toLocaleLowerCase().includes(search) &&
        ['document_type_id', 'issuing_unit_id', 'tag_id'].every(key => !url.searchParams.has(key) || url.searchParams.get(key) === '1') &&
        (!url.searchParams.has('academic_year') || url.searchParams.get('academic_year') === row.academic_year));
      const page = Number(url.searchParams.get('page') || 1), size = Number(url.searchParams.get('itemsPerPage') || 10);
      return reply(200, filtered.slice((page - 1) * size, page * size), 'OK', { page, itemsPerPage: size, total: filtered.length, totalPages: Math.ceil(filtered.length / size) });
    }
  }
  reply(404, null, 'Not found');
});
backend.listen(0, '127.0.0.1', () => {
  const apiPort = backend.address().port;
  const frontend = spawn(process.execPath, ['--import', fileURLToPath(new URL('./helpers/mock-portal-r2.mjs', import.meta.url)), 'node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', process.env.PORTAL_SMOKE_PORT || '3101'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, PORTAL_PDF_SMOKE: '1', BACKEND_API_URL: `http://127.0.0.1:${apiPort}/api/v1` }, stdio: 'inherit',
  });
  console.log('Portal smoke only: student@example.test / portal-test-only');
  const stop = () => { frontend.kill('SIGTERM'); backend.close(); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  frontend.on('exit', code => { backend.close(); process.exitCode = code ?? 0; });
});
