import { categoryPath, find, norm, productPath, words } from './search.js';
import { ICONS, icon } from './icons.js';

const $ = id => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
const PAGE = 60;
let { admin, store, categories, products } = JSON.parse($('data').textContent);
let shown = PAGE, route = readRoute();

// ---------- pages: "/", "/?q=words", "/category/3/boba", "/product/12/c-kc16"
function readRoute() {
  const m = /^\/(product|category)\/(\d+)/.exec(location.pathname);
  return { order: location.pathname === '/list', item: m?.[1] === 'product' ? +m[2] : 0, cat: m?.[1] === 'category' ? +m[2] : 0, q: m ? '' : (new URLSearchParams(location.search).get('q') || '').trim() };
}
function visit(url, focus) {
  history.replaceState({ y: scrollY }, '');
  history.pushState({ y: 0 }, '', url);
  shown = PAGE; $('q').value = readRoute().q; draw(); scrollTo(0, 0);
  if (focus) $(route.order ? 'otitle' : route.item ? 'vcode' : 'heading').focus({ preventScroll: true });
}
history.scrollRestoration = 'manual';
addEventListener('popstate', e => { $('q').value = readRoute().q; draw(); scrollTo(0, e.state?.y || 0); });
addEventListener('pagehide', () => history.replaceState({ y: scrollY }, ''));
document.addEventListener('click', e => {
  const a = e.target.closest('a');
  if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !a.matches('.card, [data-nav], #catlist a, .tags a')) return;
  e.preventDefault(); visit(a.href, true);
});

// ---------- drawing. Text from the catalog is always set as text, never as HTML.
function paint(el, text, ws) {
  const low = text.toLowerCase(), hits = [];
  if (low.length === text.length) for (const w of ws) for (let i = -1; (i = low.indexOf(w, i + 1)) >= 0;) hits.push([i, i + w.length]);
  hits.sort((a, b) => a[0] - b[0]);
  el.textContent = ''; let at = 0;
  for (const [s, e] of hits) {
    if (e <= at) continue;
    const from = Math.max(s, at);
    el.append(text.slice(at, from), make('mark', { textContent: text.slice(from, e) })); at = e;
  }
  el.append(text.slice(at));
}
function photo(p, lazy) {
  const im = make('img', { alt: p.code });
  if (lazy) im.loading = 'lazy';
  im.onerror = () => im.replaceWith('Image unavailable');
  im.src = '/images/' + p.image;
  return im;
}
const cards = new Map(); // keep the cards the server already drew
for (const li of $('grid').children) cards.set(+li.dataset.id, { li, image: products.find(p => p.id === +li.dataset.id)?.image });
function card(p, ws) {
  let c = cards.get(p.id);
  if (!c) {
    const a = make('a', { className: 'card' }, make('span', { className: 'pic' }), make('span', { className: 'code' }), make('span', { className: 'desc' }));
    cards.set(p.id, c = { li: make('li', {}, a, make('div', { className: 'qty' })) });
  }
  const [pic, code, desc] = c.li.firstChild.children;
  c.li.firstChild.href = productPath(p);
  if (c.image !== p.image) { c.image = p.image; pic.replaceChildren(photo(p, true)); }
  paint(code, p.code, ws); paint(desc, p.desc, ws);
  drawQty(c.li.lastChild, p);
  return c.li;
}
function note(head, text, button) {
  $('note').hidden = !head;
  $('nh').textContent = head || ''; $('np').textContent = text || '';
  $('nb').hidden = !button; $('nb').textContent = button || '';
}
const plural = n => `${n} product${n === 1 ? '' : 's'}`;
let current = null; // the product or category on screen
function draw() {
  route = readRoute();
  const { q } = route;
  const item = route.item ? products.find(p => p.id === route.item) : null;
  const cat = route.cat ? categories.find(c => c.id === route.cat) : null;
  const home = !route.item && !route.cat && !route.order && !q;
  current = item || cat;
  $('add').hidden = $('logout').hidden = $('editcats').hidden = $('chg').hidden = $('del').hidden = !admin;
  document.querySelectorAll('[data-details]').forEach(b => { b.hidden = !admin; });
  $('login').hidden = admin; $('clear').hidden = !$('q').value;
  $('hero').hidden = !home; $('cats').hidden = !home || !(categories.length || admin);
  $('item').hidden = !item; $('list').hidden = !!item || route.order; $('order').hidden = !route.order; $('catback').hidden = !cat;
  drawCount();
  document.title = (route.order ? 'My list | ' : item ? item.code + ' | ' : cat ? cat.name + ' | ' : q ? `“${q}” | ` : '') + store.name;
  $('catlist').replaceChildren(...categories.map(c => { const a = make('a', { href: categoryPath(c), innerHTML: icon(c.icon) }); a.append(make('span', { textContent: c.name })); return make('li', {}, a); }));

  if (route.order) return drawOrder();
  if (item) {
    drawQty($('vqty'), item);
    if ($('vpic').querySelector('img')?.getAttribute('src') !== '/images/' + item.image) $('vpic').replaceChildren(photo(item));
    $('vcode').textContent = item.code; $('vdesc').textContent = item.desc; disarm();
    $('vcats').replaceChildren(...categories.filter(c => item.cats.includes(c.id)).map(c => make('a', { href: categoryPath(c), textContent: c.name })));
    return;
  }
  const hits = route.item ? [] : cat ? products.filter(p => p.cats.includes(cat.id)) : find(products, q), ws = words(q);
  const total = products.length;
  $('heading').textContent = cat ? cat.name : q ? `Results for “${q}”` : 'All products';
  $('count').textContent = !total || route.item ? '' : cat ? plural(hits.length) : q ? `${hits.length} of ${plural(total)}` : plural(total);
  $('grid').replaceChildren(...hits.slice(0, shown).map(p => card(p, ws)));
  $('more').hidden = hits.length <= shown;
  if (hits.length) note();
  else if (route.item) note('That product isn’t here', 'It may have been removed. Try searching for it.', 'See all products');
  else if (q && total) note(`No match for “${q}”`, 'Check the spelling, or try fewer words. Search looks at product codes and descriptions.', 'Clear search');
  else if (admin) note(total ? 'Nothing in this category yet' : 'Your catalog is empty', 'Add a photo, a product code and a description. It shows up on the site right away.', 'Add a product');
  else if (total) note('Nothing in this category yet', 'Check back soon, or look through everything we carry.', 'See all products');
  else note('No products yet', 'Check back soon.');
}
let toastTimer;
function toast(text) {
  $('toast').textContent = text; $('toast').hidden = false;
  (document.querySelector('dialog[open]') || document.body).append($('toast'));
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3200);
}

