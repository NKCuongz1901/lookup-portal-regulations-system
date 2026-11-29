import { portalPdfFixture } from './portal-pdf-fixture.mjs';
if (process.env.PORTAL_PDF_SMOKE !== '1') throw new Error('Portal R2 mock is only for the disposable smoke server');
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  if (String(input) === 'https://portal-smoke.r2.cloudflarestorage.com/student.pdf') {
    return new Response(portalPdfFixture, { headers: { 'Content-Type': 'application/pdf' } });
  }
  return originalFetch(input, init);
};
