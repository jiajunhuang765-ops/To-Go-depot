import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../server.js';
import { find } from '../public/search.js';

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
  for (const [body, field] of [[{ code: '', desc: 'x' }, 'code'], [{ code: 'A', desc: ' ' }, 'desc'], [{ code: 'A', desc: 'x' }, 'image'], [{ code: 'A', desc: 'x', image: '../secret' }, 'image']]) {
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
