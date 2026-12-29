// Shared by the server and the browser, so both always return the same results.

export const norm = s => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const squash = s => norm(s).replace(/[^\p{L}\p{N}]/gu, '');
export const words = q => norm(q).split(/\s+/).filter(Boolean);

// Every word must appear in the product code or the description.
// Codes also match without their punctuation: "ckc16" finds "C-KC16".
// Exact code first, then codes that start with the query, codes that contain it, descriptions.
// English and Chinese text are both searched, whichever version of the site is open.
export function find(products, query) {
  const ws = words(query);
  if (!ws.length) return products;
  const whole = squash(query);
  const ranked = [];
  for (const p of products) {
    const tight = squash(p.code);
    const text = norm(p.code) + ' ' + norm(p.desc) + ' ' + norm(p.descZh);
    const inCode = whole && tight.includes(whole);
    const inText = ws.every(w => text.includes(w) || (squash(w).length > 1 && tight.includes(squash(w))));
    if (!inCode && !inText) continue;
    ranked.push([tight === whole ? 0 : inCode && tight.startsWith(whole) ? 1 : inCode ? 2 : 3, p]);
  }
  // Chinese has no spaces between words, so 黑色圆形 should still find 圆形黑色餐盒.
  if (!ranked.length && /\p{Script=Han}/u.test(query)) {
    const parts = ws.flatMap(w => w.match(/\p{Script=Han}|\P{Script=Han}+/gu));
    return products.filter(p => { const text = [p.code, p.desc, p.descZh].map(norm).join(' '); return parts.every(w => text.includes(w)); });
  }
  return ranked.sort((a, b) => a[0] - b[0]).map(r => r[1]);
}

export const slug = code => norm(code).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
export const productPath = p => `/product/${p.id}/${slug(p.code)}`;
export const categoryPath = c => `/category/${c.id}/${slug(c.name)}`;
