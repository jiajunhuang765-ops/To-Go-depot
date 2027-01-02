import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../server.js';
import { openCatalog } from '../catalog.js';
import { ICONS, STARTERS } from '../public/icons.js';
import { clean, layout, sellerOf } from '../public/certificate.js';
import { ART, cupOf, fit, pack, reduce } from '../public/cup.js';
import { find } from '../public/search.js';
import { TEXT, UNITS, codeOf } from '../public/text.js';

const PASSWORD = 'correct horse battery';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
let dir, server, base, cookie = '';

const start = async () => { server = createStore({ dataDir: dir, password: PASSWORD, storeName: 'Test & Co' }); await new Promise(r => server.listen(0, r)); base = `http://localhost:${server.address().port}`; };
const stop = () => new Promise(r => { server.close(r); server.closeAllConnections(); });
const call = (method, path, body, headers = {}) => fetch(base + path, { method, redirect: 'manual', body: Buffer.isBuffer(body) ? body : body && JSON.stringify(body), headers: { 'x-store': '1', cookie, ...headers } });
const login = password => fetch(base + '/admin', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ password }) });
const addImage = async () => (await (await call('POST', '/api/images', PNG)).json()).image;
const addProduct = async (code, desc, cats = []) => (await (await call('POST', '/api/products', { code, desc, cats, image: await addImage() })).json()).product;
const pageData = async path => JSON.parse(/id="data">(.*?)<\/script>/s.exec(await (await fetch(base + path, { headers: { cookie } })).text())[1]);

before(async () => { dir = mkdtempSync(join(tmpdir(), 'store-')); await start(); });
after(async () => { await stop(); rmSync(dir, { recursive: true }); });

test('refuses to start with a missing or short password', () => {
  assert.throws(() => createStore({ dataDir: dir, password: '' }), /ADMIN_PASSWORD/);
  assert.throws(() => createStore({ dataDir: dir, password: 'short' }), /ADMIN_PASSWORD/);
});

test('visitors can look but cannot change anything', async () => {
  const res = await fetch(base + '/');
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Test &#38; Co/);
  assert.equal((await pageData('/')).admin, false);
  for (const [method, path] of [['POST', '/api/images'], ['POST', '/api/products'], ['PUT', '/api/products/1'], ['DELETE', '/api/products/1'], ['PUT', '/api/categories']]) {
    assert.equal((await call(method, path, {})).status, 401, `${method} ${path}`);
  }
  assert.equal((await call('POST', '/api/products', {}, { cookie: `store_admin=${Date.now() + 1e9}.${'0'.repeat(64)}` })).status, 401);
});