// ---------- the customer's list, kept in their own browser
const LIST = 'store-list';
const FIELDS = ['name', 'phone', 'email', 'po', 'address', 'notes'];
const MAX = 99999;
function readOrder() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(LIST)); } catch { /* private mode or damaged: start fresh */ }
  const items = (Array.isArray(o?.items) ? o.items : []).filter(i => Number.isInteger(i?.id) && i.qty >= 1).map(i => ({ id: i.id, qty: Math.min(MAX, Math.floor(i.qty)) }));
  return { no: typeof o?.no === 'string' ? o.no : '', items, info: Object.fromEntries(FIELDS.map(f => [f, String(o?.info?.[f] ?? '')])) };
}
let order = readOrder();
function keepOrder() { try { localStorage.setItem(LIST, JSON.stringify(order)); } catch { /* still works until the page closes */ } }
const qtyOf = id => order.items.find(i => i.id === id)?.qty || 0;
function setQty(id, value) {
  const qty = Math.max(0, Math.min(MAX, Math.floor(Number(value)) || 0)), item = order.items.find(i => i.id === id);
  if (!qty) order.items = order.items.filter(i => i.id !== id);
  else if (item) item.qty = qty;
  else order.items.push({ id, qty });
  if (order.items.length && !order.no) { // a reference the customer can read out over the phone
    const d = new Date(), two = n => String(n).padStart(2, '0');
    order.no = `${two(d.getFullYear() % 100)}${two(d.getMonth() + 1)}${two(d.getDate())}-${Math.floor(1000 + Math.random() * 9000)}`;
  }
  keepOrder(); drawCount();
}
function drawCount() {
  const n = order.items.filter(i => products.some(p => p.id === i.id)).length;
  $('listcount').textContent = n; $('listcount').hidden = !n;
  $('mylist').setAttribute('aria-label', n ? `My list, ${plural(n)}` : 'My list, empty');
}
// "Add to list" until the product is on the list, then − 3 +
function drawQty(box, p, removed) {
  const qty = qtyOf(p.id);
  if (!qty) {
    const add = make('button', { type: 'button', className: 'btn line', textContent: 'Add to list', onclick: () => { setQty(p.id, 1); drawQty(box, p); box.querySelector('input').select(); } });
    add.setAttribute('aria-label', `Add ${p.code} to list`);
    return box.replaceChildren(add);
  }
  const input = make('input', { type: 'number', min: 1, max: MAX, step: 1, inputMode: 'numeric', value: qty });
  input.setAttribute('aria-label', `Quantity of ${p.code}`);
  const change = value => {
    setQty(p.id, value);
    if (qtyOf(p.id)) { input.value = qtyOf(p.id); if (removed) drawTotals(); } else if (removed) removed(); else { drawQty(box, p); box.firstChild.focus(); }
  };
  input.onchange = () => change(input.value);
  input.onfocus = () => input.select();
  input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } };
  const step = (text, label, by) => { const b = make('button', { type: 'button', textContent: text, onclick: () => change(qtyOf(p.id) + by) }); b.setAttribute('aria-label', `${label}: ${p.code}`); return b; };
  box.replaceChildren(make('div', { className: 'step' }, step('−', 'One less', -1), input, step('+', 'One more', 1)));
}
function drawTotals() {
  const total = order.items.reduce((sum, i) => sum + i.qty, 0);
  $('ototal').textContent = total.toLocaleString();
  $('otext').textContent = `Total quantity, ${plural(order.items.length)}`;
  for (const i of order.items) { const cell = $('lines').querySelector(`[data-id="${i.id}"] .pq`); if (cell) cell.textContent = i.qty.toLocaleString(); }
}
function drawInfo() { // the plain text that goes on paper
  const { name, phone, email, po, address, notes } = order.info;
  $('billto').textContent = [name, address, phone, email].map(s => s.trim()).filter(Boolean).join('\n');
  $('oposhow').textContent = po; $('porow').hidden = !po.trim();
  $('notesshow').textContent = notes; $('notesbox').hidden = !notes.trim();
  $('odate').textContent = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}
