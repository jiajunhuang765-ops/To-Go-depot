// Texas resale certificate (form 01-339): what has to be filled in and where it goes on the page.
// Shared, so the certificate a customer sees while typing is the same as the PDF the server makes.

export const PAD = { width: 600, height: 180 }; // the box a customer signs in
export const STATES = 'TX AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN UT VT VA WA WV WI WY'.split(' ');
const LIMITS = { first: 60, last: 60, title: 40, email: 120, phone: 30, restaurant: 100, company: 100, street: 120, city: 60, state: 2, zip: 10, permit: 30, items: 300, business: 220 };
const PRINTED = ['title', 'phone', 'company', 'street', 'city', 'items', 'business']; // these go on the English form

export function clean(input) {
  const out = {};
  for (const [key, max] of Object.entries(LIMITS)) out[key] = String(input?.[key] ?? '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim().slice(0, max).trim();
  out.permit = out.permit.replace(/\D/g, '');
  return out;
}
// Which fields still need something, and the sentence in text.js that says what.
export function problems(v) {
  const bad = {};
  for (const key of Object.keys(LIMITS)) if (!v[key] && key !== 'email') bad[key] = 'needThis';
  for (const key of PRINTED) if (!bad[key] && !/^[\x20-\x7e\u00a0-\u00ff]+$/.test(v[key])) bad[key] = 'englishOnly';
  if (!bad.phone && v.phone.replace(/\D/g, '').length < 10) bad.phone = 'badPhone';
  if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) bad.email = 'badEmail';
  if (!bad.state && !STATES.includes(v.state)) bad.state = 'needThis';
  if (!bad.zip && !/^\d{5}(-\d{4})?$/.test(v.zip)) bad.zip = 'badZip';
  if (v.permit.length !== 11) bad.permit = 'badPermit';
  return bad;
}
// The store's address is typed on one or more lines: the last part is the city, state and ZIP code.
export function sellerOf({ name = '', address = '' }) {
  const lines = address.split('\n').map(s => s.trim()).filter(Boolean), one = lines.length === 1 && /^([^,]+),\s*(.+)$/.exec(lines[0]);
  return one ? { name, street: one[1], city: one[2] } : { name, street: lines.slice(0, -1).join(', ') || lines[0] || '', city: lines.length > 1 ? lines.at(-1) : '' };
}

// Widths of Helvetica's letters from space to ~, in thousandths of the text size.
const WIDTHS = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);
const widthOf = (text, size) => [...text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')].reduce((sum, c) => sum + (WIDTHS[c.charCodeAt(0) - 32] ?? 700), 0) * size / 1000;
function wrap(text, width, size) {
  const lines = ['']; 
  for (const word of text.split(' ')) for (const [i, part] of (word.match(/.{1,60}/g) || []).entries()) {
    const next = lines.at(-1) + (lines.at(-1) && !i ? ' ' : '') + part;
    if (widthOf(next, size) <= width) lines[lines.length - 1] = next; else lines.push(part);
  }
  return lines;
}
// Every piece of text with its place on the page, in points from the bottom left.
export function layout(v, seller, date) {
  const out = [];
  const put = (text, x, y, width, rows = 1, step = 0) => {
    text = String(text || ''); if (!text) return;
    let size = 10.5, lines;
    while ((lines = wrap(text, width, size)).length > rows && size > 5) size -= .5;
    lines.slice(0, rows).forEach((line, i) => out.push({ text: line, x, y: y - i * step, size }));
  };
  put(v.company, 48, 687.500, 348); put(v.phone, 404, 687.500, 176); put(v.street, 48, 663.500, 530);
  put([v.city, [v.state, v.zip].filter(Boolean).join(' ')].filter(Boolean).join(', '), 48, 639.500, 530);
  [...(v.permit || '')].slice(0, 11).forEach((digit, i) => out.push({ text: digit, x: 47 + 14.420 * (i + .5) - 3, y: 608.500, size: 11 }));
  put(seller.name, 76, 494.500, 490); put(seller.street, 116, 464.700, 450); put(seller.city, 134, 437.500, 430);
  put(v.items, 48, 385.700, 510, 4, 12.300); put(v.business, 46, 297, 515, 3, 12.200);
  put(v.title, 284, 80.500, 185); put(date, 479, 80.500, 100);
  return out;
}
// A signature is a list of strokes, each a list of [x, y] inside PAD. This keeps only what can be drawn.
export function cleanSignature(strokes) {
  let left = 8000;
  return (Array.isArray(strokes) ? strokes.slice(0, 200) : []).map(s => (Array.isArray(s) ? s : []).filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && left-- > 0)
    .map(([x, y]) => [Math.max(0, Math.min(PAD.width, x)), Math.max(0, Math.min(PAD.height, y))])).filter(s => s.length);
}
export function isSigned(strokes) {
  let ink = 0;
  for (const s of strokes) for (let i = 1; i < s.length; i++) ink += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
  return ink > 60; // more than a dot or a slip of the finger
}
// The same strokes, fitted above the signature line on the form.
export function placeSignature(strokes) {
  const all = strokes.flat(); if (!all.length) return [];
  const [xs, ys] = [0, 1].map(k => all.map(p => p[k])), [x0, y0] = [Math.min(...xs), Math.min(...ys)], w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
  const k = Math.min(.32, 196 / Math.max(w, 1), 21 / Math.max(h, 1));
  return strokes.map(s => (s.length > 1 ? s : [s[0], s[0]]).map(([x, y]) => [76 + (x - x0) * k, 78 + (y0 + h - y) * k]));
}
