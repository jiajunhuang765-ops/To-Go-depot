// Writes a customer's answers and signature onto the blank certificate in seed/certificate.pdf.
// That file is the Comptroller's form 01-339, first page, with one empty object set aside for this text.
import { readFileSync } from 'node:fs';
import { layout, placeSignature } from './public/certificate.js';

const BLANK = readFileSync(new URL('./seed/certificate.pdf', import.meta.url)), OBJECT = 8;
const n = x => Number(x.toFixed(2));
const quoted = text => '(' + text.replace(/[\\()]/g, '\\$&') + ')';

export function certificatePdf(values, seller, date, strokes) {
  const words = layout(values, seller, date).map(({ text, x, y, size }) => `BT /Fill ${size} Tf ${n(x)} ${n(y)} Td ${quoted(text.replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '?'))} Tj ET`);
  const ink = placeSignature(strokes).map(s => s.map(([x, y], i) => `${n(x)} ${n(y)} ${i ? 'l' : 'm'}`).join(' ') + ' S');
  const body = Buffer.from(['q 0 0 .35 rg', ...words, '0 0 .35 RG 1.1 w 1 J 1 j', ...ink, 'Q'].join('\n'), 'latin1');
  // A PDF can be changed by adding to its end: the new object, then a list of what is new.
  const tail = BLANK.toString('latin1'), before = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(tail)[1], trailer = /trailer\s*<<([^]*?)>>\s*startxref/.exec(tail)[1];
  const object = Buffer.concat([Buffer.from(`\n${OBJECT} 0 obj\n<< /Length ${body.length} >>\nstream\n`), body, Buffer.from('\nendstream\nendobj\n')]);
  const place = String(BLANK.length + 1).padStart(10, '0');
  return Buffer.concat([BLANK, object, Buffer.from(`xref\n0 1\n0000000000 65535 f \n${OBJECT} 1\n${place} 00000 n \ntrailer\n<<${trailer} /Prev ${before} >>\nstartxref\n${BLANK.length + object.length}\n%%EOF\n`)]);
}
