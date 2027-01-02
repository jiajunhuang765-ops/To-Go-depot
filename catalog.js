// Products live in one SQLite file, images as plain files beside it.
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ICONS, STARTERS } from './public/icons.js';
import { norm } from './public/search.js';
import { UNITS } from './public/text.js';
import { clean, cleanSignature, isSigned, problems, sellerOf } from './public/certificate.js';
import { certificatePdf } from './certificate-pdf.js';
import { ART, MAX_INKS, cupOf } from './public/cup.js';
import { artPng } from './art-png.js';

const MAX_REQUESTS = 200; // so that requests can never fill the disk
const MAX_PAPERS = 400e6; // bytes of registration papers
const MAX_DESIGNS = 150e6; // bytes of cup designs
export const PAPER_NAME = /^[a-f0-9]{24}\.(jpg|png|webp|gif|pdf)$/;
export const IMAGE_NAME = /^[a-f0-9]{24}\.(jpg|png|webp|gif)$/;

const phoneKey = phone => String(phone ?? '').replace(/\D/g, '').slice(-10);
const hashed = (password, salt = randomBytes(16).toString('hex')) => salt + ':' + scryptSync(password, salt, 32).toString('hex');
const matches = (password, stored) => { const [salt, hash] = (stored || hashed('')).split(':'); return timingSafeEqual(Buffer.from(hashed(password, salt).split(':')[1], 'hex'), Buffer.from(hash, 'hex')) && !!stored; };
const goodPassword = (password, field) => { if (typeof password !== 'string' || password.length < 8 || password.length > 200) throw new Invalid(field, 'needPassword'); return password; };

// `key` names a sentence in public/text.js, so the server can answer in the reader's language.
export class Invalid extends Error {
  constructor(field, key, args = [], extra = {}) { super(key); this.field = field; this.key = key; this.args = args; this.extra = extra; }
}

function imageType(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (/^GIF8[79]a$/.test(b.toString('latin1', 0, 6))) return 'gif';
  return null;
}

