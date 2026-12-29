import { createServer } from 'node:http';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { IMAGE_NAME, Invalid, openCatalog } from './catalog.js';
import { icon } from './public/icons.js';
import { categoryPath, find, productPath } from './public/search.js';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const PAGE = 60;
const DAY = 864e5;
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };
const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fill = (html, values) => html.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key] ?? '');
const short = s => { const t = s.replace(/\s+/g, ' '); return t.length > 155 ? t.slice(0, 154).trimEnd() + '…' : t; };

export function createStore({ dataDir, password, storeName: firstName = 'To-Go Depot', siteUrl = '' }) {
  if (!password || password.length < 12) throw new Error('Set ADMIN_PASSWORD to a password of at least 12 characters.');
  mkdirSync(dataDir, { recursive: true });
  const catalog = openCatalog(dataDir);
  const details = () => { const d = catalog.details(); return { ...d, name: d.name || firstName }; };

  // ---- admin session: a signed cookie. Changing the password signs everyone out.
  const secretFile = join(dataDir, 'secret');
  if (!existsSync(secretFile)) writeFileSync(secretFile, randomBytes(32).toString('hex'), { mode: 0o600 });
  const key = createHmac('sha256', readFileSync(secretFile, 'utf8')).update('session:' + password).digest();
  const sign = v => createHmac('sha256', key).update(v).digest('hex');
  const same = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
  const isAdmin = req => {
    const m = /(?:^|;\s*)store_admin=(\d+)\.([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '');
    return !!m && Number(m[1]) > Date.now() && same(m[2], sign(m[1]));
  };
  const cookie = (req, value, seconds) => `store_admin=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}` + (req.headers['x-forwarded-proto']?.split(',')[0].trim() === 'https' ? '; Secure' : '');
  let failures = [];

  // ---- templates and static files, read once at start
  const page = readFileSync(join(HERE, 'views/page.html'), 'utf8');
  const login = readFileSync(join(HERE, 'views/login.html'), 'utf8');
  const files = new Map(['app.js', 'search.js', 'icons.js', 'style.css', 'icon.svg', 'outfit.woff2', 'outfit-license.txt'].map(name => {
    const body = readFileSync(join(HERE, 'public', name));
    return ['/' + name, { body, zip: name.endsWith('.woff2') ? null : gzipSync(body), type: TYPES[extname(name)], etag: `"${createHash('sha256').update(body).digest('hex').slice(0, 20)}"` }];
  }));

  function send(req, res, status, type, body, headers = {}) {
    const zip = Buffer.byteLength(body) > 1000 && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const out = zip ? gzipSync(body) : Buffer.from(body);
    res.writeHead(status, { ...HEADERS, 'Content-Type': type, 'Content-Length': out.length, 'Cache-Control': 'private, no-cache', Vary: 'Accept-Encoding, Cookie', ...(zip && { 'Content-Encoding': 'gzip' }), ...headers });
    res.end(req.method === 'HEAD' ? undefined : out);
  }
  const html = (req, res, status, body, headers) => send(req, res, status, 'text/html; charset=utf-8', body, headers);
  const json = (req, res, status, body, headers) => send(req, res, status, 'application/json', JSON.stringify(body), headers);
  const go = (res, to, headers = {}) => { res.writeHead(303, { ...HEADERS, Location: to, 'Cache-Control': 'no-store', ...headers }); res.end(); };

  function readBody(req, limit) {
    return new Promise((ok, no) => {
      const parts = []; let size = 0;
      req.on('data', d => { size += d.length; if (size <= limit) parts.push(d); else if (size > limit * 4) req.destroy(); });
      req.on('end', () => size > limit ? no(Object.assign(new Error('too large'), { status: 413 })) : ok(Buffer.concat(parts)));
      req.on('error', no);
      req.on('close', () => no(Object.assign(new Error('closed'), { status: 413 })));
    });
  }

  const img = (p, attrs = '') => `<img src="/images/${esc(p.image)}" alt="${esc(p.code)}"${attrs}>`;
  const card = (p, i) => `<li data-id="${p.id}"><a class="card" href="${esc(productPath(p))}"><span class="pic">${img(p, i > 7 ? ' loading="lazy"' : '')}</span><span class="code">${esc(p.code)}</span><span class="desc">${esc(p.desc)}</span></a><div class="qty"></div></li>`;
  const tile = c => `<li><a href="${esc(categoryPath(c))}">${icon(c.icon)}<span>${esc(c.name)}</span></a></li>`;
  const origin = req => siteUrl || `${req.headers['x-forwarded-proto']?.split(',')[0].trim() === 'https' ? 'https' : 'http'}://${req.headers.host || 'localhost'}`;

  function showPage(req, res, { product = null, category = null, q = '', missing = false, order = false }) {
    const store = details(), storeName = store.name;
    const products = catalog.all(), categories = catalog.categories(), admin = isAdmin(req);
    const hits = category ? products.filter(p => p.cats.includes(category.id)) : find(products, q);
    const home = !product && !category && !q && !order;
    const url = esc(origin(req) + (product ? productPath(product) : category ? categoryPath(category) : order ? '/list' : '/'));
    const title = product ? `${product.code} | ${storeName}` : category ? `${category.name} | ${storeName}` : order ? `My list | ${storeName}` : q ? `“${q}” | ${storeName}` : storeName;
    const about = product ? short(product.desc) : category ? `${category.name} from ${storeName}. Search by product code or description.` : `Browse cups, lids, straws and takeout supplies at ${storeName}. Search by product code or description.`;
    const data = { admin, store, categories, products };
    html(req, res, missing ? 404 : 200, fill(page, {
      title: esc(title), about: esc(about), store: esc(storeName), q: esc(q), url,
      robots: q || missing || order ? '<meta name="robots" content="noindex">' : '',
      ogimage: product ? `<meta property="og:image" content="${esc(origin(req))}/images/${esc(product.image)}">` : '',
      listhide: product || order ? 'hidden' : '', orderhide: order ? '' : 'hidden', herohide: home ? '' : 'hidden', catshide: home && (categories.length || admin) ? '' : 'hidden', cats: categories.map(tile).join(''), backhide: category ? '' : 'hidden', itemhide: product ? '' : 'hidden',
      heading: category ? esc(category.name) : q ? `Results for “${esc(q)}”` : 'All products',
      count: products.length ? `${q ? hits.length + ' of ' : ''}${category ? hits.length : products.length} product${(category ? hits : products).length === 1 ? '' : 's'}` : '',
      grid: hits.slice(0, PAGE).map(card).join(''),
      notehide: hits.length ? 'hidden' : '',
      notehead: missing ? 'That product isn’t here' : q && products.length ? `No match for “${esc(q)}”` : category && products.length ? 'Nothing in this category yet' : 'No products yet',
      notetext: missing ? 'It may have been removed. Try searching for it.' : q && products.length ? 'Check the spelling, or try fewer words.' : 'Check back soon.',
      itempic: product ? img(product) : '', itemcode: product ? esc(product.code) : '', itemdesc: product ? esc(product.desc) : '',
      data: JSON.stringify(data).replace(/</g, '\\u003c'),
    }));
  }
  const showLogin = (req, res, status = 200, error = '') => html(req, res, status, fill(login, { store: esc(details().name), error: esc(error), errorhide: error ? '' : 'hidden' }));

  async function api(req, res, path) {
    // A custom header can't be sent from another website without permission, which blocks forged requests.
    if (req.headers['x-store'] !== '1') return json(req, res, 403, { error: 'Not allowed.' });
    if (!isAdmin(req)) return json(req, res, 401, { error: 'Your login has expired.' });
    if (path === '/api/images' && req.method === 'POST') return json(req, res, 201, { image: catalog.saveImage(await readBody(req, 10e6)) });
    const id = Number(/^\/api\/products\/(\d{1,15})$/.exec(path)?.[1] || 0);
    if ((path === '/api/categories' || path === '/api/details') && req.method === 'PUT') {
      let input;
      try { input = JSON.parse(await readBody(req, 1e5)); } catch (e) { if (e.status) throw e; return json(req, res, 400, { error: 'Bad request.' }); }
      if (path === '/api/details') return json(req, res, 200, { details: catalog.saveDetails(input) });
      const categories = catalog.saveCategories(input);
      return json(req, res, 200, { categories, products: catalog.all() });
    }
    if (id && req.method === 'DELETE') return catalog.remove(id) ? json(req, res, 200, {}) : json(req, res, 404, { error: 'That product was already deleted.' });
    if ((id && req.method === 'PUT') || (path === '/api/products' && req.method === 'POST')) {
      let input;
      try { input = JSON.parse(await readBody(req, 1e5)); } catch (e) { if (e.status) throw e; return json(req, res, 400, { error: 'Bad request.' }); }
      const product = id ? catalog.update(id, input) : catalog.add(input);
      return product ? json(req, res, id ? 200 : 201, { product }) : json(req, res, 404, { error: 'That product was deleted.' });
    }
    json(req, res, 404, { error: 'Not found.' });
  }

  async function handle(req, res) {
    if (!URL.canParse(req.url, 'http://x')) return send(req, res, 400, 'text/plain', 'Bad request');
    const url = new URL(req.url, 'http://x'), path = url.pathname;
    if (path.startsWith('/api/')) return api(req, res, path);

    if (path === '/admin' && req.method === 'POST') {
      const given = new URLSearchParams((await readBody(req, 1e4)).toString()).get('password') || '';
      const now = Date.now();
      failures = failures.filter(t => now - t < 60e3);
      if (failures.length >= 30) return showLogin(req, res, 429, 'Too many attempts. Wait a minute, then try again.');
      if (!same(given, password)) { failures.push(now); return showLogin(req, res, 401, 'That password isn’t right.'); }
      const until = String(now + 30 * DAY);
      return go(res, '/', { 'Set-Cookie': cookie(req, `${until}.${sign(until)}`, 30 * 86400) });
    }
    if (path === '/logout' && req.method === 'POST') return go(res, '/', { 'Set-Cookie': cookie(req, '', 0) });
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }

    if (path === '/') return showPage(req, res, { q: (url.searchParams.get('q') || '').trim().slice(0, 200) });
    if (path === '/list') return showPage(req, res, { order: true });
    const item = /^\/product\/(\d{1,15})(?:\/|$)/.exec(path);
    if (item) {
      const product = catalog.get(Number(item[1]));
      if (product && path !== productPath(product)) { res.writeHead(302, { ...HEADERS, Location: productPath(product), 'Cache-Control': 'no-cache' }); return res.end(); }
      return showPage(req, res, { product, missing: !product });
    }
    const group = /^\/category\/(\d{1,15})(?:\/|$)/.exec(path);
    if (group) {
      const category = catalog.categories().find(c => c.id === Number(group[1]));
      if (!category) return go(res, '/');
      if (path !== categoryPath(category)) { res.writeHead(302, { ...HEADERS, Location: categoryPath(category), 'Cache-Control': 'no-cache' }); return res.end(); }
      return showPage(req, res, { category });
    }
    if (path === '/admin') return isAdmin(req) ? go(res, '/') : showLogin(req, res);
    if (path === '/healthz') return send(req, res, 200, 'text/plain', 'ok');

    const image = path.startsWith('/images/') && path.slice(8);
    if (image && IMAGE_NAME.test(image) && existsSync(join(catalog.imageDir, image))) {
      res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[extname(image)], 'Cache-Control': 'public, max-age=31536000, immutable' });
      if (req.method === 'HEAD') return res.end();
      return createReadStream(join(catalog.imageDir, image)).on('error', () => res.destroy()).pipe(res);
    }
    const file = files.get(path);
    if (file) {
      const head = { ...HEADERS, 'Content-Type': file.type, ETag: file.etag, 'Cache-Control': 'public, no-cache', Vary: 'Accept-Encoding' };
      if (req.headers['if-none-match']?.replace(/^W\//, '') === file.etag) { res.writeHead(304, head); return res.end(); }
      const zip = file.zip && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
      res.writeHead(200, { ...head, ...(zip && { 'Content-Encoding': 'gzip' }), 'Content-Length': (zip ? file.zip : file.body).length });
      return res.end(req.method === 'HEAD' ? undefined : zip ? file.zip : file.body);
    }
    if (path === '/robots.txt') return send(req, res, 200, 'text/plain; charset=utf-8', `User-agent: *\nDisallow: /admin\nSitemap: ${origin(req)}/sitemap.xml\n`);
    if (path === '/sitemap.xml') return send(req, res, 200, 'application/xml', `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', ...catalog.categories().map(categoryPath), ...catalog.all().map(productPath)].map(u => `<url><loc>${esc(origin(req) + u)}</loc></url>`).join('')}</urlset>`);
    send(req, res, 404, 'text/plain; charset=utf-8', 'Page not found');
  }

  const server = createServer((req, res) => {
    handle(req, res).catch(e => {
      if (res.headersSent) return res.destroy();
      if (e instanceof Invalid) return json(req, res, e.extra.existing ? 409 : 400, { error: e.message, field: e.field, ...e.extra });
      if (e.status === 413) return json(req, res, 413, { error: 'That file is too large.', field: 'image' });
      console.error(e);
      json(req, res, 500, { error: 'Something went wrong on the server. Try again.' });
    });
  });
  server.on('close', () => catalog.close());
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let server;
  try {
    server = createStore({
      dataDir: process.env.DATA_DIR || join(HERE, 'data'),
      password: process.env.ADMIN_PASSWORD,
      storeName: process.env.STORE_NAME || undefined,
      siteUrl: (process.env.SITE_URL || '').replace(/\/+$/, ''),
    });
  } catch (e) { console.error(e.message); process.exit(1); }
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, () => console.log(`Store running on port ${port}`));
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => process.exit(0)); server.closeIdleConnections(); setTimeout(() => process.exit(0), 5000).unref(); });
}
