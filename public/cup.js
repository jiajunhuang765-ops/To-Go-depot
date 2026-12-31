// The rules of a cup design, shared by the design page and the server: which cups can be printed,
// how big their print area is, and how a picture is brought down to three flat colors.

export const MAX_INKS = 3;
export const ART = 2400; // width in pixels of the print file, which goes once around the cup

// Milk tea cups of 90, 95 and 98 mm: PP90-16, PET98-24... Lids and other sizes have no such code.
export function cupOf(product) {
  const m = /^(?:PP|PET)\s*(90|95|98)\s*-\s*(\d{2})(?!\d)/i.exec(product?.code || '');
  if (!m) return null;
  const R = m[1] / 20 - .2, r = R * .7, full = m[2] * 29.57 * 1.1; // cm and ml; the height follows from what it holds
  const tall = full * 3 / (Math.PI * (R * R + R * r + r * r));
  return { mm: +m[1], oz: +m[2], R, r, tall, height: Math.round(ART * tall * .8 / (Math.PI * (R + r)) / 4) * 4 };
}

export const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
// How different two colors look, from 0 to 255.
export const apart = (a, b) => Math.sqrt((2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2) / 9);

// Finds up to three colors in a picture and gives every pixel one of them, or none (0).
// background: 'all' leaves out the background color everywhere, 'edge' only around the logo, 'keep' prints it.
export function reduce(px, w, h, background = 'all') {
  const n = w * h, at = i => [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]], solid = i => px[i * 4 + 3] > 127;
  const border = []; for (let x = 0; x < w; x++) border.push(x, n - w + x); for (let y = 0; y < h; y++) border.push(y * w, y * w + w - 1);
  // colors that are close together are counted as one group
  const group = pixels => {
    const bins = new Map();
    for (const i of pixels) { const c = at(i), key = (c[0] >> 4) << 8 | (c[1] >> 4) << 4 | c[2] >> 4, b = bins.get(key) || [0, 0, 0, 0]; b[0] += c[0]; b[1] += c[1]; b[2] += c[2]; b[3]++; bins.set(key, b); }
    return [...bins.values()].map(b => ({ c: [b[0] / b[3], b[1] / b[3], b[2] / b[3]], n: b[3] })).sort((a, b) => b.n - a.n);
  };
  let clear = 0; for (let i = 0; i < n; i++) if (!solid(i)) clear++;
  let bg = null;
  if (background !== 'keep' && clear < n * .02) { const top = group(border)[0].c; if (border.filter(i => apart(at(i), top) < 30).length > border.length * .5) bg = top; }
  const flood = open => { // everything that can be reached from the border
    const seen = new Uint8Array(n), todo = [];
    const visit = i => { if (!seen[i] && open(i)) { seen[i] = 1; todo.push(i); } };
    border.forEach(visit);
    while (todo.length) { const i = todo.pop(), x = i % w; if (x) visit(i - 1); if (x < w - 1) visit(i + 1); if (i >= w) visit(i - w); if (i < n - w) visit(i + w); }
    return seen;
  };
  const isBg = i => bg && apart(at(i), bg) < 14, outside = background === 'edge' && bg ? flood(isBg) : null;
  const left = i => !solid(i) || (outside ? outside[i] : isBg(i));
  // the soft pixels along an edge are blends, not colors of the logo
  const step = (i, j) => Math.abs(px[i * 4] - px[j * 4]) + Math.abs(px[i * 4 + 1] - px[j * 4 + 1]) + Math.abs(px[i * 4 + 2] - px[j * 4 + 2]) + Math.abs(px[i * 4 + 3] - px[j * 4 + 3]);
  const flat = i => { const x = i % w; return !(x && step(i, i - 1) > 30 || x < w - 1 && step(i, i + 1) > 30 || i >= w && step(i, i - w) > 30 || i < n - w && step(i, i + w) > 30); };
  let kept = []; for (let i = 0; i < n; i++) if (!left(i)) kept.push(i);
  const calm = kept.filter(flat), bins = group(calm.length > kept.length * .05 ? calm : kept), total = bins.reduce((s, b) => s + b.n, 0);
  if (!total) return { map: new Uint8Array(n), inks: [] };
  let inks = [bins[0].c];
  while (inks.length < MAX_INKS) {
    let best = null, most = 0;
    for (const b of bins) { const d = Math.min(...inks.map(c => apart(c, b.c))), near = d > 32 ? bins.reduce((s, o) => s + (apart(o.c, b.c) < 24 ? o.n : 0), 0) : 0; if (near > total * .004 && Math.sqrt(near) * d > most) { most = Math.sqrt(near) * d; best = b; } }
    if (!best) break;
    inks.push(best.c);
  }
  const nearest = (c, list) => { let k = 0, d = 1e9; list.forEach((o, j) => { const e = apart(c, o); if (e < d) { d = e; k = j; } }); return [k, d]; };
  for (let turn = 0; turn < 8; turn++) {
    const sums = inks.map(() => [0, 0, 0, 0]);
    for (const b of bins) { const s = sums[nearest(b.c, inks)[0]]; for (let k = 0; k < 3; k++) s[k] += b.c[k] * b.n; s[3] += b.n; }
    inks = inks.map((c, k) => sums[k][3] ? sums[k].slice(0, 3).map(v => v / sums[k][3]) : c);
  }
  // print the shade each group has most of, not a muddy average
  const share = inks.map(() => null); for (const b of bins) { const k = nearest(b.c, inks)[0]; share[k] ??= b.c; } // most common first
  inks = inks.map((c, k) => share[k] || c);
  // clear pixels first; the soft ones then take the color of the nearest clear one
  const map = new Uint8Array(n).fill(9), all = bg ? [...inks, bg] : inks; let edge = [];
  const ground = c => bg && apart(c, bg) <= nearest(c, inks)[1]; // the background wins a tie with a color of the logo
  const over = outside && flood(i => !solid(i) || ground(at(i)));
  for (let i = 0; i < n; i++) {
    if (!solid(i)) { map[i] = 0; edge.push(i); continue; }
    const c = at(i), d = nearest(c, all)[1];
    if (d < 45 || flat(i)) { map[i] = (outside ? over[i] : ground(c)) ? 0 : nearest(c, inks)[0] + 1; edge.push(i); }
  }
  while (edge.length) {
    const next = [];
    for (const i of edge) { const x = i % w; for (const j of [x ? i - 1 : i, x < w - 1 ? i + 1 : i, i >= w ? i - w : i, i < n - w ? i + w : i]) if (map[j] === 9) { map[j] = map[i]; next.push(j); } }
    edge = next;
  }
  const count = new Array(MAX_INKS + 1).fill(0); for (let i = 0; i < n; i++) { if (map[i] === 9) map[i] = 0; count[map[i]]++; }
  const order = inks.map((c, k) => k + 1).filter(k => count[k]).sort((a, b) => count[b] - count[a]), to = [0, 0, 0, 0]; order.forEach((k, j) => { to[k] = j + 1; });
  for (let i = 0; i < n; i++) map[i] = to[map[i]];
  return { map, inks: order.map(k => hex(inks[k - 1])) };
}

// Gives a new logo's colors a place among the design's three. Taken places are never changed.
export function fit(colors, inks, used) {
  const out = [...inks], busy = new Set(used), mine = new Set();
  const slots = colors.map(color => {
    const c = rgb(color), by = list => list.sort((a, b) => apart(c, rgb(out[a])) - apart(c, rgb(out[b])))[0];
    const same = by([...busy].filter(k => !mine.has(k)));
    let k = same !== undefined && apart(c, rgb(out[same])) < 20 ? same : [0, 1, 2].find(k => !busy.has(k));
    if (k === undefined) k = same ?? by([0, 1, 2]);
    if (!busy.has(k)) out[k] = color;
    busy.add(k); mine.add(k);
    return k;
  });
  return { inks: out, slots };
}

// The print file travels as four pixels to a byte: 0 is nothing, 1 to 3 are the colors.
export function pack(map, w, h) {
  const row = Math.ceil(w / 4), out = new Uint8Array(row * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * row + (x >> 2)] |= map[y * w + x] << (6 - 2 * (x & 3));
  return out;
}