test('only the right password logs in', async () => {
  assert.equal((await login('wrong')).status, 401);
  const res = await login(PASSWORD);
  assert.equal(res.status, 303);
  assert.match(res.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  cookie = res.headers.get('set-cookie').split(';')[0];
  assert.equal((await pageData('/')).admin, true);
});

test('changes sent without the site’s own header are refused', async () => {
  assert.equal((await call('POST', '/api/products', {}, { 'x-store': '' })).status, 403);
});

test('adds, shows, edits and deletes a product with its image', async () => {
  const p = await addProduct(' C-KC16 ', '16 oz clear cup <script>alert(1)</script>');
  assert.equal(p.code, 'C-KC16');
  const html = await (await fetch(`${base}/product/${p.id}/c-kc16`)).text();
  assert.match(html, /<title>C-KC16 \| Test/);
  assert.ok(!html.includes('<script>alert'), 'descriptions are never HTML');
  assert.equal((await fetch(`${base}/images/${p.image}`)).headers.get('content-type'), 'image/png');

  const dup = await call('POST', '/api/products', { code: 'c-kc16', desc: 'x', image: await addImage() });
  assert.equal(dup.status, 409);
  assert.equal((await dup.json()).existing, p.id);

  const next = await addImage();
  const edited = await (await call('PUT', `/api/products/${p.id}`, { code: 'C-KC17', desc: 'new words', image: next })).json();
  assert.equal(edited.product.desc, 'new words');
  assert.equal((await fetch(`${base}/images/${p.image}`)).status, 404, 'the replaced image is removed');
  assert.equal((await fetch(`${base}/product/${p.id}/c-kc16`, { redirect: 'manual' })).headers.get('location'), `/product/${p.id}/c-kc17`);

  assert.equal((await call('DELETE', `/api/products/${p.id}`)).status, 200);
  assert.equal((await fetch(`${base}/product/${p.id}`)).status, 404);
  assert.ok(!readdirSync(join(dir, 'images')).includes(next));
});

test('rejects missing fields and files that are not images', async () => {
  assert.equal((await call('POST', '/api/images', Buffer.from('<svg onload=alert(1)>'))).status, 400);
  assert.equal((await call('POST', '/api/images', Buffer.alloc(11e6))).status, 413);
  for (const [body, field] of [[{ code: '', desc: 'x' }, 'code'], [{ code: 'A', desc: ' ' }, 'desc'], [{ code: 'A', desc: 'x', image: '../secret' }, 'image'], [{ code: 'A', desc: 'x', image: `${'a'.repeat(24)}.jpg` }, 'image']]) {
    const res = await call('POST', '/api/products', body);
    assert.equal(res.status, 400); assert.equal((await res.json()).field, field);
  }
  assert.equal((await fetch(base + '/images/..%2fstore.db')).status, 404);
  assert.equal((await fetch(base + '/images/secret')).status, 404);
});

test('categories can be renamed, moved, added and deleted', async () => {
  const first = (await pageData('/')).categories;
  assert.equal(first.length, 20);
  const [a, b, c, ...rest] = first;
  const p = await addProduct('CAT-1', 'in two categories', [a.id, b.id, 9999]);
  assert.deepEqual(p.cats, [a.id, b.id]);

  const save = await call('PUT', '/api/categories', { list: [{ ...b, name: 'Milk tea' }, { ...c, name: b.name }, ...rest, { name: 'New one', icon: 'nope' }], remove: [a.id] });
  assert.equal(save.status, 200);
  const now = await pageData('/');
  assert.deepEqual([now.categories[0].id, now.categories[0].name, now.categories[1].name], [b.id, 'Milk tea', b.name]);
  assert.deepEqual([now.categories.at(-1).name, now.categories.at(-1).icon], ['New one', 'tag']);
  assert.deepEqual(now.products.find(x => x.id === p.id).cats, [b.id], 'the product stays when a category goes');
  assert.match(await (await fetch(`${base}/category/${b.id}/milk-tea`)).text(), /<h2 id="heading"[^>]*>Milk tea<\/h2>/);

  const bad = await call('PUT', '/api/categories', { list: [{ name: 'Same' }, { name: 'same' }], remove: [b.id] });
  assert.equal(bad.status, 400); assert.equal((await bad.json()).index, 1);
  assert.equal((await pageData('/')).categories.length, now.categories.length, 'a refused save changes nothing');
});

test('search looks at codes and descriptions', () => {
  const list = [{ code: 'C-KC16', desc: '16 oz clear cup, 98 mm rim' }, { code: 'L98', desc: 'Flat lid for cups' }, { code: 'K-512', desc: 'Café paper hot cup' }];
  const codes = q => find(list, q).map(p => p.code);
  assert.deepEqual(codes('ckc16'), ['C-KC16']);
  assert.deepEqual(codes('98'), ['L98', 'C-KC16']);
  assert.deepEqual(codes('CLEAR rim'), ['C-KC16']);
  assert.deepEqual(codes('cafe'), ['K-512']);
  assert.deepEqual(codes('spoon'), []);
  assert.equal(codes('  ').length, 3);
});

test('everything is still there after a restart, and changing nothing keeps you logged in', async () => {
  const was = await pageData('/');
  await stop(); await start();
  assert.deepEqual(await pageData('/'), was);
});

test('search engines get a sitemap, and odd requests do not crash the server', async () => {
  assert.match(await (await fetch(base + '/sitemap.xml')).text(), /\/product\/\d+\/cat-1/);
  assert.equal((await fetch(base + '/nope')).status, 404);
  assert.equal((await fetch(base + '/', { method: 'PATCH' })).status, 405);
  assert.equal((await fetch(base + '/healthz')).status, 200);
});

test('store details are public, but only the owner can change them', async () => {
  const mine = { name: 'Lee’s <Cups>', address: '1 Main St\nSpringfield', phone: '555-0100', email: 'hi@example.com' };
  assert.equal((await call('PUT', '/api/details', mine, { cookie: '' })).status, 401);
  assert.equal((await call('PUT', '/api/details', { ...mine, name: ' ' })).status, 400);
  assert.equal((await call('PUT', '/api/details', mine)).status, 200);
  assert.deepEqual((await pageData('/list')).store, mine);
  const html = await (await fetch(base + '/list')).text();
  assert.match(html, /<title>My list \| Lee’s &#60;Cups&#62;<\/title>/);
  assert.match(html, /noindex/);
});

test('the Chinese site has the same pages, in Chinese', async () => {
  const p = (await (await call('POST', '/api/products', { code: '02055绿像香米', desc: 'Jasmine Rice, 50 lb', descZh: '绿象香米，50磅', unit: 'bag', cats: [], image: '' })).json()).product;
  assert.deepEqual([p.descZh, p.unit, p.image], ['绿象香米，50磅', 'bag', '']);
  const get = async path => (await fetch(base + path)).text();
  const en = await get(`/product/${p.id}/02055`), zh = await get(`/zh/product/${p.id}/02055`);
  assert.match(en, /<html lang="en">[^]*<title>02055 \|[^]*id="vdesc">Jasmine Rice, 50 lb<[^]*Sold by the bag/);
  assert.match(zh, /<html lang="zh-Hans">[^]*<title>02055绿像香米 \|[^]*id="vdesc">绿象香米，50磅<[^]*按袋出售/);
  assert.ok(en.includes(`id="lang" href="/zh/product/${p.id}/02055"`) && zh.includes(`id="lang" href="/product/${p.id}/02055"`), 'the flag leads to the same product');
  assert.match(await get('/zh/list'), /<title>我的清单 \|/);
  assert.match(await get('/zh/?q=' + encodeURIComponent('香米')), /id="lang" href="\/\?q=%E9%A6%99%E7%B1%B3"[^]*绿象香米/);
  assert.match(await get('/zh/admin'), /<h1>商家登录<\/h1>/);
  for (const path of ['/', '/list', '/admin', '/zh/', '/zh/list', '/zh/admin']) assert.doesNotMatch(await get(path), /\{\{|undefined/, path);

  const wrong = await fetch(base + '/zh/admin', { method: 'POST', body: new URLSearchParams({ password: 'no' }) });
  assert.match(await wrong.text(), /密码不正确。/);
  const right = await fetch(base + '/zh/admin', { method: 'POST', redirect: 'manual', body: new URLSearchParams({ password: PASSWORD }) });
  assert.equal(right.headers.get('location'), '/zh/');
  assert.equal((await (await call('POST', '/zh/api/products', { code: '', desc: 'x' })).json()).error, '请输入产品编号。');
});

test('the chosen language is remembered at the front door only', async () => {
  const to = async (path, cookie) => (await fetch(base + path, { redirect: 'manual', headers: { cookie } })).headers.get('location');
  assert.equal(await to('/', 'a=1; lang=zh'), '/zh/');
  assert.equal(await to('/', 'lang=en'), null);
  assert.equal(await to('/?q=cup', 'lang=zh'), null);
  assert.equal(await to('/zh/', 'lang=en'), null);
  assert.equal(await to('/zh', ''), '/zh/');
});

test('one language is enough, and the other site shows it', async () => {
  const p = (await (await call('POST', '/api/products', { code: 'ONLY-ZH', descZh: '只有中文' })).json()).product;
  assert.match(await (await fetch(`${base}/product/${p.id}/only-zh`)).text(), /id="vdesc">只有中文</);
  assert.equal((await (await call('POST', '/api/products', { code: 'NONE' })).json()).field, 'desc');
});

test('search finds Chinese words, together or in another order', () => {
  const list = [{ code: '16J16', desc: '16 oz Foam Cup', descZh: '16oz 泡沫杯' }, { code: 'R16', desc: 'Round Black Container', descZh: '圆形黑色餐盒' }];
  const codes = q => find(list, q).map(p => p.code);
  assert.deepEqual(codes('泡沫杯'), ['16J16']);
  assert.deepEqual(codes('黑色圆形'), ['R16']);
  assert.deepEqual(codes('16oz泡沫杯'), ['16J16']);
  assert.deepEqual(codes('round 黑色'), ['R16']);
  assert.deepEqual(codes('红色'), []);
});

test('both languages have every sentence, and every icon has a name', () => {
  const kinds = t => Object.fromEntries(Object.entries(t).filter(([k]) => k !== 'icons').map(([k, v]) => [k, typeof v]));
  assert.deepEqual(kinds(TEXT.zh), kinds(TEXT.en));
  assert.deepEqual(Object.keys(TEXT.zh.icons).sort(), Object.keys(ICONS).sort());
  assert.ok(STARTERS.every(s => s.length === 3));
});

const LIST = JSON.parse(readFileSync(new URL('../seed/products.json', import.meta.url)));
test('the bundled product list is complete', () => {
  assert.equal(LIST.products.length, 415);
  assert.ok(!LIST.products.some(p => /^zz/i.test(p.code)));
  for (const p of LIST.products) {
    assert.ok(p.code && p.desc && p.descZh && UNITS.includes(p.unit), p.code);
    assert.ok(p.cat === null || LIST.categories[p.cat], p.code);
    assert.doesNotMatch(p.desc + codeOf(p, 'en'), /\p{Script=Han}/u, p.code);
  }
  assert.ok(LIST.categories.every(c => c.name && c.nameZh && ICONS[c.icon]));
});

test('a store from before keeps its own products and changes when the list is added, and it is added once', t => {
  const old = mkdtempSync(join(tmpdir(), 'store-old-'));
  t.after(() => rmSync(old, { recursive: true }));
  const db = new DatabaseSync(join(old, 'store.db')); // the tables as the first version made them
  db.exec(`CREATE TABLE products (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL, code_key TEXT NOT NULL UNIQUE, description TEXT NOT NULL, image TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
    CREATE TABLE categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, icon TEXT NOT NULL, position INTEGER NOT NULL);
    CREATE TABLE product_categories (product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE, category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE, PRIMARY KEY (product_id, category_id)) WITHOUT ROWID;
    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    INSERT INTO products VALUES (1, '10b10', '10b10', 'my own words', 'x.jpg', 0, 0), (2, 'MINE', 'mine', 'not in the list', 'y.jpg', 0, 0);
    INSERT INTO settings VALUES ('details', '{"name":"Lee Supplies"}')`);
  STARTERS.forEach(([name, icon], i) => db.prepare('INSERT INTO categories (name, icon, position) VALUES (?, ?, ?)').run(i === 2 ? 'My machines' : name, icon, i));
  db.exec('INSERT INTO product_categories VALUES (2, 5)'); // MINE is in Boba
  db.close();

  let c = openCatalog(old);
  assert.equal(c.load(LIST), LIST.products.length - 1, '10b10 was already there');
  assert.equal(c.get(1).desc, 'my own words');
  assert.equal(c.details().name, 'Lee Supplies');
  assert.deepEqual(c.categories().map(x => x.name), [...LIST.categories.map(x => x.name), 'My machines', 'Boba'], 'renamed and used categories stay');
  assert.equal(c.categories().at(-1).nameZh, '珍珠');
  assert.equal(c.all()[0].code, LIST.products[0].code, 'shown in the order of the list');
  const rice = c.all().find(p => p.code === '02055绿像香米');
  assert.deepEqual(rice.cats, [c.categories()[0].id]);
  c.remove(rice.id);
  c.close();

  c = openCatalog(old);
  assert.equal(c.load(LIST), null);
  assert.equal(c.all().length, LIST.products.length);
  assert.ok(!c.all().some(p => p.code === rice.code), 'a deleted product does not come back');
  c.close();
});

test('withdrawn codes are taken off once, and can be added again', t => {
  const dir = mkdtempSync(join(tmpdir(), 'store-zz-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const c = openCatalog(dir), mine = c.add({ code: 'ZZZ Mine', desc: 'x' });
  for (const code of LIST.removed.codes) c.add({ code, desc: 'x' });
  assert.equal(LIST.removed.codes.length, 21);
  assert.equal(c.removeOnce(LIST.removed), 21);
  assert.deepEqual(c.all().map(p => p.id), [mine.id]);
  c.add({ code: 'ZZ Honey', desc: 'back in stock' });
  assert.equal(c.removeOnce(LIST.removed), null);
  assert.equal(c.all().length, 2);
  c.close();
});

test('the photos that came with the site go on once, and only where there is no photo', async () => {
  const BATCHES = JSON.parse(readFileSync(new URL('../seed/photos.json', import.meta.url))), PHOTOS = { id: 'all', photos: BATCHES.flatMap(b => b.photos) };
  assert.equal(new Set(BATCHES.map(b => b.id)).size, BATCHES.length);
  for (const { code } of PHOTOS.photos) assert.ok(LIST.products.some(p => p.code === code), code);
  const folder = new URL('../seed/photos', import.meta.url).pathname, files = readdirSync(folder);
  assert.equal(new Set(PHOTOS.photos.map(p => p.code)).size, PHOTOS.photos.length, 'one photo for each code');
  assert.deepEqual([...new Set(PHOTOS.photos.map(p => p.file))].sort(), files.sort(), 'every file is used and none is missing');
  const own = mkdtempSync(join(tmpdir(), 'store-photos-')), c = openCatalog(own);
  c.load(LIST); c.removeOnce(LIST.removed);
  const by = code => c.all().find(p => p.code === code);
  const mine = c.saveImage(PNG);
  c.update(by('T-58').id, { ...by('T-58'), image: mine });
  const before = by('F1000');
  assert.equal(c.addPhotos(PHOTOS, folder), PHOTOS.photos.length - 1);
  assert.equal(by('T-58').image, mine, 'a photo the owner added stays');
  assert.deepEqual({ ...by('F1000'), image: '' }, before, 'only the photo changes');
  assert.notEqual(by('F1000').image, by('F-005').image);
  c.remove(by('F1000').id); // products that show the same picture each have their own copy
  assert.ok(readdirSync(c.imageDir).includes(by('F-005').image));
  c.update(by('F-005').id, { ...by('F-005'), image: c.saveImage(PNG) });
  assert.equal(c.addPhotos(PHOTOS, folder), null, 'never a second time');
  c.close(); rmSync(own, { recursive: true });
});

test('a corrected description goes on once, and not over the owner\'s own wording', () => {
  const change = LIST.changes.find(c => c.id === '2026-12-ty-333'), [{ code, when, set }] = change.products, id = c => c.all().find(p => p.code === code).id;
  assert.equal(LIST.products.find(p => p.code === code).desc, set.desc, 'a new store starts with the corrected one');
  for (const [now, changed, after] of [[when.desc, 1, set.desc], ['My own words', 0, 'My own words']]) {
    const own = mkdtempSync(join(tmpdir(), 'store-reword-')), c = openCatalog(own);
    c.load(LIST);
    c.update(id(c), { ...c.get(id(c)), desc: now, image: c.saveImage(PNG) });
    const before = c.get(id(c));
    assert.equal(c.changeOnce(change), changed);
    assert.deepEqual(c.get(id(c)), { ...before, desc: after, descZh: changed ? set.descZh : before.descZh }, 'the photo and category stay');
    assert.equal(c.changeOnce(change), null);
    c.close(); rmSync(own, { recursive: true });
  }
});

test('a product can be out of stock, and come back', async () => {
  await login(PASSWORD).then(r => { cookie = r.headers.get('set-cookie').split(';')[0]; });
  const make = await addProduct('STOCK-1', 'Runs out');
  assert.equal(make.stock, '');
  const put = async stock => (await (await call('PUT', '/api/products/' + make.id, { ...make, stock })).json()).product.stock;
  const shows = async (path, words) => (await (await fetch(base + path)).text()).split('<script type="application/json"')[0].includes(`<span class="out">${words}</span>`);
  assert.equal(await shows('/?q=STOCK-1', 'Out of stock'), false);
  assert.equal(await put('out'), 'out');
  for (const [path, words] of [['/?q=STOCK-1', 'Out of stock'], [`/product/${make.id}/stock-1`, 'Out of stock'], ['/zh/?q=STOCK-1', '缺货']]) assert.equal(await shows(path, words), true, path);
  assert.equal(await put('anything else'), '');
  assert.equal(await shows('/?q=STOCK-1', 'Out of stock'), false);

  const own = mkdtempSync(join(tmpdir(), 'store-stock-')), c = openCatalog(own), change = LIST.changes.find(x => /calrose/.test(x.id));
  c.load(LIST);
  const rice = () => c.all().filter(p => p.stock === 'out');
  assert.equal(c.changeOnce(change), 1);
  assert.deepEqual(rice().map(p => p.desc), ['Kokusai Calrose Rice, 50 lb']);
  c.update(rice()[0].id, { ...rice()[0], stock: '' });
  assert.equal(c.changeOnce(change), null, 'back in stock stays back in stock');
  assert.equal(rice().length, 0);
  c.close(); rmSync(own, { recursive: true });
});

test('customers can ask for a product, and only the owner can read it', async () => {
  cookie = (await login(PASSWORD)).headers.get('set-cookie').split(';')[0];
  const visitor = { cookie: '', 'x-forwarded-for': '10.0.0.1' }, good = { name: ' Blue  cup ', desc: '16 oz, <b>blue</b>', contact: 'Ann, 555 0100', picture: PNG.toString('base64') };
  const ask = (body, headers = {}) => call('POST', '/api/requests', body, { ...visitor, ...headers });
  for (const [missing, field] of [['name', 'rname'], ['desc', 'rdesc'], ['picture', 'rimage']]) {
    const r = await ask({ ...good, [missing]: '' });
    assert.deepEqual([r.status, (await r.json()).field], [400, field]);
  }
  assert.equal((await ask({ ...good, picture: Buffer.from('<svg onload=alert(1)>').toString('base64') })).status, 400, 'only real pictures');
  assert.equal((await ask(good, { 'x-store': '' })).status, 403);
  assert.equal((await ask(good)).status, 201);
  const [r] = (await pageData('/')).requests;
  assert.deepEqual([r.name, r.desc, r.contact], ['Blue cup', '16 oz, <b>blue</b>', 'Ann, 555 0100']);

  const seen = await (await fetch(base + '/')).text();
  assert.ok(!seen.includes('Blue cup') && !seen.includes('555 0100'), 'visitors never get the requests');
  const picture = '/requests/' + r.image, mine = await fetch(base + picture, { headers: { cookie } });
  assert.deepEqual([mine.status, mine.headers.get('cache-control')], [200, 'private, no-store']);
  assert.equal((await fetch(base + picture)).status, 404);
  assert.equal((await fetch(base + '/images/' + r.image)).status, 404);
  assert.equal((await call('DELETE', '/api/requests/' + r.id, undefined, visitor)).status, 401);

  for (let i = 0; i < 7; i++) assert.equal((await ask(good)).status, 201);
  assert.equal((await ask(good)).status, 429, 'one visitor cannot flood the store');
  assert.equal((await ask(good, { 'x-forwarded-for': '10.0.0.2' })).status, 201);
  for (const { id } of (await pageData('/')).requests) assert.equal((await call('DELETE', '/api/requests/' + id)).status, 200);
  assert.deepEqual((await pageData('/')).requests, []);
  assert.deepEqual(readdirSync(join(dir, 'requests')), [], 'the pictures go too');
});

test('categories get their new icons once, and the owner\'s own choices stay', () => {
  for (const { to } of LIST.icons.categories) assert.ok(ICONS[to], to);
  const own = mkdtempSync(join(tmpdir(), 'store-icons-')), c = openCatalog(own), old = new Map(LIST.icons.categories.map(x => [x.name, x.from]));
  c.load({ ...LIST, categories: LIST.categories.map(x => ({ ...x, icon: old.get(x.name) || x.icon })) });
  const set = change => c.saveCategories({ list: c.categories().map(change) }), before = set(x => x.name === 'Bags' ? { ...x, icon: 'truck' } : x);
  assert.equal(c.iconsOnce(LIST.icons), LIST.icons.categories.length - 1);
  const wanted = new Map(LIST.icons.categories.map(x => [x.name, x.to]));
  assert.deepEqual(c.categories(), before.map(x => ({ ...x, icon: x.name === 'Bags' ? 'truck' : wanted.get(x.name) || x.icon })), 'only the icons change, in the same order');
  assert.equal(c.iconsOnce(LIST.icons), null);
  c.close(); rmSync(own, { recursive: true });
});

test('a product leads back to its category, and a category to all products', async () => {
  cookie = (await login(PASSWORD)).headers.get('set-cookie').split(';')[0];
  const [cat] = (await pageData('/')).categories, inside = await addProduct('BACK-1', 'In a category', [cat.id]), loose = await addProduct('BACK-2', 'In none');
  const back = async (path, id) => new RegExp(`id="${id}" href="([^"]+)"[^>]*>([^<]+)<`).exec(await (await fetch(base + path)).text()).slice(1);
  const [url, name] = await back(`/product/${inside.id}/back-1`, 'itemback');
  assert.match(url, new RegExp(`^/category/${cat.id}/`));
  assert.equal(name.replace('&#38;', '&'), cat.name);
  assert.match((await back(`/zh/product/${inside.id}/back-1`, 'itemback'))[0], new RegExp(`^/zh/category/${cat.id}/`));
  assert.deepEqual(await back(`/product/${loose.id}/back-2`, 'itemback'), ['/', 'All products']);
  assert.deepEqual(await back(url, 'catback'), ['/', 'All products']);
});

test('customers register with a signed certificate, and only the owner can open their papers', async () => {
  cookie = (await login(PASSWORD)).headers.get('set-cookie').split(';')[0];
  const visitor = { cookie: '', 'x-forwarded-for': '10.0.1.1' }, picture = PNG.toString('base64');
  const good = { first: 'Ann', last: '李', title: 'Owner', phone: '(713) 555-0100', email: '', restaurant: '金碗 Golden Wok', company: 'Wok (Texas) \\ LLC', street: '123 Main St', city: 'Houston', state: 'TX', zip: '77001', permit: '1-23456-7890-1', items: 'Cups and lids', business: 'Restaurant', ownerId: picture, permitPic: picture, signature: [[[50, 50], [300, 120], [500, 40]]], password: 'boba tea 8' };
  const send = (change, headers = {}) => call('POST', '/api/register', { ...good, ...change }, { ...visitor, ...headers });
  for (const [change, field] of [[{ company: '' }, 'company'], [{ company: '金碗公司' }, 'company'], [{ permit: '1234567890' }, 'permit'], [{ zip: '7700' }, 'zip'], [{ email: 'ann' }, 'email'], [{ phone: '555-0100' }, 'phone'], [{ state: 'ZZ' }, 'state'], [{ ownerId: '' }, 'ownerId'], [{ permitPic: 'aGVsbG8=' }, 'permitPic'], [{ signature: [] }, 'signature'], [{ signature: [[[1, 1], [3, 3]]] }, 'signature'], [{ signature: 'x' }, 'signature'], [{ password: 'short' }, 'password'], [{ password: undefined }, 'password']]) {
    const r = await send(change);
    assert.deepEqual([r.status, (await r.json()).field], [400, field], JSON.stringify(change).slice(0, 60));
  }
  assert.deepEqual(readdirSync(join(dir, 'registrations')), [], 'nothing is kept from a form that was not finished');
  const done = await send({}), pdf = Buffer.from(await done.arrayBuffer()).toString('latin1');
  assert.deepEqual([done.status, done.headers.get('content-type')], [201, 'application/pdf']);
  assert.ok(pdf.startsWith('%PDF-') && pdf.includes('(Wok \\(Texas\\) \\\\ LLC) Tj') && pdf.includes('(Houston, TX 77001) Tj') && / l S\n/.test(pdf));
  const at = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(pdf)[1]), [, number, place] = /^xref\n0 1\n0{10} 65535 f \n(\d+) 1\n(\d{10})/.exec(pdf.slice(at));
  assert.ok(pdf.slice(Number(place)).startsWith(number + ' 0 obj'), 'the PDF points at the added text');

  assert.equal((await pageData('/')).registered, 1);
  assert.ok(!(await (await fetch(base + '/')).text()).includes('Golden Wok'));
  assert.equal((await call('GET', '/api/registrations', undefined, visitor)).status, 401);
  const [r] = (await (await call('GET', '/api/registrations')).json()).registrations;
  assert.deepEqual([r.restaurant, r.last, r.permit], ['金碗 Golden Wok', '李', '12345678901']);
  assert.equal((await pageData('/')).registered, 0, 'no longer new once the owner has looked');
  for (const name of [r.ownerId, r.permitPic, r.certificate]) {
    const mine = await fetch(base + '/registrations/' + name, { headers: { cookie } });
    assert.deepEqual([mine.status, mine.headers.get('cache-control')], [200, 'private, no-store']);
    for (const path of ['/registrations/', '/images/', '/requests/']) assert.equal((await fetch(base + path + name)).status, 404, 'visitors cannot open it');
  }
  assert.equal((await call('DELETE', '/api/registrations/' + r.id, undefined, visitor)).status, 401);
  assert.deepEqual((await (await call('DELETE', '/api/registrations/' + r.id)).json()).registrations, []);
  assert.deepEqual(readdirSync(join(dir, 'registrations')), [], 'the papers go too');
  for (const path of ['/register', '/zh/register']) assert.ok((await (await fetch(base + path)).text()).includes('id="signature"'));
});

test('the certificate fits long answers and reads the store address', () => {
  assert.deepEqual(sellerOf({ name: 'S', address: '1 Oak St, Houston, TX 77001' }), { name: 'S', street: '1 Oak St', city: 'Houston, TX 77001' });
  assert.deepEqual(sellerOf({ name: 'S', address: '1 Oak St\nSuite 2\nHouston, TX 77001' }), { name: 'S', street: '1 Oak St, Suite 2', city: 'Houston, TX 77001' });
  assert.deepEqual(sellerOf({ name: 'S', address: '' }), { name: 'S', street: '', city: '' });
  const v = clean({ items: 'word '.repeat(80), company: 'W'.repeat(100), business: 'x'.repeat(220) }), placed = layout(v, sellerOf({}), '12/31/2026');
  assert.equal(placed.filter(p => p.x === 48 && p.y < 400).map(p => p.text).join(' '), v.items, 'no words are lost');
  assert.equal(placed.filter(p => p.y === 687.5).length, 1);
});

test('a picture is brought down to three flat colors', () => {
  const draw = (w, h, color) => { const px = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) px.set([...color(i % w, i / w | 0), 255].slice(0, 4), i * 4); return px; };
  const stripes = draw(120, 60, (x, y) => y < 6 || y > 53 ? [255, 255, 255] : [[200, 20, 30], [20, 40, 160], [10, 120, 40], [240, 200, 20], [90, 10, 90], [0, 0, 0]][x / 20 | 0]);
  for (const mode of ['all', 'edge', 'keep']) { const r = reduce(stripes, 120, 60, mode); assert.ok(r.inks.length === 3 && Math.max(...r.map) === 3, mode); }
  // black ring with soft edges on white: one color, and the hole stays open or turns white as asked
  const ring = draw(100, 100, (x, y) => { const d = Math.abs(Math.hypot(x - 50, y - 50) - 30), v = Math.max(0, Math.min(1, (d - 6) / 3)) * 255; return [v, v, v]; });
  const all = reduce(ring, 100, 100, 'all'), edge = reduce(ring, 100, 100, 'edge'), mid = 50 * 100 + 50;
  assert.deepEqual([all.inks.length, all.map[0], all.map[mid]], [1, 0, 0]);
  assert.deepEqual([edge.inks.length, edge.map[0], edge.map[mid] > 0], [2, 0, true]);
  assert.equal(reduce(draw(20, 20, () => [255, 255, 255]), 20, 20).inks.length, 0, 'an empty picture has none');

  assert.deepEqual(fit(['#ff0000', '#00ff00'], ['#000000', '#111111', '#222222'], []), { inks: ['#ff0000', '#00ff00', '#222222'], slots: [0, 1] });
  assert.deepEqual(fit(['#fa0505', '#0000ff', '#00ff00'], ['#ff0000', '#000000', '#ffffff'], [0, 1, 2]).inks, ['#ff0000', '#000000', '#ffffff'], 'a second logo cannot bring a fourth color');
});

test('customers can design the 90, 95 and 98 mm cups, with three colors at most', async () => {
  assert.deepEqual(['PP90-16', 'PET98-24', 'pp95-16', 'PP90-Lid', 'PET98 Lid', 'PP105-32Cup', 'Boba 11X210'].map(code => cupOf({ code })?.mm), [90, 98, 95, undefined, undefined, undefined, undefined]);
  cookie = (await login(PASSWORD)).headers.get('set-cookie').split(';')[0];
  const add = async code => (await (await call('POST', '/api/products', { code, desc: 'A cup', image: '', cats: [] })).json());
  await add('PP90-77'); await add('PP105-77');
  const products = (await pageData('/')).products, cup = products.find(p => p.code === 'PP90-77'), other = products.find(p => p.code === 'PP105-77');
  const hidden = async p => /<p id="design" hidden>/.test(await (await fetch(`${base}/product/${p.id}/x`, { redirect: 'follow' })).text());
  assert.deepEqual([await hidden(cup), await hidden(other)], [false, true]);
  assert.ok((await (await fetch(`${base}/zh/design?cup=${cup.id}`)).text()).includes(`"first":${cup.id}`));

  const h = cupOf(cup).height, map = new Uint8Array(ART * h); map[0] = 1; map[ART * h - 1] = 3;
  const good = { cup: cup.id, name: 'Ann', contact: '713', business: 'Wok', amount: '5000', notes: '', height: h, inks: ['#ff0000', '#00ff00', '#0000ff'], art: Buffer.from(pack(map, ART, h)).toString('base64'), picture: PNG.toString('base64') };
  const visitor = { cookie: '', 'x-forwarded-for': '10.0.2.1' }, send = change => call('POST', '/api/designs', { ...good, ...change }, visitor);
  for (const [change, field] of [[{ inks: [...good.inks, '#123456'] }, 'inks'], [{ inks: good.inks.slice(0, 2) }, 'art'], [{ inks: ['red', '#00ff00', '#0000ff'] }, 'art'], [{ art: Buffer.alloc(ART / 4 * h).toString('base64') }, 'art'], [{ art: 'AAAA' }, 'art'], [{ picture: 'aGk=' }, 'art'], [{ name: ' ' }, 'name'], [{ contact: '' }, 'contact'], [{ cup: other.id }, 'cup'], [{ cup: 'x' }, 'cup']]) {
    const r = await send(change); assert.deepEqual([r.status, (await r.json()).field], [400, field], JSON.stringify(change).slice(0, 60));
  }
  assert.equal((await send({})).status, 201);
  assert.equal((await pageData('/')).designed, 1);
  assert.equal((await call('GET', '/api/designs', undefined, visitor)).status, 401);
  const [d] = (await (await call('GET', '/api/designs')).json()).designs;
  assert.deepEqual([d.code, d.name, d.inks.length], ['PP90-77', 'Ann', 3]);
  const file = await fetch(`${base}/designs/${d.art}`, { headers: { cookie } }), png = Buffer.from(await file.arrayBuffer());
  assert.deepEqual([file.status, png.readUInt32BE(16), png.readUInt32BE(20), png[25]], [200, ART, h, 3], 'a PNG with a palette');
  for (const name of [d.art, d.picture]) assert.equal((await fetch(`${base}/designs/${name}`)).status, 404, 'visitors cannot open it');
  assert.deepEqual((await (await call('DELETE', '/api/designs/' + d.id)).json()).designs, []);
  assert.deepEqual(readdirSync(join(dir, 'designs')), []);
});

test('every sentence a page asks for exists', () => {
  for (const page of ['page', 'login', 'register', 'design']) for (const [, key] of readFileSync(new URL(`../views/${page}.html`, import.meta.url), 'utf8').matchAll(/\{\{t\.(\w+)\}\}/g)) assert.equal(typeof TEXT.en[key], 'string', `${page}: ${key}`);
});

test('the letter styles for cups are served', async () => {
  const css = await (await fetch(base + '/fonts.css')).text(), names = [...css.matchAll(/url\((\/fonts\/[^)]+)\)/g)].map(m => m[1]);
  assert.ok(names.length > 300);
  for (const name of [names[0], names.at(-1)]) { const r = await fetch(base + name); assert.deepEqual([r.status, r.headers.get('content-type')], [200, 'font/woff2']); }
  assert.deepEqual(names.filter(name => !readdirSync(new URL('../public/fonts', import.meta.url)).includes(name.slice(7))), []);
  assert.equal((await fetch(base + '/fonts/nope.woff2')).status, 404);
  assert.deepEqual(Object.keys(TEXT.zh.fonts), Object.keys(TEXT.en.fonts));
});

test('the logo is on every page', async () => {
  for (const path of ['/', '/zh/', '/list', '/register', '/design', '/admin']) assert.match(await (await fetch(base + path)).text(), /<a class="logo"[^>]*><picture>.*src="\/logo\.svg" alt="[^"]+"/, path);
  const home = await (await fetch(base + '/')).text();
  assert.ok(home.indexOf('id="biglogo"') > home.indexOf('</main>') && home.indexOf('id="biglogo"') < home.indexOf('id="ask"'), 'and large, just before the product request');
  for (const file of ['/logo.svg', '/logo-dark.svg', '/icon.svg']) assert.equal((await fetch(base + file)).headers.get('content-type'), 'image/svg+xml');
});

test('customers sign in to their own profile, and the owner can help when a password is forgotten', async () => {
  cookie = (await login(PASSWORD)).headers.get('set-cookie').split(';')[0];
  const picture = PNG.toString('base64'), who = { cookie: '', 'x-forwarded-for': '10.0.3.1' };
  const join = phone => call('POST', '/api/register', { first: 'Ann', last: 'Li', title: 'Owner', phone, restaurant: 'Golden <Wok>', company: 'Wok LLC', street: '1 Main St', city: 'Houston', state: 'TX', zip: '77001', permit: '12345678901', items: 'Cups', business: 'Restaurant', ownerId: picture, permitPic: picture, signature: [[[50, 50], [300, 120]]], password: 'first pass' }, who);
  const signIn = async (phone, password, from = '10.0.3.2') => { const r = await call('POST', '/api/signin', { phone, password }, { cookie: '', 'x-forwarded-for': from }); return [r.status, r.headers.get('set-cookie')?.split(';')[0]]; };
  const profile = async mine => (await (await fetch(base + '/profile', { headers: { cookie: mine || '' } })).text());
  const joined = await join('(713) 555-0199'), mine = joined.headers.get('set-cookie');
  assert.ok(joined.status === 201 && /^store_customer=.*HttpOnly; SameSite=Lax/.test(mine), 'signed in by registering');
  const again = await join('+1 713 555 0199'); assert.deepEqual([again.status, (await again.json()).field], [400, 'phone']);

  assert.ok(!(await profile()).includes('Golden'));
  const page = await profile(mine.split(';')[0]); assert.ok(page.includes('Golden &#60;Wok&#62;') && page.includes('12345678901'));
  assert.ok((await (await fetch(base + '/')).text()).includes('id="join"'));
  const home = await (await fetch(base + '/', { headers: { cookie: mine.split(';')[0] } })).text(); assert.ok(!home.includes('id="join"') && home.includes('"phone":"(713) 555-0199"') && !home.includes('12345678901'));
  const pdf = cookieOf => fetch(base + '/my/certificate.pdf', { headers: { cookie: cookieOf }, redirect: 'manual' });
  assert.deepEqual([(await pdf(mine.split(';')[0])).headers.get('content-type'), (await pdf('')).status], ['application/pdf', 303]);

  assert.equal((await signIn('713-555-0199', 'wrong one'))[0], 401); assert.equal((await signIn('000', ''))[0], 401);
  const [ok, session] = await signIn('7135550199', 'first pass'); assert.equal(ok, 200);
  const [id, until, sig] = session.split('=')[1].split('.');
  assert.ok(!(await profile(`store_customer=${Number(id) + 1}.${until}.${sig}`)).includes('12345678901') && !(await profile(`store_customer=${id}.${Number(until) + 1}.${sig}`)).includes('12345678901'), 'a cookie cannot be made up');
  for (const path of ['/api/registrations', '/api/designs']) assert.equal((await call('GET', path, undefined, { cookie: session })).status, 401, 'a customer is not the owner');
  assert.equal((await call('POST', `/api/registrations/${id}/code`, {}, { cookie: session })).status, 401);

  const change = (body, as) => call('POST', '/api/password', body, { cookie: as, 'x-forwarded-for': '10.0.3.4' });
  assert.equal((await change({ now: 'nope', password: 'second pass' }, session)).status, 400); assert.equal((await change({ now: 'first pass', password: 'short' }, session)).status, 400);
  assert.equal((await change({ now: 'first pass', password: 'second pass' }, session)).status, 200);
  assert.ok(!(await profile(session)).includes('12345678901'), 'other devices are signed out');
  const list = (await (await call('GET', '/api/registrations')).json()).registrations; assert.ok(!JSON.stringify(list).includes('pass'));
  const { code } = await (await call('POST', `/api/registrations/${id}/code`, {})).json(); assert.match(code, /^\d{4}-\d{4}$/);
  assert.equal((await signIn('7135550199', 'second pass'))[0], 401);
  const [, temp] = await signIn('7135550199', code.replace('-', ' ')); assert.equal((await change({ password: 'third pass' }, temp)).status, 200, 'after a code, no old password is asked for');
  assert.equal((await signIn('7135550199', code))[0], 401);
  for (let i = 0; i < 10; i++) await signIn('7135550199', 'guess ' + i, '10.0.4.' + i);
  assert.equal((await signIn('7135550199', 'third pass', '10.0.5.1'))[0], 429, 'guessing is stopped');
  await call('DELETE', '/api/registrations/' + id); assert.deepEqual(readdirSync(new URL('file://' + dir + '/registrations')), []);
});

test('customers keep favorites with their profile', async () => {
  cookie = (await login(PASSWORD)).headers.get('set-cookie').split(';')[0];
  const picture = PNG.toString('base64'), visitor = { cookie: '', 'x-forwarded-for': '10.0.6.1' }, ids = [];
  const join = async (phone, from) => (await call('POST', '/api/register', { first: 'Ann', last: 'Li', title: 'Owner', phone, restaurant: 'Wok', company: 'Wok LLC', street: '1 Main St', city: 'Houston', state: 'TX', zip: '77001', permit: '12345678901', items: 'Cups', business: 'Restaurant', ownerId: picture, permitPic: picture, signature: [[[50, 50], [300, 120]]], password: 'first pass' }, { cookie: '', 'x-forwarded-for': from })).headers.get('set-cookie').split(';')[0];
  const [ann, bob] = [await join('713 555 0111', '10.0.6.2'), await join('713 555 0222', '10.0.6.3')];
  for (const code of ['FAV-1', 'FAV-2']) { const r = await call('POST', '/api/products', { code, desc: 'A favorite cup' }); assert.ok(r.ok); await r.text(); ids.push(JSON.parse(/id="data">(.*?)<\/script>/s.exec(await (await fetch(base + '/')).text())[1]).products.find(p => p.code === code).id); }
  const like = (id, on, as) => call('POST', '/api/favorites', { id, on }, { cookie: as }), page = (path, as) => fetch(base + path, { headers: { cookie: as }, redirect: 'manual' });
  assert.equal((await call('POST', '/api/favorites', { id: ids[0], on: true }, visitor)).status, 401);
  assert.equal((await page('/favorites', '')).headers.get('location'), '/profile');
  for (const bad of [999999, 'x', null, 1.5]) assert.equal((await like(bad, true, ann)).status, 404);
  await like(ids[0], true, ann); await like(ids[0], true, ann);
  assert.deepEqual((await (await like(ids[1], true, ann)).json()).favorites.toSorted(), ids.toSorted());
  const mine = await (await page('/favorites', ann)).text(); assert.ok(mine.includes(`data-id="${ids[0]}"`) && mine.includes(`data-id="${ids[1]}"`) && mine.includes('noindex'));
  assert.ok((await (await page('/profile', ann)).text()).includes('FAV-1') && !(await (await page('/profile', bob)).text()).includes('FAV-1'), 'each customer has their own');
  assert.deepEqual((await (await like(ids[0], false, ann)).json()).favorites, [ids[1]]);
  assert.ok((await call('DELETE', '/api/products/' + ids[1])).ok); assert.deepEqual((await (await like(ids[0], false, ann)).json()).favorites, [], 'a deleted product leaves the favorites');
  await call('DELETE', '/api/products/' + ids[0]);
  const home = await (await fetch(base + '/')).text(); assert.ok(home.indexOf('id="join"') < home.indexOf('class="flag"') && home.indexOf('class="flag"') < home.indexOf('class="person"'), 'the profile is to the right of the language');
  for (const r of (await (await call('GET', '/api/registrations')).json()).registrations) assert.ok((await call('DELETE', '/api/registrations/' + r.id)).ok);
});
