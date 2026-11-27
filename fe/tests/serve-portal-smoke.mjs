// Isolated UI smoke environment: no real database or authentication service.
// Run after npm run build, then visit http://127.0.0.1:3101.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const student = { id: 42, email: 'student@example.test', full_name: 'Sinh viên kiểm thử', student_code: 'TEST42', is_active: true, roles: ['STUDENT'] };
const token = 'portal-smoke-token-not-a-real-credential';
const backend = http.createServer(async (req, res) => {
  const reply = (status, data, message = 'OK') => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status_code: status, message, data, meta: null }));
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
  reply(404, null, 'Not found');
});
backend.listen(0, '127.0.0.1', () => {
  const apiPort = backend.address().port;
  const frontend = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', process.env.PORTAL_SMOKE_PORT || '3101'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, BACKEND_API_URL: `http://127.0.0.1:${apiPort}/api/v1` }, stdio: 'inherit',
  });
  console.log('Portal smoke only: student@example.test / portal-test-only');
  const stop = () => { frontend.kill('SIGTERM'); backend.close(); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  frontend.on('exit', code => { backend.close(); process.exitCode = code ?? 0; });
});