function drawOrder() {
  const gone = order.items.filter(i => !products.some(p => p.id === i.id));
  if (gone.length) {
    order.items = order.items.filter(i => !gone.includes(i)); keepOrder(); drawCount();
    toast(`${plural(gone.length)} no longer sold ${gone.length === 1 ? 'was' : 'were'} taken off your list`);
  }
  const any = order.items.length > 0;
  $('onote').hidden = any; $('sheet').hidden = $('oacts').hidden = !any;
  $('shopinfo').textContent = [store.address, store.phone, store.email].filter(Boolean).join('\n');
  $('ono').textContent = order.no;
  for (const f of FIELDS) if ($('o' + f) !== document.activeElement) $('o' + f).value = order.info[f];
  $('lines').replaceChildren(...order.items.map(i => {
    const p = products.find(x => x.id === i.id), box = make('div', { className: 'noprint' });
    const drop = () => { setQty(p.id, 0); drawOrder(); toast(`Removed ${p.code}`); };
    const x = make('button', { type: 'button', className: 'x', textContent: '×', onclick: drop });
    x.setAttribute('aria-label', `Remove ${p.code}`);
    const pic = make('img', { src: '/images/' + p.image, alt: '', className: 'noprint' });
    const row = make('tr', {}, make('td', { className: 'n' }, box, make('span', { className: 'pq' })), make('td', { className: 'c' }, pic, make('a', { href: productPath(p), textContent: p.code })), make('td', { className: 'd', textContent: p.desc }), make('td', { className: 'noprint r' }, x));
    row.dataset.id = p.id; drawQty(box, p, drop);
    return row;
  }));
  drawTotals(); drawInfo();
}
for (const f of FIELDS) $('o' + f).oninput = () => { order.info[f] = $('o' + f).value; keepOrder(); drawInfo(); };
$('who').onsubmit = e => e.preventDefault();
let titleWas = '';
addEventListener('beforeprint', () => { if (!route.order) return; drawInfo(); titleWas = document.title; document.title = `Order list ${order.no}`; });
addEventListener('afterprint', () => { if (titleWas) document.title = titleWas; titleWas = ''; });
$('print').onclick = () => print();
let clearing = 0;
const keepList = () => { clearTimeout(clearing); clearing = 0; $('clearlist').textContent = 'Clear list'; };
$('clearlist').onclick = () => { // contact details stay for next time
  if (!clearing) { $('clearlist').textContent = 'Clear everything?'; clearing = setTimeout(keepList, 5000); return; }
  keepList(); order.items = []; order.no = ''; order.info.po = order.info.notes = ''; keepOrder(); draw();
};
addEventListener('storage', e => { if (e.key === LIST) { order = readOrder(); draw(); } }); // the list changed in another tab

