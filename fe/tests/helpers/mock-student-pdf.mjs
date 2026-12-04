import { readFile } from 'node:fs/promises';
if (process.env.STUDENT_EXTRACTION_SMOKE !== '1' || !process.env.STUDENT_EXTRACTION_PDF_PATH) throw new Error('Student PDF mock requires an explicit disposable smoke environment');
const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  if (String(input) === 'https://student-review.r2.cloudflarestorage.com/source.pdf') {
    const content = await readFile(process.env.STUDENT_EXTRACTION_PDF_PATH);
    return new Response(content, { headers: { 'Content-Type': 'application/pdf', 'Content-Length': String(content.length) } });
  }
  return originalFetch(input, init);
};