export function openCatalog(dataDir) {
  const imageDir = join(dataDir, 'images'), requestDir = join(dataDir, 'requests'), paperDir = join(dataDir, 'registrations'), designDir = join(dataDir, 'designs'); // customers' pictures stay apart: only the owner sees them
  for (const folder of [imageDir, requestDir, paperDir, designDir]) mkdirSync(folder, { recursive: true });
  const db = new DatabaseSync(join(dataDir, 'store.db'));
  db.exec(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL,
    code_key TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    image TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL)`);
  db.exec('PRAGMA foreign_keys = ON');
  const fresh = !db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'categories'").get();
  db.exec(`CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, icon TEXT NOT NULL, position INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS product_categories (
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    PRIMARY KEY (product_id, category_id)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT NOT NULL, contact TEXT NOT NULL, image TEXT NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT, details TEXT NOT NULL, owner_id TEXT NOT NULL, permit TEXT NOT NULL, certificate TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS favorites (
    customer_id INTEGER NOT NULL REFERENCES registrations(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    added_at INTEGER NOT NULL, PRIMARY KEY (customer_id, product_id)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS designs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, details TEXT NOT NULL, art TEXT NOT NULL, picture TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  // Columns added after the first version, for stores that already have products.
  for (const [table, column] of [['products', 'description_zh'], ['products', 'unit'], ['products', 'stock'], ['categories', 'name_zh'], ['registrations', 'phone_key'], ['registrations', 'pass'], ['registrations', 'code_until']]) {
    if (db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column)) continue;
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} TEXT NOT NULL DEFAULT ''`);
    if (column === 'name_zh') for (const [name, icon, zh] of STARTERS) db.prepare('UPDATE categories SET name_zh = ? WHERE name = ? AND icon = ?').run(zh, name, icon);
  }
  for (const r of db.prepare("SELECT id, details FROM registrations WHERE phone_key = ''").all()) db.prepare('UPDATE registrations SET phone_key = ? WHERE id = ?').run(phoneKey(JSON.parse(r.details).phone), r.id);
  const PRODUCT = 'SELECT id, code, description AS desc, description_zh AS descZh, unit, stock, image FROM products';
  const sql = {
    all: db.prepare(PRODUCT + ' ORDER BY id DESC'),
    one: db.prepare(PRODUCT + ' WHERE id = ?'),
    byKey: db.prepare('SELECT id, code FROM products WHERE code_key = ?'),
    add: db.prepare('INSERT INTO products (code, code_key, description, description_zh, unit, stock, image, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    edit: db.prepare('UPDATE products SET code = ?, code_key = ?, description = ?, description_zh = ?, unit = ?, stock = ?, image = ?, updated_at = ? WHERE id = ?'),
    del: db.prepare('DELETE FROM products WHERE id = ?'),
    cats: db.prepare('SELECT id, name, name_zh AS nameZh, icon FROM categories ORDER BY position, id'),
    addCat: db.prepare('INSERT INTO categories (name, name_zh, icon, position) VALUES (?, ?, ?, ?)'),
    editCat: db.prepare('UPDATE categories SET name = ?, name_zh = ?, icon = ?, position = ? WHERE id = ?'),
    setting: db.prepare('SELECT value FROM settings WHERE key = ?'),
    setSetting: db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value'),
    delCat: db.prepare('DELETE FROM categories WHERE id = ?'),
    links: db.prepare('SELECT product_id AS p, category_id AS c FROM product_categories'),
    linksOf: db.prepare('SELECT category_id AS c FROM product_categories WHERE product_id = ?'),
    link: db.prepare('INSERT OR IGNORE INTO product_categories (product_id, category_id) VALUES (?, ?)'),
    requests: db.prepare('SELECT id, name, description AS desc, contact, image, created_at AS at FROM requests ORDER BY id DESC'),
    addRequest: db.prepare('INSERT INTO requests (name, description, contact, image, created_at) VALUES (?, ?, ?, ?, ?)'),
    delRequest: db.prepare('DELETE FROM requests WHERE id = ? RETURNING image'),
    papers: db.prepare('SELECT id, details, owner_id AS ownerId, permit AS permitPic, certificate, created_at AS at FROM registrations ORDER BY id DESC'),
    addPapers: db.prepare('INSERT INTO registrations (details, owner_id, permit, certificate, created_at, phone_key, pass) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    delPapers: db.prepare('DELETE FROM registrations WHERE id = ? RETURNING owner_id, permit, certificate'),
    byPhone: db.prepare('SELECT id, pass, code_until AS codeUntil FROM registrations WHERE phone_key = ? ORDER BY id DESC'),
    customer: db.prepare('SELECT id, details, certificate, pass, code_until AS codeUntil FROM registrations WHERE id = ?'),
    favorites: db.prepare('SELECT product_id AS id FROM favorites WHERE customer_id = ? ORDER BY added_at DESC, product_id DESC'),
    addFavorite: db.prepare('INSERT OR IGNORE INTO favorites (customer_id, product_id, added_at) VALUES (?, ?, ?)'),
    delFavorite: db.prepare('DELETE FROM favorites WHERE customer_id = ? AND product_id = ?'),
    setPass: db.prepare('UPDATE registrations SET pass = ?, code_until = ? WHERE id = ?'),
    unread: db.prepare('SELECT count(*) AS n FROM registrations WHERE seen = 0'),
    read: db.prepare('UPDATE registrations SET seen = 1'),
    designs: db.prepare('SELECT id, details, art, picture, created_at AS at FROM designs ORDER BY id DESC'),
    addDesign: db.prepare('INSERT INTO designs (details, art, picture, created_at) VALUES (?, ?, ?, ?)'),
    delDesign: db.prepare('DELETE FROM designs WHERE id = ? RETURNING art, picture'),
    newDesigns: db.prepare('SELECT count(*) AS n FROM designs WHERE seen = 0'),
    seenDesigns: db.prepare('UPDATE designs SET seen = 1'),
    unlink: db.prepare('DELETE FROM product_categories WHERE product_id = ?'),
  };
  const together = work => { // all of it is saved, or none of it
    db.exec('BEGIN');
    try { const out = work(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  if (fresh) together(() => STARTERS.forEach(([name, icon, zh], i) => sql.addCat.run(name, zh, icon, i)));
  const setLinks = (id, cats) => { sql.unlink.run(id); for (const c of cats) sql.link.run(id, c); };
  const removeImage = name => { if (IMAGE_NAME.test(name)) rmSync(join(imageDir, name), { force: true }); };

  // Uploads that never became part of a product are dropped after a day.
  const used = new Set(sql.all.all().map(p => p.image));
  for (const name of readdirSync(imageDir)) {
    if (!used.has(name) && Date.now() - statSync(join(imageDir, name)).mtimeMs > 864e5) removeImage(name);
  }

  function check(input, id) {
    const code = String(input?.code ?? '').trim().replace(/\s+/g, ' ');
    const [desc, descZh] = ['desc', 'descZh'].map(k => String(input?.[k] ?? '').replace(/\r\n?/g, '\n').trim());
    const unit = UNITS.includes(input?.unit) ? input.unit : '', stock = input?.stock === 'out' ? 'out' : '';
    const image = String(input?.image ?? '');
    if (!code) throw new Invalid('code', 'needCode');
    if (code.length > 60) throw new Invalid('code', 'longCode');
    if (!desc && !descZh) throw new Invalid('desc', 'needDesc');
    if (desc.length > 4000 || descZh.length > 4000) throw new Invalid('desc', 'longDesc');
    if (image && (!IMAGE_NAME.test(image) || !existsSync(join(imageDir, image)))) throw new Invalid('image', 'badImage');
    const twin = sql.byKey.get(norm(code));
    if (twin && twin.id !== id) throw new Invalid('code', 'taken', [twin.code], { existing: twin.id });
    const known = new Set(sql.cats.all().map(c => c.id));
    const cats = (Array.isArray(input?.cats) ? input.cats : []).filter(c => known.has(c));
    return { code, desc, descZh, unit, stock, image, cats };
  }
  const values = p => [p.code, norm(p.code), p.desc, p.descZh, p.unit, p.stock, p.image];

  return {
    imageDir,
    all() {
      const cats = new Map();
      for (const { p, c } of sql.links.all()) cats.has(p) ? cats.get(p).push(c) : cats.set(p, [c]);
      return sql.all.all().map(p => ({ ...p, cats: cats.get(p.id) || [] }));
    },
    get: id => { const p = sql.one.get(id); return p ? { ...p, cats: sql.linksOf.all(id).map(l => l.c) } : null; },
    add(input) {
      const p = check(input), now = Date.now();
      return this.get(together(() => {
        const id = Number(sql.add.run(...values(p), now, now).lastInsertRowid);
        setLinks(id, p.cats);
        return id;
      }));
    },
    update(id, input) {
      const old = this.get(id);
      if (!old) return null;
      const p = check({ ...input, image: input?.image || old.image }, id);
      together(() => { sql.edit.run(...values(p), Date.now(), id); setLinks(id, p.cats); });
      if (p.image !== old.image) removeImage(old.image);
      return this.get(id);
    },
    remove(id) {
      const old = this.get(id);
      if (!old) return false;
      sql.del.run(id);
      removeImage(old.image);
      return true;
    },
    details: () => ({ name: '', address: '', phone: '', email: '', ...JSON.parse(sql.setting.get('details')?.value || '{}') }),
    saveDetails(input) {
      const text = (key, max) => String(input?.[key] ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
      const details = { name: text('name', 60), address: text('address', 300), phone: text('phone', 60), email: text('email', 120) };
      if (!details.name) throw new Invalid('name', 'needName');
      sql.setSetting.run('details', JSON.stringify(details));
      return details;
    },
    categories: () => sql.cats.all().map(c => ({ ...c })),
    // Takes the edited list in its new order, plus the ids to delete. Products in a deleted category stay.
    saveCategories(input) {
      const ids = new Set(sql.cats.all().map(c => c.id)), seen = new Set();
      const gone = new Set((Array.isArray(input?.remove) ? input.remove : []).filter(id => ids.has(id)));
      const list = (Array.isArray(input?.list) ? input.list : []).slice(0, 200).map((c, index) => {
        const [name, nameZh] = ['name', 'nameZh'].map(k => String(c?.[k] ?? '').trim().replace(/\s+/g, ' ')), either = name || nameZh;
        if (!either) throw new Invalid('category', 'needCategory', [], { index });
        if (name.length > 40 || nameZh.length > 40) throw new Invalid('category', 'longCategory', [], { index });
        if (seen.has(norm(either))) throw new Invalid('category', 'twinCategory', [either], { index });
        seen.add(norm(either));
        return { id: ids.has(c.id) && !gone.has(c.id) ? c.id : 0, name, nameZh, icon: Object.hasOwn(ICONS, c.icon) ? c.icon : 'tag' };
      });
      together(() => {
        for (const id of gone) sql.delCat.run(id);
        list.forEach((c, i) => c.id ? sql.editCat.run(c.name, c.nameZh, c.icon, i, c.id) : sql.addCat.run(c.name, c.nameZh, c.icon, i));
      });
      return this.categories();
    },
    saveImage(bytes) {
      const type = imageType(bytes);
      if (!type) throw new Invalid('image', 'notImage');
      const name = randomBytes(12).toString('hex') + '.' + type;
      writeFileSync(join(imageDir, name), bytes);
      return name;
    },
    // ---- products customers asked for
    requestDir,
    requests: () => sql.requests.all().map(r => ({ ...r })),
    addRequest(input) {
      const text = key => String(input?.[key] ?? '').replace(/\r\n?/g, '\n').trim();
      const name = text('name').replace(/\s+/g, ' ').slice(0, 120), desc = text('desc').slice(0, 2000), contact = text('contact').slice(0, 200);
      if (!name) throw new Invalid('rname', 'needRequestName');
      if (!desc) throw new Invalid('rdesc', 'needRequestDesc');
      const bytes = Buffer.from(text('picture'), 'base64'), type = imageType(bytes);
      if (!type) throw new Invalid('rimage', bytes.length ? 'notImage' : 'needPicture');
      if (sql.requests.all().length >= MAX_REQUESTS) throw new Invalid('', 'requestsFull');
      const image = randomBytes(12).toString('hex') + '.' + type;
      writeFileSync(join(requestDir, image), bytes);
      sql.addRequest.run(name, desc, contact, image, Date.now());
    },
    removeRequest(id) {
      const old = sql.delRequest.get(id);
      if (old && IMAGE_NAME.test(old.image)) rmSync(join(requestDir, old.image), { force: true });
      return !!old;
    },
    // ---- cups that customers designed: the picture they saw, and a print file made here from at most three colors
    designDir,
    designs: () => sql.designs.all().map(({ details, ...d }) => ({ ...JSON.parse(details), ...d })),
    newDesigns: () => sql.newDesigns.get().n,
    seenDesigns: () => { sql.seenDesigns.run(); },
    addDesign(input) {
      const product = Number.isSafeInteger(input?.cup) && sql.one.get(input.cup), cup = cupOf(product);
      if (!cup) throw new Invalid('cup', 'badRequest');
      const text = (key, max) => String(input[key] ?? '').trim().slice(0, max);
      const v = { name: text('name', 80), contact: text('contact', 120), business: text('business', 100), amount: text('amount', 60), notes: text('notes', 600) };
      for (const key of ['name', 'contact']) if (!v[key]) throw new Invalid(key, 'needThis');
      const inks = Array.isArray(input.inks) ? input.inks : [];
      if (inks.length > MAX_INKS) throw new Invalid('inks', 'threeInks');
      if (!inks.length) throw new Invalid('art', 'needDesign');
      const art = Buffer.from(String(input.art ?? ''), 'base64'), picture = Buffer.from(String(input.picture ?? ''), 'base64');
      if (inks.some(c => !/^#[0-9a-f]{6}$/i.test(c)) || input.height !== cup.height || art.length !== ART / 4 * cup.height || imageType(picture) !== 'png') throw new Invalid('art', 'badRequest');
      let drawn = false;
      for (const byte of art) if (byte) { drawn = true; for (let s = 0; s < 8; s += 2) if ((byte >> s & 3) > inks.length) throw new Invalid('art', 'badRequest'); }
      if (!drawn) throw new Invalid('art', 'needDesign');
      if (readdirSync(designDir).reduce((sum, name) => sum + statSync(join(designDir, name)).size, 0) > MAX_DESIGNS) throw new Invalid('', 'designsFull');
      const names = [artPng(art, ART, cup.height, inks), picture].map(bytes => { const name = randomBytes(12).toString('hex') + '.png'; writeFileSync(join(designDir, name), bytes, { mode: 0o600 }); return name; });
      sql.addDesign.run(JSON.stringify({ ...v, code: product.code, product: product.desc, inks }), ...names, Date.now());
    },
    removeDesign(id) {
      const old = sql.delDesign.get(id);
      for (const name of Object.values(old || {})) if (PAPER_NAME.test(name)) rmSync(join(designDir, name), { force: true });
    },
    // ---- customers who registered, with their papers
    paperDir,
    registrations: () => sql.papers.all().map(({ details, ...r }) => ({ ...JSON.parse(details), ...r })),
    newRegistrations: () => sql.unread.get().n,
    seenRegistrations: () => { sql.read.run(); },
    // Checks everything, makes the signed certificate and keeps it. Returns the PDF for the customer.
    register(input, seller, date) {
      const v = clean(input), [[field, key] = []] = Object.entries(problems(v));
      if (field) throw new Invalid(field, key);
      goodPassword(input.password, 'password');
      if (sql.byPhone.all(phoneKey(v.phone)).some(r => r.pass)) throw new Invalid('phone', 'phoneTaken');
      const pictures = ['ownerId', 'permitPic'].map(field => {
        const bytes = Buffer.from(String(input?.[field] ?? ''), 'base64'), type = imageType(bytes);
        if (!type) throw new Invalid(field, bytes.length ? 'notImage' : 'needThisPicture');
        return [bytes, type];
      });
      const strokes = cleanSignature(input?.signature);
      if (!isSigned(strokes)) throw new Invalid('signature', 'needSignature');
      if (readdirSync(paperDir).reduce((sum, name) => sum + statSync(join(paperDir, name)).size, 0) > MAX_PAPERS) throw new Invalid('', 'registrationsFull');
      const pdf = certificatePdf(v, sellerOf(seller), date, strokes);
      const names = [...pictures, [pdf, 'pdf']].map(([bytes, type]) => { const name = randomBytes(12).toString('hex') + '.' + type; writeFileSync(join(paperDir, name), bytes, { mode: 0o600 }); return name; });
      const { lastInsertRowid } = sql.addPapers.run(JSON.stringify(v), ...names, Date.now(), phoneKey(v.phone), hashed(input.password));
      return { pdf, id: Number(lastInsertRowid) };
    },
    // ---- a customer's own sign-in: their phone number and password, or for a week a code from the store
    customer(id) { const r = sql.customer.get(id); return r ? { id: r.id, ...JSON.parse(r.details), certificate: r.certificate, pass: r.pass, hasCode: !!r.codeUntil } : null; },
    signIn(phone, password) {
      const given = String(password ?? '').slice(0, 200), rows = sql.byPhone.all(phoneKey(phone)).filter(r => r.pass && !(r.codeUntil && Number(r.codeUntil) < Date.now())).slice(0, 3);
      if (!rows.length) { matches(given, ''); return 0; }
      return rows.find(r => matches(r.codeUntil ? given.replace(/\D/g, '') : given, r.pass))?.id || 0;
    },
    favorites: id => sql.favorites.all(id).map(r => r.id), // newest first
    setFavorite(customer, product, on) {
      if (!Number.isSafeInteger(product) || !sql.one.get(product)) return false;
      on ? sql.addFavorite.run(customer, product, Date.now()) : sql.delFavorite.run(customer, product);
      return true;
    },
    changePassword(id, now, next) {
      const r = sql.customer.get(id);
      if (!r.codeUntil && !matches(String(now ?? '').slice(0, 200), r.pass)) throw new Invalid('now', 'wrongPassword');
      sql.setPass.run(hashed(goodPassword(next, 'next')), '', id);
    },
    makeCode(id) {
      if (!sql.customer.get(id)) return null;
      const code = String(randomInt(1e8)).padStart(8, '0');
      sql.setPass.run(hashed(code), String(Date.now() + 7 * 864e5), id);
      return code.slice(0, 4) + '-' + code.slice(4);
    },
    removeRegistration(id) {
      const old = sql.delPapers.get(id);
      for (const name of Object.values(old || {})) if (PAPER_NAME.test(name)) rmSync(join(paperDir, name), { force: true });
    },
    // Adds a product list that came with the site, once. Codes the store already has are left as they are,
    // and because the list is marked as done, products edited or deleted later stay that way.
    load(list) {
      const mark = 'loaded ' + list.id;
      if (sql.setting.get(mark)) return null;
      return together(() => {
        // Starting categories make way for the list's own, unless they were changed or have products in them.
        const inUse = new Set(sql.links.all().map(l => l.c));
        for (const c of sql.cats.all()) if (!inUse.has(c.id) && STARTERS.some(([name, icon]) => name === c.name && icon === c.icon)) sql.delCat.run(c.id);
        const kept = sql.cats.all();
        const ids = list.categories.map((c, i) => kept.find(k => norm(k.name) === norm(c.name))?.id ?? Number(sql.addCat.run(c.name, c.nameZh, c.icon, i - list.categories.length).lastInsertRowid));
        sql.cats.all().forEach((c, i) => sql.editCat.run(c.name, c.nameZh, c.icon, i, c.id));
        let added = 0; const now = Date.now();
        for (const item of list.products.toReversed()) { // the newest product is shown first, so the first in the list goes in last
          if (sql.byKey.get(norm(item.code))) continue;
          const p = check({ ...item, image: '', cats: item.cat === null ? [] : [ids[item.cat]] });
          setLinks(Number(sql.add.run(...values(p), now, now).lastInsertRowid), p.cats);
          added++;
        }
        sql.setSetting.run(mark, new Date(now).toISOString());
        return added;
      });
    },
    // Takes products off the store that the owner asked to have removed, once. The same code can be added again later.
    removeOnce({ id, codes }) {
      const mark = 'removed ' + id;
      if (sql.setting.get(mark)) return null;
      const gone = codes.map(code => sql.byKey.get(norm(code))).filter(Boolean).filter(p => this.remove(p.id)).length;
      sql.setSetting.run(mark, new Date().toISOString());
      return gone;
    },
    // Makes changes the owner asked for, once. With `when`, only if the product still says that, so later edits stay.
    changeOnce({ id, products }) {
      const mark = 'reworded ' + id; // live stores already have marks with this name
      if (sql.setting.get(mark)) return null;
      return together(() => {
        let changed = 0;
        for (const { code, when = {}, set } of products) {
          const p = this.get(sql.byKey.get(norm(code))?.id ?? 0);
          if (!p || Object.keys(when).some(k => p[k] !== when[k])) continue;
          sql.edit.run(...values({ ...p, ...set }), Date.now(), p.id);
          changed++;
        }
        sql.setSetting.run(mark, new Date().toISOString());
        return changed;
      });
    },
    // Gives categories new icons, once. One that was renamed or given another icon on the site stays.
    iconsOnce({ id, categories }) {
      const mark = 'icons ' + id;
      if (sql.setting.get(mark)) return null;
      return together(() => {
        const now = sql.cats.all(); let changed = 0;
        for (const { name, from, to } of categories) {
          const c = now.find(c => c.name === name && c.icon === from);
          if (c) { sql.editCat.run(c.name, c.nameZh, to, now.indexOf(c), c.id); changed++; }
        }
        sql.setSetting.run(mark, new Date().toISOString());
        return changed;
      });
    },
    // Puts the photos that came with the site on their products, once. A product that already has a photo keeps it.
    addPhotos({ id, photos }, folder) {
      const mark = 'photos ' + id;
      if (sql.setting.get(mark)) return null;
      return together(() => {
        let added = 0;
        for (const { code, file } of photos) {
          const p = this.get(sql.byKey.get(norm(code))?.id ?? 0);
          if (!p || p.image) continue;
          sql.edit.run(...values({ ...p, image: this.saveImage(readFileSync(join(folder, file))) }), Date.now(), p.id);
          added++;
        }
        sql.setSetting.run(mark, new Date().toISOString());
        return added;
      });
    },
    close: () => db.close(),
  };
}