// ---------- search box
let typing;
$('q').oninput = () => {
  $('clear').hidden = !$('q').value; clearTimeout(typing);
  typing = setTimeout(() => {
    const q = $('q').value.trim(), url = q ? '/?q=' + encodeURIComponent(q) : '/';
    if (route.q) { history.replaceState({ y: 0 }, '', url); shown = PAGE; draw(); scrollTo(0, 0); } else if (q) visit(url);
  }, 90);
};
$('searchform').onsubmit = e => { e.preventDefault(); $('q').blur(); };
$('clear').onclick = () => { $('q').value = ''; $('q').oninput(); $('q').focus(); };
$('more').onclick = () => { shown += PAGE; draw(); };
$('nb').onclick = () => $('nb').textContent === 'Add a product' ? openEdit() : visit('/');
addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); $('q').focus(); } });
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(current.code); toast('Copied ' + current.code); } catch { toast('Copying is blocked by this browser'); } };

// ---------- admin: talking to the server
async function api(method, path, body) {
  const raw = body instanceof Blob;
  let r;
  try { r = await fetch(path, { method, headers: { 'x-store': '1', ...(!raw && { 'content-type': 'application/json' }) }, body: raw ? body : JSON.stringify(body ?? {}) }); }
  catch { throw { message: 'That didn’t save. Check your connection and try again.' }; }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw { ...d, status: r.status, message: d.error || 'That didn’t save. Try again.' };
  return d;
}
const fail = (id, text) => { $(id).textContent = text || ''; $(id).hidden = !text; };
function failSave(id, e) {
  fail(id, e.message);
  if (e.status === 401) $(id).append(' ', make('a', { href: '/admin', target: '_blank', textContent: 'Log in again' }), ', then come back and save.');
}
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });

// ---------- admin: add, edit and delete products
let editing = null, picked = null, uploaded = '', preview = '', busy = false, turn = 0, armed = 0;
function showImage(src) { $('prev').hidden = !src; $('hint').hidden = !!src; src ? $('prev').src = src : $('prev').removeAttribute('src'); }
function dropImage() { turn++; picked = null; uploaded = ''; if (preview) URL.revokeObjectURL(preview); preview = ''; $('file').value = ''; }
function openEdit(p = null, cats = p ? p.cats : route.cat ? [route.cat] : []) {
  editing = p; dropImage(); ['eimage', 'ecode', 'edesc', 'esave'].forEach(id => fail(id));
  $('etitle').textContent = p ? 'Edit ' + p.code : 'Add product';
  $('save').textContent = p ? 'Save changes' : 'Save product'; $('again').hidden = !!p;
  $('code').value = p?.code || ''; $('desc').value = p?.desc || ''; showImage(p && '/images/' + p.image);
  $('pickcats').hidden = !categories.length;
  $('pills').replaceChildren(...categories.map(c => make('label', {}, make('input', { type: 'checkbox', value: c.id, checked: cats.includes(c.id) }), c.name)));
  if (!$('edit').open) $('edit').showModal();
  $('edit').scrollTop = 0;
}
async function shrink(file) { // white background, longest side 1400 px, JPEG
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const w = im.naturalWidth || 1000, h = im.naturalHeight || 1000, k = Math.min(1, 1400 / Math.max(w, h));
    const c = make('canvas', { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('encode')), 'image/jpeg', .88));
  } finally { URL.revokeObjectURL(url); }
}
async function take(file) {
  if (!file) return;
  fail('eimage');
  if (file.type && !file.type.startsWith('image/')) return fail('eimage', 'That file isn’t an image. Choose a JPG, PNG, WebP or GIF.');
  const mine = ++turn;
  try { const b = await shrink(file); if (mine !== turn) return; dropImage(); picked = b; preview = URL.createObjectURL(b); showImage(preview); }
  catch { if (mine === turn) fail('eimage', 'This browser can’t read that image. Save it as a JPG or PNG and try again.'); }
}
$('file').onchange = e => take(e.target.files[0]);
for (const n of ['dragenter', 'dragover', 'dragleave', 'drop']) $('edit').addEventListener(n, e => { e.preventDefault(); $('drop').classList.toggle('over', n.length > 8 || n === 'dragover'); });
$('edit').addEventListener('drop', e => take(e.dataTransfer.files[0]));
$('edit').addEventListener('paste', e => { const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); take(f); } });
$('code').oninput = () => fail('ecode'); $('desc').oninput = () => fail('edesc');

