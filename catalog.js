// Products live in one SQLite file, images as plain files beside it.
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ICONS, STARTERS } from './public/icons.js';
import { norm } from './public/search.js';

export const IMAGE_NAME = /^[a-f0-9]{24}\.(jpg|png|webp|gif)$/;

export class Invalid extends Error {
  constructor(field, message, extra = {}) { super(message); this.field = field; this.extra = extra; }
}

function imageType(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (/^GIF8[79]a$/.test(b.toString('latin1', 0, 6))) return 'gif';
  return null;
}

export function openCatalog(dataDir) {
  const imageDir = join(dataDir, 'images');
  mkdirSync(imageDir, { recursive: true });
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
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  const sql = {
    all: db.prepare('SELECT id, code, description AS desc, image FROM products ORDER BY id DESC'),
    one: db.prepare('SELECT id, code, description AS desc, image FROM products WHERE id = ?'),
    byKey: db.prepare('SELECT id, code FROM products WHERE code_key = ?'),
    add: db.prepare('INSERT INTO products (code, code_key, description, image, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'),
    edit: db.prepare('UPDATE products SET code = ?, code_key = ?, description = ?, image = ?, updated_at = ? WHERE id = ?'),
    del: db.prepare('DELETE FROM products WHERE id = ?'),
    cats: db.prepare('SELECT id, name, icon FROM categories ORDER BY position, id'),
    addCat: db.prepare('INSERT INTO categories (name, icon, position) VALUES (?, ?, ?)'),
    editCat: db.prepare('UPDATE categories SET name = ?, icon = ?, position = ? WHERE id = ?'),
    details: db.prepare("SELECT value FROM settings WHERE key = 'details'"),
    setDetails: db.prepare("INSERT INTO settings (key, value) VALUES ('details', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value"),
    delCat: db.prepare('DELETE FROM categories WHERE id = ?'),
    links: db.prepare('SELECT product_id AS p, category_id AS c FROM product_categories'),
    linksOf: db.prepare('SELECT category_id AS c FROM product_categories WHERE product_id = ?'),
    link: db.prepare('INSERT OR IGNORE INTO product_categories (product_id, category_id) VALUES (?, ?)'),
    unlink: db.prepare('DELETE FROM product_categories WHERE product_id = ?'),
  };
  const together = work => { // all of it is saved, or none of it
    db.exec('BEGIN');
    try { const out = work(); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  if (fresh) together(() => STARTERS.forEach(([name, icon], i) => sql.addCat.run(name, icon, i)));
  const setLinks = (id, cats) => { sql.unlink.run(id); for (const c of cats) sql.link.run(id, c); };
  const removeImage = name => { if (IMAGE_NAME.test(name)) rmSync(join(imageDir, name), { force: true }); };

  // Uploads that never became part of a product are dropped after a day.
  const used = new Set(sql.all.all().map(p => p.image));
  for (const name of readdirSync(imageDir)) {
    if (!used.has(name) && Date.now() - statSync(join(imageDir, name)).mtimeMs > 864e5) removeImage(name);
  }

  function check(input, id) {
    const code = String(input?.code ?? '').trim().replace(/\s+/g, ' ');
    const desc = String(input?.desc ?? '').replace(/\r\n?/g, '\n').trim();
    const image = String(input?.image ?? '');
    if (!code) throw new Invalid('code', 'Enter a product code.');
    if (code.length > 60) throw new Invalid('code', 'Use 60 characters or fewer for the code.');
    if (!desc) throw new Invalid('desc', 'Enter a description.');
    if (desc.length > 4000) throw new Invalid('desc', 'Use 4,000 characters or fewer for the description.');
    if (!IMAGE_NAME.test(image) || !existsSync(join(imageDir, image))) throw new Invalid('image', 'Choose an image for this product.');
    const twin = sql.byKey.get(norm(code));
    if (twin && twin.id !== id) throw new Invalid('code', `${twin.code} is already in the catalog.`, { existing: twin.id });
    const known = new Set(sql.cats.all().map(c => c.id));
    const cats = (Array.isArray(input?.cats) ? input.cats : []).filter(c => known.has(c));
    return { code, desc, image, cats };
  }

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
        const id = Number(sql.add.run(p.code, norm(p.code), p.desc, p.image, now, now).lastInsertRowid);
        setLinks(id, p.cats);
        return id;
      }));
    },
    update(id, input) {
      const old = this.get(id);
      if (!old) return null;
      const p = check({ ...input, image: input?.image || old.image }, id);
      together(() => { sql.edit.run(p.code, norm(p.code), p.desc, p.image, Date.now(), id); setLinks(id, p.cats); });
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
    details: () => ({ name: '', address: '', phone: '', email: '', ...JSON.parse(sql.details.get()?.value || '{}') }),
    saveDetails(input) {
      const text = (key, max) => String(input?.[key] ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
      const details = { name: text('name', 60), address: text('address', 300), phone: text('phone', 60), email: text('email', 120) };
      if (!details.name) throw new Invalid('name', 'Enter your store’s name.');
      sql.setDetails.run(JSON.stringify(details));
      return details;
    },
    categories: () => sql.cats.all().map(c => ({ ...c })),
    // Takes the edited list in its new order, plus the ids to delete. Products in a deleted category stay.
    saveCategories(input) {
      const ids = new Set(sql.cats.all().map(c => c.id)), seen = new Set();
      const gone = new Set((Array.isArray(input?.remove) ? input.remove : []).filter(id => ids.has(id)));
      const list = (Array.isArray(input?.list) ? input.list : []).slice(0, 200).map((c, index) => {
        const name = String(c?.name ?? '').trim().replace(/\s+/g, ' ');
        if (!name) throw new Invalid('category', 'Give this category a name.', { index });
        if (name.length > 40) throw new Invalid('category', 'Use 40 characters or fewer for the name.', { index });
        if (seen.has(norm(name))) throw new Invalid('category', `You already have a category called ${name}.`, { index });
        seen.add(norm(name));
        return { id: ids.has(c.id) && !gone.has(c.id) ? c.id : 0, name, icon: Object.hasOwn(ICONS, c.icon) ? c.icon : 'tag' };
      });
      together(() => {
        for (const id of gone) sql.delCat.run(id);
        list.forEach((c, i) => c.id ? sql.editCat.run(c.name, c.icon, i, c.id) : sql.addCat.run(c.name, c.icon, i));
      });
      return this.categories();
    },
    saveImage(bytes) {
      const type = imageType(bytes);
      if (!type) throw new Invalid('image', 'That file isn’t an image. Choose a JPG, PNG, WebP or GIF.');
      const name = randomBytes(12).toString('hex') + '.' + type;
      writeFileSync(join(imageDir, name), bytes);
      return name;
    },
    close: () => db.close(),
  };
}
