import { createServer } from 'node:http';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { IMAGE_NAME, Invalid, PAPER_NAME, openCatalog } from './catalog.js';
import { STATES } from './public/certificate.js';
import { cupOf } from './public/cup.js';
import { icon } from './public/icons.js';
import { categoryPath, find, productPath } from './public/search.js';
import { FLAGS, LANGS, TEXT, at, codeOf, descOf, nameOf, say, splitLang } from './public/text.js';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const PAGE = 60;
const DAY = 864e5;
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.pdf': 'application/pdf' };
const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// {{name}} is a value that is already safe HTML. {{t.name}} is a sentence from public/text.js.
const fill = (html, lang, values) => html.replace(/\{\{(t\.)?(\w+)\}\}/g, (_, t, key) => t ? esc(TEXT[lang][key]) : values[key] ?? '');
const short = s => { const t = s.replace(/\s+/g, ' '); return t.length > 155 ? t.slice(0, 154).trimEnd() + '…' : t; };

export function createStore({ dataDir, password, storeName: firstName = 'To-Go Depot', siteUrl = '', products: list = null, photos = [] }) {
  if (!password || password.length < 12) throw new Error('Set ADMIN_PASSWORD to a password of at least 12 characters.');
  mkdirSync(dataDir, { recursive: true });
  const catalog = openCatalog(dataDir);
  if (list) {
    try {
      const added = catalog.load(list), removed = list.removed && catalog.removeOnce(list.removed);
      if (added !== null) console.log(`Added ${added} products from the list that came with the site`);
      if (removed) console.log(`Removed ${removed} products`);
      const drawn = list.icons && catalog.iconsOnce(list.icons);
      if (drawn) console.log(`Changed the icons of ${drawn} categories`);
      for (const change of list.changes || []) {
        const changed = catalog.changeOnce(change);
        if (changed) console.log(`Changed ${changed} products: ${change.id}`);
      }
    }
    catch (e) { console.error('The product list was not loaded:', e); }
  }
  for (const batch of photos) {
    try {
      const added = catalog.addPhotos(batch, join(HERE, 'seed/photos'));
      if (added !== null) console.log(`Added ${added} product photos that came with the site`);
    }
    catch (e) { console.error('The product photos were not added:', e); }
  }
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
  // ---- a customer's session: also a signed cookie. A new password or a deleted registration ends it.
  const customerSign = (c, until) => sign(`customer:${c.id}:${until}:${c.pass}`);
  const customerOf = req => {
    const m = /(?:^|;\s*)store_customer=(\d{1,15})\.(\d+)\.([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || ''), c = m && Number(m[2]) > Date.now() && catalog.customer(Number(m[1]));
    return c && c.pass && same(m[3], customerSign(c, m[2])) ? c : null;
  };
  const customerCookie = (req, id) => { const until = Date.now() + 90 * DAY; return cookie(req, id ? `${id}.${until}.${customerSign(catalog.customer(id), String(until))}` : '', id ? 90 * 86400 : 0).replace('store_admin=', 'store_customer='); };
  let missed = []; // wrong customer passwords in the last 15 minutes
  const caller = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim();
  const locked = (who, phone) => { missed = missed.filter(m => Date.now() - m.at < 9e5); return missed.length >= 300 || missed.filter(m => m.who === who).length >= 10 || missed.filter(m => m.phone === phone).length >= 10; };
  let failures = [], asked = [];
  const today = () => new Date().toLocaleDateString('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' });
  const tooOften = req => { // what visitors may send in an hour, so nobody can flood the store
    const now = Date.now(), who = caller(req);
    asked = asked.filter(a => now - a.at < 36e5);
    return asked.length >= 40 || asked.filter(a => a.who === who).length >= 8 ? null : () => asked.push({ who, at: now });
  };

  // ---- templates and static files, read once at start
  const page = readFileSync(join(HERE, 'views/page.html'), 'utf8');
  const login = readFileSync(join(HERE, 'views/login.html'), 'utf8');
  const profilePage = readFileSync(join(HERE, 'views/profile.html'), 'utf8');
  const registerPage = readFileSync(join(HERE, 'views/register.html'), 'utf8');
  const designPage = readFileSync(join(HERE, 'views/design.html'), 'utf8');
  const fonts = new Set(readdirSync(join(HERE, 'public/fonts')).filter(name => /^[\w.-]+\.woff2$/.test(name)));
  const files = new Map(['fonts.css', 'fonts/LICENSES.txt', 'app.js', 'cup.js', 'design.js', 'register.js', 'profile.js', 'photo.js', 'certificate.js', 'certificate.png', 'search.js', 'icons.js', 'text.js', 'style.css', 'icon.svg', 'logo.svg', 'logo-dark.svg', 'outfit.woff2', 'outfit-license.txt'].map(name => {
    const body = readFileSync(join(HERE, 'public', name));
    return ['/' + name, { body, zip: /\.(woff2|png)$/.test(name) ? null : gzipSync(body), type: TYPES[extname(name)], etag: `"${createHash('sha256').update(body).digest('hex').slice(0, 20)}"` }];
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

  const iconOf = (p, categories) => categories.find(c => p.cats.includes(c.id))?.icon || 'box';
  const pic = (p, lang, categories, attrs = '') => p.image ? `<img src="/images/${esc(p.image)}" alt="${esc(codeOf(p, lang))}"${attrs}>` : icon(iconOf(p, categories));
  const stockNote = (p, lang) => p?.stock === 'out' ? `<span class="out">${esc(say(lang, 'outOfStock'))}</span>` : '';
  const card = (p, i, lang, categories) => `<li data-id="${p.id}"${p.stock === 'out' ? ' class="gone"' : ''}><a class="card" href="${esc(at(lang, productPath(p)))}"><span class="pic" data-pic="${esc(p.image || iconOf(p, categories))}">${pic(p, lang, categories, i > 7 ? ' loading="lazy"' : '')}</span><span class="code">${esc(codeOf(p, lang))}</span><span class="desc">${esc(descOf(p, lang))}</span></a><div class="qty">${stockNote(p, lang)}</div></li>`;
  const tile = (c, lang) => `<li><a href="${esc(at(lang, categoryPath(c)))}">${icon(c.icon)}<span>${esc(nameOf(c, lang))}</span></a></li>`;
  const origin = req => siteUrl || `${req.headers['x-forwarded-proto']?.split(',')[0].trim() === 'https' ? 'https' : 'http'}://${req.headers.host || 'localhost'}`;
  const PERSON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4.2"/><path d="M4 21c0-4.600 3.500-7 8-7s8 2.400 8 7"/></svg>';
  const account = (req, lang) => { // Register goes before the flag, the profile after it
    const c = customerOf(req);
    return { account: c || isAdmin(req) ? '' : `<a class="btn" id="join" href="${at(lang, '/register')}">${esc(say(lang, 'register'))}</a>`, person: `<a class="person${c ? ' in' : ''}" href="${at(lang, '/profile')}" aria-label="${esc(say(lang, c ? 'yourProfile' : 'signIn'))}" title="${esc(say(lang, c ? 'yourProfile' : 'signIn'))}">${PERSON}<span>${esc(say(lang, 'profile'))}</span></a>` };
  };
  const common = (req, lang, path) => { // what every page needs for its language and the flag that switches it
    const other = lang === 'zh' ? 'en' : 'zh';
    return { ...account(req, lang), lang: LANGS[lang].tag, base: at(lang, ''), otherlang: LANGS[other].tag, otherurl: esc(at(other, path)), flag: FLAGS[other], store: esc(details().name), logo: `<picture><source srcset="/logo-dark.svg" media="(prefers-color-scheme: dark)"><img src="/logo.svg" alt="${esc(details().name)}" width="2640" height="1210"></picture>` };
  };

  function showPage(req, res, lang, { product = null, category = null, q = '', missing = false, order = false, favorites = null }) {
    const t = (key, ...args) => say(lang, key, ...args);
    const store = details(), storeName = store.name;
    const products = catalog.all(), categories = catalog.categories(), admin = isAdmin(req);
    const hits = favorites ? favorites.map(id => products.find(p => p.id === id)).filter(Boolean) : category ? products.filter(p => p.cats.includes(category.id)) : find(products, q);
    const shown = hits.slice(0, PAGE);
    const home = !product && !category && !q && !order && !favorites;
    const path = product ? productPath(product) : category ? categoryPath(category) : order ? '/list' : favorites ? '/favorites' : '/';
    const title = [product ? codeOf(product, lang) : category ? nameOf(category, lang) : order ? t('myList') : favorites ? t('favorites') : q ? t('quoted', q) : '', storeName].filter(Boolean).join(' | ');
    const about = product ? short(descOf(product, lang)) : category ? t('aboutCategory', nameOf(category, lang), storeName) : t('aboutStore', storeName);
    const parent = product && categories.find(c => product.cats.includes(c.id)); // a product leads back to its category
    const c = customerOf(req), customer = c && { name: `${c.first} ${c.last}, ${c.restaurant}`, phone: c.phone, email: c.email, address: `${c.street}\n${c.city}, ${c.state} ${c.zip}`, favorites: catalog.favorites(c.id) };
    const data = { lang, admin, customer, store, categories, products, requests: admin ? catalog.requests() : [], registered: admin ? catalog.newRegistrations() : 0, designed: admin ? catalog.newDesigns() : 0 };
    html(req, res, missing ? 404 : 200, fill(page, lang, {
      ...common(req, lang, q ? '/?q=' + encodeURIComponent(q) : path),
      title: esc(title), about: esc(about), q: esc(q), url: esc(origin(req) + at(lang, path)), enurl: esc(origin(req) + path), zhurl: esc(origin(req) + at('zh', path)),
      robots: q || missing || order || favorites ? '<meta name="robots" content="noindex">' : '',
      ogimage: product?.image ? `<meta property="og:image" content="${esc(origin(req))}/images/${esc(product.image)}">` : '',
      listhide: product || order ? 'hidden' : '', orderhide: order ? '' : 'hidden', herohide: home ? '' : 'hidden', askhide: order ? 'hidden' : '', catshide: home && (categories.length || admin) ? '' : 'hidden', cats: categories.map(c => tile(c, lang)).join(''), backhide: category || favorites ? '' : 'hidden', itemhide: product ? '' : 'hidden',
      backurl: esc(at(lang, parent ? categoryPath(parent) : '/')), backname: esc(parent ? nameOf(parent, lang) : t('allProducts')),
      heading: esc(favorites ? t('favorites') : category ? nameOf(category, lang) : q ? t('results', q) : t('allProducts')),
      count: products.length ? q ? t('countOf', hits.length, products.length) : t('count', hits.length) : '',
      gridclass: shown.some(p => p.image) ? '' : 'plain', grid: shown.map((p, i) => card(p, i, lang, categories)).join(''),
      notehide: hits.length ? 'hidden' : '',
      notehead: esc(favorites ? t('favEmpty') : missing ? t('goneHead') : q && products.length ? t('noMatch', q) : category && products.length ? t('emptyCategory') : t('noProducts')),
      notetext: esc(favorites ? t('favEmptyText') : missing ? t('goneText') : q && products.length ? t('noMatchText') : t('checkBack')),
      designhide: cupOf(product) ? '' : 'hidden', designurl: product ? esc(at(lang, '/design?cup=' + product.id)) : '',
      itempic: product ? pic(product, lang, categories) : '', itemkey: product ? esc(product.image || iconOf(product, categories)) : '', itemcode: product ? esc(codeOf(product, lang)) : '', itemdesc: product ? esc(descOf(product, lang)) : '', itemunit: product ? esc(t('soldBy', product.unit)) : '', itemstock: stockNote(product, lang),
      data: JSON.stringify(data).replace(/</g, '\\u003c'),
    }));
  }
  const showLogin = (req, res, lang, status = 200, error = '') => html(req, res, status, fill(login, lang, { ...common(req, lang, '/admin'), error: error && esc(say(lang, error)), errorhide: error ? '' : 'hidden' }));

  const showRegister = (req, res, lang) => html(req, res, 200, fill(registerPage, lang, {
    ...common(req, lang, '/register'), enurl: esc(origin(req) + '/register'), zhurl: esc(origin(req) + '/zh/register'), url: esc(origin(req) + at(lang, '/register')),
    states: STATES.map(s => `<option>${s}</option>`).join(''),
    data: JSON.stringify({ lang, seller: { name: details().name, address: details().address }, date: today() }).replace(/</g, '\\u003c'),
  }));

  function showProfile(req, res, lang) {
    const c = customerOf(req), t = key => esc(say(lang, key));
    const rows = c ? [['restaurant', c.restaurant], ['company', c.company], ['contactName', [`${c.first} ${c.last}`, c.title].filter(Boolean).join(', ')], ['phone', c.phone], ['email', c.email], ['address', `${c.street}, ${c.city}, ${c.state} ${c.zip}`], ['taxLabel', c.permit]] : [];
    const products = c ? catalog.all() : [], categories = c ? catalog.categories() : [], liked = c ? catalog.favorites(c.id).map(id => products.find(p => p.id === id)).filter(Boolean) : [];
    html(req, res, 200, fill(profilePage, lang, {
      favorites: liked.slice(0, 8).map(p => `<li><a href="${esc(at(lang, productPath(p)))}"><span class="pic">${pic(p, lang, categories)}</span><span>${esc(codeOf(p, lang))}</span></a></li>`).join(''), favcount: liked.length || '', favhide: liked.length ? '' : 'hidden', nofavhide: liked.length ? 'hidden' : '',
      ...common(req, lang, '/profile'), signinhide: c ? 'hidden' : '', mehide: c ? '' : 'hidden', temphide: c?.hasCode ? '' : 'hidden', nowhide: c?.hasCode ? 'hidden' : '',
      details: rows.filter(r => r[1]).map(([key, value]) => `<div><dt>${t(key)}</dt><dd>${esc(value)}</dd></div>`).join(''), data: JSON.stringify({ lang }),
    }), { 'Cache-Control': 'private, no-store' });
  }

  function showDesign(req, res, lang, wanted) {
    const cups = catalog.all().filter(cupOf).sort((a, b) => cupOf(a).mm - cupOf(b).mm || cupOf(a).oz - cupOf(b).oz || a.id - b.id).map(({ id, code, desc, descZh }) => ({ id, code, desc, descZh }));
    if (!cups.length) return go(res, at(lang, '/'));
    const first = (cups.find(p => p.id === wanted) || cups[0]).id;
    html(req, res, 200, fill(designPage, lang, {
      ...common(req, lang, '/design?cup=' + first), enurl: esc(origin(req) + '/design'), zhurl: esc(origin(req) + '/zh/design'), url: esc(origin(req) + at(lang, '/design')),
      data: JSON.stringify({ lang, cups, first }).replace(/</g, '\\u003c'),
    }));
  }

  async function api(req, res, lang, path) {
    const problem = (status, key) => json(req, res, status, { error: say(lang, key) });
    // A custom header can't be sent from another website without permission, which blocks forged requests.
    if (req.headers['x-store'] !== '1') return problem(403, 'notAllowed');
    if (['/api/requests', '/api/register', '/api/designs'].includes(path) && req.method === 'POST') { // all that a visitor can send
      const count = tooOften(req), joining = path === '/api/register';
      if (!count) return problem(429, 'tooManyRequests');
      let input;
      try { input = JSON.parse(await readBody(req, joining ? 9e6 : path === '/api/designs' ? 6e6 : 3e6)); } catch (e) { if (e.status) throw e; return problem(400, 'badRequest'); }
      const made = joining ? catalog.register(input, details(), today()) : path === '/api/designs' ? catalog.addDesign(input) : catalog.addRequest(input);
      count();
      return joining ? send(req, res, 201, 'application/pdf', made.pdf, { 'Cache-Control': 'private, no-store', 'Set-Cookie': customerCookie(req, made.id) }) : json(req, res, 201, {});
    }
    if (['/api/signin', '/api/signout', '/api/password', '/api/favorites'].includes(path) && req.method === 'POST') { // customers
      let input;
      try { input = JSON.parse(await readBody(req, 1e4)) || {}; } catch (e) { if (e.status) throw e; return problem(400, 'badRequest'); }
      if (path === '/api/signout') return json(req, res, 200, {}, { 'Set-Cookie': customerCookie(req, 0) });
      const me = customerOf(req), who = caller(req), phone = path === '/api/signin' ? String(input.phone ?? '').replace(/\D/g, '').slice(-10) : 'id' + me?.id;
      if (path === '/api/password' && !me) return problem(401, 'expired');
      if (path === '/api/favorites') return !me ? problem(401, 'favSignIn') : catalog.setFavorite(me.id, input.id, input.on === true) ? json(req, res, 200, { favorites: catalog.favorites(me.id) }, { 'Cache-Control': 'private, no-store' }) : problem(404, 'goneHead');
      if (locked(who, phone)) return problem(429, 'tooManySignins');
      if (path === '/api/signin') {
        const id = catalog.signIn(phone, input.password);
        if (!id) { missed.push({ who, phone, at: Date.now() }); return problem(401, 'wrongSignIn'); }
        return json(req, res, 200, {}, { 'Set-Cookie': customerCookie(req, id) });
      }
      try { catalog.changePassword(me.id, input.now, input.password); } catch (e) { if (e.field === 'now') missed.push({ who, phone, at: Date.now() }); throw e; }
      return json(req, res, 200, {}, { 'Set-Cookie': customerCookie(req, me.id) });
    }
    if (!isAdmin(req)) return problem(401, 'expired');
    const forgot = Number(/^\/api\/registrations\/(\d{1,15})\/code$/.exec(path)?.[1] || 0);
    if (forgot && req.method === 'POST') { const code = catalog.makeCode(forgot); return code ? json(req, res, 200, { code }, { 'Cache-Control': 'private, no-store' }) : problem(404, 'badRequest'); }
    if (path === '/api/registrations' && req.method === 'GET') {
      catalog.seenRegistrations();
      return json(req, res, 200, { registrations: catalog.registrations() }, { 'Cache-Control': 'private, no-store' });
    }
    if (path === '/api/designs' && req.method === 'GET') {
      catalog.seenDesigns();
      return json(req, res, 200, { designs: catalog.designs() }, { 'Cache-Control': 'private, no-store' });
    }
    const design = Number(/^\/api\/designs\/(\d{1,15})$/.exec(path)?.[1] || 0);
    if (design && req.method === 'DELETE') { catalog.removeDesign(design); return json(req, res, 200, { designs: catalog.designs() }, { 'Cache-Control': 'private, no-store' }); }
    const joined = Number(/^\/api\/registrations\/(\d{1,15})$/.exec(path)?.[1] || 0);
    if (joined && req.method === 'DELETE') { catalog.removeRegistration(joined); return json(req, res, 200, { registrations: catalog.registrations() }, { 'Cache-Control': 'private, no-store' }); }
    const asking = Number(/^\/api\/requests\/(\d{1,15})$/.exec(path)?.[1] || 0);
    if (asking && req.method === 'DELETE') { catalog.removeRequest(asking); return json(req, res, 200, { requests: catalog.requests() }); }
    if (path === '/api/images' && req.method === 'POST') return json(req, res, 201, { image: catalog.saveImage(await readBody(req, 10e6)) });
    const id = Number(/^\/api\/products\/(\d{1,15})$/.exec(path)?.[1] || 0);
    if ((path === '/api/categories' || path === '/api/details') && req.method === 'PUT') {
      let input;
      try { input = JSON.parse(await readBody(req, 1e5)); } catch (e) { if (e.status) throw e; return problem(400, 'badRequest'); }
      if (path === '/api/details') return json(req, res, 200, { details: catalog.saveDetails(input) });
      const categories = catalog.saveCategories(input);
      return json(req, res, 200, { categories, products: catalog.all() });
    }
    if (id && req.method === 'DELETE') return catalog.remove(id) ? json(req, res, 200, {}) : problem(404, 'alreadyDeleted');
    if ((id && req.method === 'PUT') || (path === '/api/products' && req.method === 'POST')) {
      let input;
      try { input = JSON.parse(await readBody(req, 1e5)); } catch (e) { if (e.status) throw e; return problem(400, 'badRequest'); }
      const product = id ? catalog.update(id, input) : catalog.add(input);
      return product ? json(req, res, id ? 200 : 201, { product }) : problem(404, 'wasDeleted');
    }
    problem(404, 'notFound');
  }

  async function handle(req, res) {
    if (!URL.canParse(req.url, 'http://x')) return send(req, res, 400, 'text/plain', 'Bad request');
    const url = new URL(req.url, 'http://x'), [lang, path] = splitLang(url.pathname);
    if (path.startsWith('/api/')) return api(req, res, lang, path);

    if (path === '/admin' && req.method === 'POST') {
      const given = new URLSearchParams((await readBody(req, 1e4)).toString()).get('password') || '';
      const now = Date.now();
      failures = failures.filter(t => now - t < 60e3);
      if (failures.length >= 30) return showLogin(req, res, lang, 429, 'tooMany');
      if (!same(given, password)) { failures.push(now); return showLogin(req, res, lang, 401, 'wrongPassword'); }
      const until = String(now + 30 * DAY);
      return go(res, at(lang, '/'), { 'Set-Cookie': cookie(req, `${until}.${sign(until)}`, 30 * 86400) });
    }
    if (path === '/logout' && req.method === 'POST') return go(res, at(lang, '/'), { 'Set-Cookie': cookie(req, '', 0) });
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }

    if (url.pathname === '/zh') return go(res, '/zh/' + url.search);
    // Someone who chose the Chinese flag last time gets it again at the front door. Any other link opens as it is.
    if (url.pathname === '/' && !url.search && /(?:^|;\s*)lang=zh(?:;|$)/.test(req.headers.cookie || '')) return go(res, '/zh/');
    if (path === '/') return showPage(req, res, lang, { q: (url.searchParams.get('q') || '').trim().slice(0, 200) });
    if (path === '/register') return customerOf(req) ? go(res, at(lang, '/profile')) : showRegister(req, res, lang);
    if (path === '/profile') return showProfile(req, res, lang);
    if (path === '/my/certificate.pdf') {
      const c = customerOf(req), file = c && join(catalog.paperDir, c.certificate);
      if (!file || !existsSync(file)) return go(res, at(lang, '/profile'));
      res.writeHead(200, { 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline; filename="resale-certificate.pdf"', 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store' });
      return req.method === 'HEAD' ? res.end() : createReadStream(file).on('error', () => res.destroy()).pipe(res);
    }
    if (path === '/design') return showDesign(req, res, lang, Number(url.searchParams.get('cup')));
    if (path === '/list') return showPage(req, res, lang, { order: true });
    if (path === '/favorites') { const c = customerOf(req); return c ? showPage(req, res, lang, { favorites: catalog.favorites(c.id) }) : go(res, at(lang, '/profile')); }
    const item = /^\/product\/(\d{1,15})(?:\/|$)/.exec(path);
    if (item) {
      const product = catalog.get(Number(item[1]));
      if (product && path !== productPath(product)) { res.writeHead(302, { ...HEADERS, Location: at(lang, productPath(product)), 'Cache-Control': 'no-cache' }); return res.end(); }
      return showPage(req, res, lang, { product, missing: !product });
    }
    const group = /^\/category\/(\d{1,15})(?:\/|$)/.exec(path);
    if (group) {
      const category = catalog.categories().find(c => c.id === Number(group[1]));
      if (!category) return go(res, at(lang, '/'));
      if (path !== categoryPath(category)) { res.writeHead(302, { ...HEADERS, Location: at(lang, categoryPath(category)), 'Cache-Control': 'no-cache' }); return res.end(); }
      return showPage(req, res, lang, { category });
    }
    if (path === '/admin') return isAdmin(req) ? go(res, at(lang, '/')) : showLogin(req, res, lang);
    if (path === '/healthz') return send(req, res, 200, 'text/plain', 'ok');

    const image = path.startsWith('/images/') && path.slice(8);
    if (image && IMAGE_NAME.test(image) && existsSync(join(catalog.imageDir, image))) {
      res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[extname(image)], 'Cache-Control': 'public, max-age=31536000, immutable' });
      if (req.method === 'HEAD') return res.end();
      return createReadStream(join(catalog.imageDir, image)).on('error', () => res.destroy()).pipe(res);
    }
    const wanted = path.startsWith('/requests/') && path.slice(10);
    if (wanted && IMAGE_NAME.test(wanted) && isAdmin(req) && existsSync(join(catalog.requestDir, wanted))) {
      res.writeHead(200, { ...HEADERS, 'Content-Type': TYPES[extname(wanted)], 'Cache-Control': 'private, no-store' });
      if (req.method === 'HEAD') return res.end();
      return createReadStream(join(catalog.requestDir, wanted)).on('error', () => res.destroy()).pipe(res);
    }
    const [, folder, paper] = /^\/(registrations|designs)\/([^/]+)$/.exec(path) || [], papers = folder === 'designs' ? catalog.designDir : catalog.paperDir;
    if (paper && PAPER_NAME.test(paper) && isAdmin(req) && existsSync(join(papers, paper))) {
      const pdf = paper.endsWith('.pdf');
      res.writeHead(200, { ...(pdf ? { 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline; filename="resale-certificate.pdf"' } : HEADERS), 'Content-Type': TYPES[extname(paper)], 'Cache-Control': 'private, no-store' });
      if (req.method === 'HEAD') return res.end();
      return createReadStream(join(papers, paper)).on('error', () => res.destroy()).pipe(res);
    }
    if (path.startsWith('/fonts/') && fonts.has(path.slice(7))) {
      res.writeHead(200, { ...HEADERS, 'Content-Type': 'font/woff2', 'Cache-Control': 'public, max-age=31536000, immutable' });
      if (req.method === 'HEAD') return res.end();
      return createReadStream(join(HERE, 'public', path)).on('error', () => res.destroy()).pipe(res);
    }
    const file = files.get(path);
    if (file) {
      const head = { ...HEADERS, 'Content-Type': file.type, ETag: file.etag, 'Cache-Control': 'public, no-cache', Vary: 'Accept-Encoding' };
      if (req.headers['if-none-match']?.replace(/^W\//, '') === file.etag) { res.writeHead(304, head); return res.end(); }
      const zip = file.zip && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
      res.writeHead(200, { ...head, ...(zip && { 'Content-Encoding': 'gzip' }), 'Content-Length': (zip ? file.zip : file.body).length });
      return res.end(req.method === 'HEAD' ? undefined : zip ? file.zip : file.body);
    }
    if (path === '/robots.txt') return send(req, res, 200, 'text/plain; charset=utf-8', `User-agent: *\nDisallow: /admin\nDisallow: /zh/admin\nSitemap: ${origin(req)}/sitemap.xml\n`);
    if (path === '/sitemap.xml') return send(req, res, 200, 'application/xml', `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', '/register', '/design', ...catalog.categories().map(categoryPath), ...catalog.all().map(productPath)].flatMap(u => [u, at('zh', u)]).map(u => `<url><loc>${esc(origin(req) + u)}</loc></url>`).join('')}</urlset>`);
    send(req, res, 404, 'text/plain; charset=utf-8', say(lang, 'pageNotFound'));
  }

  const server = createServer((req, res) => {
    handle(req, res).catch(e => {
      if (res.headersSent) return res.destroy();
      const [lang] = splitLang(req.url);
      if (e instanceof Invalid) return json(req, res, e.extra.existing ? 409 : 400, { error: say(lang, e.key, ...e.args), field: e.field, ...e.extra });
      if (e.status === 413) return json(req, res, 413, { error: say(lang, 'tooLarge'), field: 'image' });
      console.error(e);
      json(req, res, 500, { error: say(lang, 'broken') });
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
      products: JSON.parse(readFileSync(join(HERE, 'seed/products.json'), 'utf8')),
      photos: JSON.parse(readFileSync(join(HERE, 'seed/photos.json'), 'utf8')),
    });
  } catch (e) { console.error(e.message); process.exit(1); }
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, () => console.log(`Store running on port ${port}`));
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => process.exit(0)); server.closeIdleConnections(); setTimeout(() => process.exit(0), 5000).unref(); });
}