function taken(p) {
  fail('ecode', p.code + ' is already in the catalog. ');
  $('ecode').append(make('button', { type: 'button', textContent: 'Edit that product', onclick: () => openEdit(p) }));
}
async function save(another) {
  if (busy) return;
  ['eimage', 'ecode', 'edesc', 'esave'].forEach(id => fail(id));
  const code = $('code').value.trim(), desc = $('desc').value.trim(), was = editing;
  const cats = [...$('pills').querySelectorAll(':checked')].map(i => +i.value);
  const twin = code && products.find(p => norm(p.code) === norm(code) && p.id !== was?.id);
  if (!picked && !was) fail('eimage', 'Choose an image for this product.');
  if (!code) fail('ecode', 'Enter a product code.'); else if (twin) taken(twin);
  if (!desc) fail('edesc', 'Enter a description.');
  const first = [['eimage', 'file'], ['ecode', 'code'], ['edesc', 'desc']].find(([id]) => !$(id).hidden);
  if (first) return $(first[1]).focus();
  busy = true; $('save').disabled = $('again').disabled = true; $('save').textContent = 'Saving…';
  try {
    if (picked && !uploaded) uploaded = (await api('POST', '/api/images', picked)).image;
    const { product } = await api(was ? 'PUT' : 'POST', '/api/products' + (was ? '/' + was.id : ''), { code, desc, cats, image: uploaded });
    products = was ? products.map(p => p.id === product.id ? product : p) : [product, ...products];
    if (route.item === product.id) history.replaceState(history.state, '', productPath(product));
    if (another) { openEdit(null, cats); $('code').focus(); } else $('edit').close();
    draw(); toast((was ? 'Saved ' : 'Added ') + product.code);
  } catch (e) {
    if (e.field && $('e' + e.field)) fail('e' + e.field, e.message); else failSave('esave', e);
  } finally { busy = false; $('save').disabled = $('again').disabled = false; $('save').textContent = editing ? 'Save changes' : 'Save product'; }
}
$('form').onsubmit = e => { e.preventDefault(); save(false); };
$('again').onclick = () => save(true);
$('add').onclick = () => openEdit();
$('chg').onclick = () => openEdit(current);
$('edit').addEventListener('close', dropImage);
function disarm() { clearTimeout(armed); armed = 0; $('del').textContent = 'Delete'; $('del').className = 'btn line'; }
$('del').onclick = async () => {
  if (!armed) { $('del').textContent = 'Delete for good?'; $('del').className = 'btn bad'; armed = setTimeout(disarm, 5000); return; }
  const p = current; disarm(); $('del').disabled = true;
  try { await api('DELETE', '/api/products/' + p.id); products = products.filter(x => x.id !== p.id); cards.delete(p.id); visit('/'); toast('Deleted ' + p.code); }
  catch (e) { toast(e.message); } finally { $('del').disabled = false; }
};

