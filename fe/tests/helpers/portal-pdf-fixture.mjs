// Two-page synthetic PDF, generated locally without private documents or R2.
const content = page => `BT /F1 22 Tf 50 760 Td (DAU - Student document preview) Tj 0 -50 Td /F1 16 Tf (Page ${page} of 2) Tj 0 -40 Td (Synthetic test document - not an official regulation.) Tj ET`;
const stream = text => `<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`;
const objects = [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', stream(content(1)), stream(content(2)),
];
let text = '%PDF-1.7\n';
const offsets = [0];
objects.forEach((object, index) => { offsets.push(Buffer.byteLength(text)); text += `${index + 1} 0 obj\n${object}\nendobj\n`; });
const xref = Buffer.byteLength(text);
text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
text += offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
text += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
export const portalPdfFixture = Buffer.from(text);