// ---------- admin: store name and contact details
document.querySelectorAll('[data-details]').forEach(b => { b.onclick = () => {
  for (const f of ['name', 'address', 'phone', 'email']) $('d' + f).value = store[f];
  fail('ename'); fail('edetails'); $('details').showModal();
}; });
$('detailsform').onsubmit = async e => {
  e.preventDefault(); if ($('savedetails').disabled) return;
  fail('ename'); fail('edetails'); $('savedetails').disabled = true;
  try {
    store = (await api('PUT', '/api/details', Object.fromEntries(['name', 'address', 'phone', 'email'].map(f => [f, $('d' + f).value])))).details;
    document.querySelectorAll('[data-store]').forEach(el => { el.textContent = store.name; });
    $('details').close(); draw(); toast('Store details saved');
  } catch (err) { if (err.field === 'name') { fail('ename', err.message); $('dname').focus(); } else failSave('edetails', err); } finally { $('savedetails').disabled = false; }
};

// ---------- admin: name, reorder, add and delete categories
let list = [], removed = [], openPicker = null;
const ARROW = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
function drawRows(focus) {
  $('rows').replaceChildren(...list.map((c, i) => {
    const say = c.name || 'new category';
    const button = (label, path, off, run) => { const b = make('button', { type: 'button', innerHTML: ARROW(path), disabled: off, title: label, onclick: run }); b.setAttribute('aria-label', `${label}: ${say}`); return b; };
    const move = by => () => { list.splice(i + by, 0, list.splice(i, 1)[0]); drawRows([c, by < 0 ? 0 : 1]); };
    const pick = make('button', { type: 'button', className: 'ic', innerHTML: icon(c.icon), title: 'Change icon', onclick: () => { openPicker = openPicker === c ? null : c; drawRows([c, 'ic']); } });
    pick.setAttribute('aria-label', 'Change icon: ' + say); pick.setAttribute('aria-expanded', openPicker === c);
    const name = make('input', { className: 'field', value: c.name, maxLength: 40, placeholder: 'Category name', oninput: () => { c.name = name.value; fail('ecats'); li.querySelector('.err')?.remove(); } });
    name.setAttribute('aria-label', 'Category name');
    const ord = make('div', { className: 'ord' },
      button('Move up', 'M6 14l6-6 6 6', i === 0, move(-1)), button('Move down', 'M6 10l6 6 6-6', i === list.length - 1, move(1)),
      button('Delete', 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5', false, () => { list.splice(i, 1); if (c.id) removed.push(c.id); drawRows(); }));
    const li = make('li', {}, pick, name, ord);
    if (c.error) li.append(make('p', { className: 'err', textContent: c.error }));
    if (openPicker === c) li.append(make('div', { className: 'picker' }, ...Object.entries(ICONS).map(([key, [label]]) => {
      const b = make('button', { type: 'button', className: 'ic', innerHTML: icon(key), title: label, onclick: () => { c.icon = key; openPicker = null; drawRows([c, 'ic']); } });
      b.setAttribute('aria-label', label); b.setAttribute('aria-pressed', c.icon === key); return b;
    })));
    c.li = li; return li;
  }));
  if (!focus) return;
  const [c, what] = focus, target = what === 'name' ? c.li.querySelector('input') : what === 'ic' ? c.li.querySelector('.ic') : c.li.querySelectorAll('.ord button')[what];
  (target.disabled ? c.li.querySelector('input') : target).focus();
}
$('editcats').onclick = () => { list = categories.map(c => ({ ...c })); removed = []; openPicker = null; fail('ecats'); drawRows(); $('catsedit').showModal(); $('catsedit').scrollTop = 0; };
$('addcat').onclick = () => { const c = { name: '', icon: 'tag' }; list.push(c); drawRows([c, 'name']); c.li.scrollIntoView({ block: 'center' }); };
$('catsform').onsubmit = async e => {
  e.preventDefault(); if ($('savecats').disabled) return;
  fail('ecats'); list.forEach(c => { delete c.error; }); $('savecats').disabled = true;
  try {
    ({ categories, products } = await api('PUT', '/api/categories', { list: list.map(({ id, name, icon }) => ({ id, name, icon })), remove: removed }));
    $('catsedit').close(); draw(); toast('Categories saved');
  } catch (err) {
    if (list[err.index]) { list[err.index].error = err.message; drawRows([list[err.index], 'name']); } else failSave('ecats', err);
  } finally { $('savecats').disabled = false; }
};

draw();
