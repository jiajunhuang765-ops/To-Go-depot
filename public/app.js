import { categoryPath, find, norm, productPath, words } from './search.js';
import { cupOf } from './cup.js';
import { ICONS, icon } from './icons.js';
import { base64, shrink } from './photo.js';
import { LANGS, TEXT, UNITS, at, codeOf, descOf, nameOf, say, splitLang } from './text.js';

const $ = id => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
const PAGE = 60;
let { lang, admin, customer, store, categories, products, requests, registered, designed } = JSON.parse($('data').textContent);
const t = (key, ...args) => say(lang, key, ...args); // a sentence in the language of this page
const go = path => at(lang, path);
let shown = PAGE, route = readRoute();

// ---------- pages: "/", "/?q=words", "/category/3/boba", "/product/12/c-kc16", and the same under /zh
function readRoute() {
  const [, path] = splitLang(location.pathname), m = /^\/(product|category)\/(\d+)/.exec(path);
  return { order: path === '/list', favorites: path === '/favorites', item: m?.[1] === 'product' ? +m[2] : 0, cat: m?.[1] === 'category' ? +m[2] : 0, q: m ? '' : (new URLSearchParams(location.search).get('q') || '').trim() };
}
function visit(url, focus) {
  history.replaceState({ ...history.state, y: scrollY }, '');
  history.pushState({ y: 0, from: location.pathname + location.search }, '', url);
  shown = PAGE; $('q').value = readRoute().q; draw(); scrollTo(0, 0);
  if (focus) $(route.order ? 'otitle' : route.item ? 'vcode' : 'heading').focus({ preventScroll: true });
}
history.scrollRestoration = 'manual';
addEventListener('popstate', e => { $('q').value = readRoute().q; draw(); scrollTo(0, e.state?.y || 0); });
addEventListener('pagehide', () => history.replaceState({ ...history.state, y: scrollY }, ''));
document.addEventListener('click', e => {
  const a = e.target.closest('a');
  if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !a.matches('.card, [data-nav], #catlist a, .tags a')) return;
  e.preventDefault();
  // Back to the page they just came from: the browser's own step back also returns to the same place on it.
  if (a.matches('.back') && history.state?.from === a.pathname) history.back(); else visit(a.href, true);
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
const iconOf = p => categories.find(c => p.cats.includes(c.id))?.icon || 'box'; // stands in for a missing photo
const drawing = name => { const box = make('i', { innerHTML: icon(name) }); return box.firstChild; };
function photo(p, lazy) {
  if (!p.image) return drawing(iconOf(p));
  const im = make('img', { alt: codeOf(p, lang) });
  if (lazy) im.loading = 'lazy';
  im.onerror = () => im.replaceWith(t('imageUnavailable'));
  im.src = '/images/' + p.image;
  return im;
}
function setPic(box, p, lazy) { // only when it changed, so pictures the server already drew stay put
  const key = p.image || iconOf(p);
  if (box.dataset.pic !== key) { box.dataset.pic = key; box.replaceChildren(photo(p, lazy)); }
}
const cards = new Map(); // keep the cards the server already drew
for (const li of $('grid').children) cards.set(+li.dataset.id, li);
function card(p, ws) {
  let li = cards.get(p.id);
  if (!li) {
    const a = make('a', { className: 'card' }, make('span', { className: 'pic' }), make('span', { className: 'code' }), make('span', { className: 'desc' }));
    cards.set(p.id, li = make('li', {}, a, make('div', { className: 'qty' })));
  }
  let heart = li.querySelector('.heart');
  if (!heart) li.firstChild.after(heart = make('button', { type: 'button', className: 'heart' }));
  drawHeart(heart, p);
  const [pic, code, desc] = li.firstChild.children;
  li.firstChild.href = go(productPath(p));
  setPic(pic, p, true); paint(code, codeOf(p, lang), ws); paint(desc, descOf(p, lang), ws);
  li.classList.toggle('gone', p.stock === 'out'); drawQty(li.lastChild, p);
  return li;
}
// ---------- favorites, kept with the customer's profile
const HEART = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.500C5.500 15.800 2.500 12.400 2.500 8.600 2.500 5.700 4.700 3.500 7.400 3.500c1.900 0 3.600 1 4.600 2.700 1-1.700 2.700-2.700 4.600-2.700 2.700 0 4.900 2.200 4.900 5.100 0 3.800-3 7.200-9.500 11.900z"/></svg>';
const liked = id => !!customer?.favorites.includes(id);
function drawHeart(b, p, words) {
  b.hidden = admin && !customer; b.innerHTML = HEART; b.classList.toggle('on', liked(p.id));
  if (words) b.append(make('span', { textContent: t(liked(p.id) ? 'favIn' : 'favAdd') }));
  else b.setAttribute('aria-label', t('favOf', codeOf(p, lang)));
  b.setAttribute('aria-pressed', liked(p.id));
  b.onclick = async () => {
    const signIn = () => location.assign(go('/profile?save=' + p.id));
    if (!customer) return signIn();
    if (b.disabled) return; b.disabled = true;
    try { customer.favorites = (await api('POST', '/api/favorites', { id: p.id, on: !liked(p.id) })).favorites; drawHeart(b, p, words); toast(t(liked(p.id) ? 'favSaved' : 'favGone')); }
    catch (e) { if (e.status === 401) return signIn(); toast(e.message); } finally { b.disabled = false; b.focus({ preventScroll: true }); }
  };
}
function note(head, text, button) {
  $('note').hidden = !head;
  $('nh').textContent = head || ''; $('np').textContent = text || '';
  $('nb').hidden = !button; $('nb').textContent = button || '';
}
let current = null; // the product or category on screen
function draw() {
  route = readRoute();
  const { q } = route;
  const item = route.item ? products.find(p => p.id === route.item) : null;
  const cat = route.cat ? categories.find(c => c.id === route.cat) : null;
  const home = !route.item && !route.cat && !route.order && !route.favorites && !q;
  current = item || cat;
  $('add').hidden = $('logout').hidden = $('editcats').hidden = $('chg').hidden = $('del').hidden = !admin;
  document.querySelectorAll('[data-details]').forEach(b => { b.hidden = !admin; });
  document.querySelectorAll('[data-requests]').forEach(b => { b.hidden = !admin; });
  $('reqbar').hidden = !admin || !requests.length || route.order; $('reqtext').textContent = t('requestsWaiting', requests.length);
  document.querySelectorAll('[data-registrations]').forEach(b => { b.hidden = !admin; });
  $('regbar').hidden = !admin || !registered || route.order; $('regtext').textContent = t('newRegistrations', registered);
  document.querySelectorAll('[data-designs]').forEach(b => { b.hidden = !admin; });
  $('designbar').hidden = !admin || !designed || route.order; $('designtext').textContent = t('newDesigns', designed);
  $('ask').hidden = $('biglogo').hidden = route.order;
  $('login').hidden = admin; $('clear').hidden = !$('q').value;
  $('hero').hidden = !home; $('cats').hidden = !home || !(categories.length || admin);
  $('item').hidden = !item; $('list').hidden = !!item || route.order; $('order').hidden = !route.order; $('catback').hidden = !cat && !route.favorites;
  drawCount();
  document.title = [route.order ? t('myList') : route.favorites ? t('favorites') : item ? codeOf(item, lang) : cat ? nameOf(cat, lang) : q ? t('quoted', q) : '', store.name].filter(Boolean).join(' | ');
  $('lang').href = at(lang === 'zh' ? 'en' : 'zh', splitLang(location.pathname)[1] + location.search);
  $('catlist').replaceChildren(...categories.map(c => { const a = make('a', { href: go(categoryPath(c)), innerHTML: icon(c.icon) }); a.append(make('span', { textContent: nameOf(c, lang) })); return make('li', {}, a); }));

  if (route.order) return drawOrder();
  if (item) { // back to the category they were looking at, or else the product's first one
    const own = categories.filter(c => item.cats.includes(c.id)), up = own.find(c => go(categoryPath(c)) === history.state?.from) || own[0];
    $('itemback').href = go(up ? categoryPath(up) : '/'); $('itemback').textContent = up ? nameOf(up, lang) : t('allProducts');
    if (history.state?.from === go('/favorites')) { $('itemback').href = go('/favorites'); $('itemback').textContent = t('favorites'); }
    drawQty($('vqty'), item); drawHeart($('fav'), item, true);
    $('design').hidden = !cupOf(item); $('designlink').href = go('/design?cup=' + item.id);
    setPic($('vpic'), item); $('vpic').dataset.note = item.image ? '' : t('noPhoto');
    $('vcode').textContent = codeOf(item, lang); $('vdesc').textContent = descOf(item, lang); $('vunit').textContent = t('soldBy', item.unit); disarm();
    $('vcats').replaceChildren(...categories.filter(c => item.cats.includes(c.id)).map(c => make('a', { href: go(categoryPath(c)), textContent: nameOf(c, lang) })));
    return;
  }
  const hits = route.item ? [] : route.favorites ? (customer?.favorites || []).map(id => products.find(p => p.id === id)).filter(Boolean) : cat ? products.filter(p => p.cats.includes(cat.id)) : find(products, q), ws = words(q);
  const total = products.length;
  $('heading').textContent = route.favorites ? t('favorites') : cat ? nameOf(cat, lang) : q ? t('results', q) : t('allProducts');
  $('count').textContent = !total || route.item ? '' : q ? t('countOf', hits.length, total) : t('count', hits.length);
  $('grid').replaceChildren(...hits.slice(0, shown).map(p => card(p, ws)));
  $('grid').className = hits.slice(0, shown).some(p => p.image) ? '' : 'plain';
  $('more').hidden = hits.length <= shown;
  if (hits.length) note();
  else if (route.item) note(t('goneHead'), t('goneText'), t('seeAll'));
  else if (route.favorites) note(t('favEmpty'), t('favEmptyText'), t('seeAll'));
  else if (q && total) note(t('noMatch', q), t('noMatchText'), t('clearSearch'));
  else if (admin) note(t(total ? 'emptyCategory' : 'catalogEmpty'), t('addFirst'), t('addAProduct'));
  else if (total) note(t('emptyCategory'), t('emptyCategoryText'), t('seeAll'));
  else note(t('noProducts'), t('checkBack'));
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
if (customer && !['name', 'phone', 'email', 'address'].some(f => order.info[f])) Object.assign(order.info, customer); // someone signed in need not type this again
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
  $('mylist').setAttribute('aria-label', n ? t('myListWith', n) : t('myListEmpty'));
}
const outNote = () => make('span', { className: 'out', textContent: t('outOfStock') });
// ‹ 0 › on every product: anything above 0 is on the list. On the list itself, an amount can still be changed when it runs out.
function drawQty(box, p, removed) {
  const code = codeOf(p, lang);
  if (p.stock === 'out' && !removed) return box.replaceChildren(outNote());
  const input = make('input', { type: 'number', min: 0, max: MAX, step: 1, inputMode: 'numeric' });
  input.setAttribute('aria-label', t('quantityOf', code));
  const arrow = (path, label, by) => { const b = make('button', { type: 'button', innerHTML: ARROW(path), onclick: () => change(qtyOf(p.id) + by) }); b.setAttribute('aria-label', label); return b; };
  const less = arrow('M14.500 5l-7 7 7 7', t('oneLess', code), -1), more = arrow('M9.500 5l7 7-7 7', t('oneMore', code), 1);
  const step = make('div', { className: 'step' }, less, input, more);
  const show = () => { const qty = qtyOf(p.id); input.value = qty; less.setAttribute('aria-disabled', !qty); step.classList.toggle('some', qty > 0); };
  const change = value => { setQty(p.id, value); show(); if (removed) qtyOf(p.id) ? drawTotals() : removed(); };
  input.onchange = () => change(input.value);
  input.onfocus = () => input.select();
  input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } };
  show(); box.replaceChildren(step);
}
function drawTotals() {
  const total = order.items.reduce((sum, i) => sum + i.qty, 0);
  $('ototal').textContent = total.toLocaleString();
  $('otext').textContent = t('total', order.items.length);
  for (const i of order.items) { const cell = $('lines').querySelector(`[data-id="${i.id}"] .pq`); if (cell) cell.textContent = i.qty.toLocaleString(); }
}
function drawInfo() { // the plain text that goes on paper
  const { name, phone, email, po, address, notes } = order.info;
  $('billto').textContent = [name, address, phone, email].map(s => s.trim()).filter(Boolean).join('\n');
  $('oposhow').textContent = po; $('porow').hidden = !po.trim();
  $('notesshow').textContent = notes; $('notesbox').hidden = !notes.trim();
  $('odate').textContent = new Date().toLocaleDateString(LANGS[lang].locale, { year: 'numeric', month: 'short', day: 'numeric' });
}
function drawOrder() {
  const gone = order.items.filter(i => !products.some(p => p.id === i.id));
  if (gone.length) {
    order.items = order.items.filter(i => !gone.includes(i)); keepOrder(); drawCount();
    toast(t('dropped', gone.length));
  }
  const any = order.items.length > 0;
  $('onote').hidden = any; $('sheet').hidden = $('oacts').hidden = !any;
  $('shopinfo').textContent = [store.address, store.phone, store.email].filter(Boolean).join('\n');
  $('ono').textContent = order.no;
  for (const f of FIELDS) if ($('o' + f) !== document.activeElement) $('o' + f).value = order.info[f];
  $('lines').replaceChildren(...order.items.map(i => {
    const p = products.find(x => x.id === i.id), code = codeOf(p, lang), box = make('div', { className: 'noprint' });
    const drop = () => { setQty(p.id, 0); drawOrder(); toast(t('removed', code)); };
    const x = make('button', { type: 'button', className: 'x', textContent: '×', onclick: drop });
    x.setAttribute('aria-label', t('removeLabel', code));
    const pic = make('span', { className: 'thumb noprint' }, photo(p)); pic.setAttribute('aria-hidden', true);
    const row = make('tr', {}, make('td', { className: 'n' }, box, make('span', { className: 'pq' })), make('td', { className: 'u', textContent: t('unit')[p.unit] || '' }), make('td', { className: 'c' }, pic, make('a', { href: go(productPath(p)), textContent: code })), make('td', { className: 'd' }, descOf(p, lang), ...(p.stock === 'out' ? [outNote()] : [])), make('td', { className: 'noprint r' }, x));
    row.dataset.id = p.id; drawQty(box, p, drop);
    return row;
  }));
  drawTotals(); drawInfo();
}
for (const f of FIELDS) $('o' + f).oninput = () => { order.info[f] = $('o' + f).value; keepOrder(); drawInfo(); };
$('who').onsubmit = e => e.preventDefault();
let titleWas = '';
addEventListener('beforeprint', () => { if (!route.order) return; drawInfo(); titleWas = document.title; document.title = t('orderFile', order.no); });
addEventListener('afterprint', () => { if (titleWas) document.title = titleWas; titleWas = ''; });
$('print').onclick = () => print();
let clearing = 0;
const keepList = () => { clearTimeout(clearing); clearing = 0; $('clearlist').textContent = t('clearList'); };
$('clearlist').onclick = () => { // contact details stay for next time
  if (!clearing) { $('clearlist').textContent = t('clearListSure'); clearing = setTimeout(keepList, 5000); return; }
  keepList(); order.items = []; order.no = ''; order.info.po = order.info.notes = ''; keepOrder(); draw();
};
addEventListener('storage', e => { if (e.key === LIST) { order = readOrder(); draw(); } }); // the list changed in another tab

// ---------- search box
let typing;
$('q').oninput = () => {
  $('clear').hidden = !$('q').value; clearTimeout(typing);
  typing = setTimeout(() => {
    const q = $('q').value.trim(), url = go(q ? '/?q=' + encodeURIComponent(q) : '/');
    if (route.q) { history.replaceState({ y: 0 }, '', url); shown = PAGE; draw(); scrollTo(0, 0); } else if (q) visit(url);
  }, 90);
};
$('searchform').onsubmit = e => { e.preventDefault(); $('q').blur(); };
$('clear').onclick = () => { $('q').value = ''; $('q').oninput(); $('q').focus(); };
$('more').onclick = () => { shown += PAGE; draw(); };
$('nb').onclick = () => $('nb').textContent === t('addAProduct') ? openEdit() : visit(go('/'));
addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); $('q').focus(); } });
$('copy').onclick = async () => { const code = codeOf(current, lang); try { await navigator.clipboard.writeText(code); toast(t('copied', code)); } catch { toast(t('copyBlocked')); } };

// The flag is an ordinary link to the same page in the other language. Remember the choice for the next visit.
$('lang').addEventListener('click', () => { document.cookie = `lang=${lang === 'zh' ? 'en' : 'zh'}; path=/; max-age=31536000; samesite=lax`; });

// ---------- admin: talking to the server
async function api(method, path, body) {
  const raw = body instanceof Blob;
  let r;
  try { r = await fetch(go(path), { method, headers: { 'x-store': '1', ...(!raw && { 'content-type': 'application/json' }) }, body: method === 'GET' ? undefined : raw ? body : JSON.stringify(body ?? {}) }); }
  catch { throw { message: t('offline') }; }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw { ...d, status: r.status, message: d.error || t('notSaved') };
  return d;
}
const fail = (id, text) => { $(id).textContent = text || ''; $(id).hidden = !text; };
function failSave(id, e) {
  fail(id, e.message);
  if (e.status === 401) $(id).append(' ', make('a', { href: go('/admin'), target: '_blank', textContent: t('loginAgain') }), t('thenSave'));
}
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });

// ---------- admin: add, edit and delete products
let editing = null, picked = null, uploaded = '', preview = '', busy = false, turn = 0, armed = 0;
function showImage(src) { $('prev').hidden = !src; $('hint').hidden = !!src; src ? $('prev').src = src : $('prev').removeAttribute('src'); }
function dropImage() { turn++; picked = null; uploaded = ''; if (preview) URL.revokeObjectURL(preview); preview = ''; $('file').value = ''; }
function openEdit(p = null, cats = p ? p.cats : route.cat ? [route.cat] : []) {
  editing = p; dropImage(); ['eimage', 'ecode', 'edesc', 'esave'].forEach(id => fail(id));
  $('etitle').textContent = p ? t('editing', p.code) : t('addProduct');
  $('save').textContent = p ? t('saveChanges') : t('saveProduct'); $('again').hidden = !!p;
  $('code').value = p?.code || ''; $('desc').value = p?.desc || ''; $('desczh').value = p?.descZh || ''; showImage(p?.image && '/images/' + p.image);
  $('unit').replaceChildren(...['', ...UNITS].map(u => make('option', { value: u, textContent: t('soldBy', u) || t('notSet'), selected: u === (p ? p.unit : 'case') })));
  $('stock').value = p?.stock || '';
  $('pickcats').hidden = !categories.length;
  $('pills').replaceChildren(...categories.map(c => make('label', {}, make('input', { type: 'checkbox', value: c.id, checked: cats.includes(c.id) }), nameOf(c, lang))));
  if (!$('edit').open) $('edit').showModal();
  $('edit').scrollTop = 0;
}
async function take(file) {
  if (!file) return;
  fail('eimage');
  if (file.type && !file.type.startsWith('image/')) return fail('eimage', t('notImage'));
  const mine = ++turn;
  try { const b = await shrink(file); if (mine !== turn) return; dropImage(); picked = b; preview = URL.createObjectURL(b); showImage(preview); }
  catch { if (mine === turn) fail('eimage', t('unreadable')); }
}
$('file').onchange = e => take(e.target.files[0]);
for (const n of ['dragenter', 'dragover', 'dragleave', 'drop']) $('edit').addEventListener(n, e => { e.preventDefault(); $('drop').classList.toggle('over', n.length > 8 || n === 'dragover'); });
$('edit').addEventListener('drop', e => take(e.dataTransfer.files[0]));
$('edit').addEventListener('paste', e => { const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); take(f); } });
$('code').oninput = () => fail('ecode'); $('desc').oninput = $('desczh').oninput = () => fail('edesc');

function taken(p) {
  fail('ecode', t('taken', p.code) + ' ');
  $('ecode').append(make('button', { type: 'button', textContent: t('editThat'), onclick: () => openEdit(p) }));
}
async function save(another) {
  if (busy) return;
  ['eimage', 'ecode', 'edesc', 'esave'].forEach(id => fail(id));
  const code = $('code').value.trim(), desc = $('desc').value.trim(), descZh = $('desczh').value.trim(), unit = $('unit').value, stock = $('stock').value, was = editing;
  const cats = [...$('pills').querySelectorAll(':checked')].map(i => +i.value);
  const twin = code && products.find(p => norm(p.code) === norm(code) && p.id !== was?.id);
  if (!code) fail('ecode', t('needCode')); else if (twin) taken(twin);
  if (!desc && !descZh) fail('edesc', t('needDesc'));
  const first = [['ecode', 'code'], ['edesc', lang === 'zh' ? 'desczh' : 'desc']].find(([id]) => !$(id).hidden);
  if (first) return $(first[1]).focus();
  busy = true; $('save').disabled = $('again').disabled = true; $('save').textContent = t('saving');
  try {
    if (picked && !uploaded) uploaded = (await api('POST', '/api/images', picked)).image;
    const { product } = await api(was ? 'PUT' : 'POST', '/api/products' + (was ? '/' + was.id : ''), { code, desc, descZh, unit, stock, cats, image: uploaded });
    products = was ? products.map(p => p.id === product.id ? product : p) : [product, ...products];
    if (route.item === product.id) history.replaceState(history.state, '', go(productPath(product)));
    if (another) { openEdit(null, cats); $('code').focus(); } else $('edit').close();
    draw(); toast(t(was ? 'saved' : 'added', codeOf(product, lang)));
  } catch (e) {
    if (e.field && $('e' + e.field)) fail('e' + e.field, e.message); else failSave('esave', e);
  } finally { busy = false; $('save').disabled = $('again').disabled = false; $('save').textContent = editing ? t('saveChanges') : t('saveProduct'); }
}
$('form').onsubmit = e => { e.preventDefault(); save(false); };
$('again').onclick = () => save(true);
$('add').onclick = () => openEdit();
$('chg').onclick = () => openEdit(current);
$('edit').addEventListener('close', dropImage);
function disarm() { clearTimeout(armed); armed = 0; $('del').textContent = t('del'); $('del').className = 'btn line'; }
$('del').onclick = async () => {
  if (!armed) { $('del').textContent = t('delSure'); $('del').className = 'btn bad'; armed = setTimeout(disarm, 5000); return; }
  const p = current; disarm(); $('del').disabled = true;
  try { await api('DELETE', '/api/products/' + p.id); products = products.filter(x => x.id !== p.id); cards.delete(p.id); visit(go('/')); toast(t('deleted', codeOf(p, lang))); }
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
    $('details').close(); draw(); toast(t('detailsSaved'));
  } catch (err) { if (err.field === 'name') { fail('ename', err.message); $('dname').focus(); } else failSave('edetails', err); } finally { $('savedetails').disabled = false; }
};

// ---------- a customer asks for a product the store doesn't have
let wish = null, wishSeen = '', wishTurn = 0;
function setWish(blob) {
  if (wishSeen) URL.revokeObjectURL(wishSeen);
  wish = blob; wishSeen = blob ? URL.createObjectURL(blob) : '';
  $('rprev').hidden = !blob; $('rhint').hidden = !!blob;
  if (blob) $('rprev').src = wishSeen; else { $('rprev').removeAttribute('src'); $('rfile').value = ''; }
}
$('rfile').onchange = async e => {
  const file = e.target.files[0], mine = ++wishTurn;
  if (!file) return;
  fail('erimage');
  try { const b = await shrink(file); if (mine === wishTurn) setWish(b); }
  catch { if (mine === wishTurn) { setWish(null); fail('erimage', t(file.type && !file.type.startsWith('image/') ? 'notImage' : 'unreadable')); } }
};
$('rname').oninput = () => fail('ername'); $('rdesc').oninput = () => fail('erdesc');
$('askform').onsubmit = async e => {
  e.preventDefault(); if ($('rsend').disabled) return;
  const name = $('rname').value.trim(), desc = $('rdesc').value.trim(), contact = $('rcontact').value.trim();
  fail('ername', !name && t('needRequestName')); fail('erdesc', !desc && t('needRequestDesc')); fail('erimage', !wish && t('needPicture')); fail('ersend');
  const first = [[wish, 'rfile'], [name, 'rname'], [desc, 'rdesc']].find(([given]) => !given);
  if (first) return $(first[1]).focus();
  $('rsend').disabled = true; $('rsend').textContent = t('sending');
  try {
    await api('POST', '/api/requests', { name, desc, contact, picture: await base64(wish) });
    $('askform').reset(); setWish(null); $('askform').hidden = true; $('askdone').hidden = false; $('donehead').focus();
  } catch (err) { fail(err.field && $('e' + err.field) ? 'e' + err.field : 'ersend', err.status ? err.message : t('notSent')); }
  finally { $('rsend').disabled = false; $('rsend').textContent = t('sendRequest'); }
};
$('askagain').onclick = () => { $('askdone').hidden = true; $('askform').hidden = false; $('rname').focus(); };

const dayOf = at => new Date(at).toLocaleDateString(LANGS[lang].locale, { year: 'numeric', month: 'short', day: 'numeric' });
const deleter = run => twoStep('del', 'delSure', run);
function twoStep(label, again, run) { // a button that asks once more
  let sure = 0;
  const calm = () => { clearTimeout(sure); sure = 0; del.disabled = false; del.textContent = t(label); del.className = 'btn line'; };
  const del = make('button', { type: 'button', className: 'btn line', textContent: t(label), onclick: async () => {
    if (!sure) { del.textContent = t(again); del.className = 'btn bad'; sure = setTimeout(calm, 5000); return; }
    clearTimeout(sure); del.disabled = true;
    try { await run(); calm(); } catch (e) { calm(); toast(e.message); }
  } });
  return del;
}
// ---------- admin: customers who registered. Their papers are only fetched when the owner opens the list.
function drawRegistrations(list) {
  $('noreg').hidden = list.length > 0; $('noaddress').hidden = !!store.address;
  $('regs').replaceChildren(...list.map(r => {
    const paper = (name, key) => make('a', { className: 'btn line', href: '/registrations/' + name, target: '_blank', textContent: t(key) });
    const about = [[r.company], [`${r.first} ${r.last}`, r.title], [r.phone, r.email], [r.street, r.city, `${r.state} ${r.zip}`], [t('taxNo', r.permit)]].map(part => part.filter(Boolean).join(', ')).join('\n');
    const said = make('p', { className: 'code-note', hidden: true }); said.setAttribute('role', 'status');
    const code = twoStep('makeCode', 'makeCodeSure', async () => { said.textContent = t('codeIs', (await api('POST', `/api/registrations/${r.id}/code`)).code); said.hidden = false; });
    return make('li', {}, make('h3', { textContent: r.restaurant }), make('p', { textContent: about }), make('p', { className: 'hint', textContent: dayOf(r.at) }),
      make('div', { className: 'papers' }, paper(r.certificate, 'seeCertificate'), paper(r.ownerId, 'seeOwnerId'), paper(r.permitPic, 'seePermit'), code, deleter(async () => { drawRegistrations((await api('DELETE', '/api/registrations/' + r.id)).registrations); toast(t('registrationDeleted')); })), said);
  }));
}
document.querySelectorAll('[data-registrations]').forEach(b => { b.onclick = async () => {
  try { drawRegistrations((await api('GET', '/api/registrations')).registrations); registered = 0; draw(); $('registrations').showModal(); $('registrations').scrollTop = 0; }
  catch (e) { toast(e.message); }
}; });

// ---------- admin: cups that customers designed
function drawDesigns(list) {
  $('nodesign').hidden = list.length > 0;
  $('designlist').replaceChildren(...list.map(d => {
    const file = (name, key, save) => make('a', { className: 'btn line', href: '/designs/' + name, target: '_blank', textContent: t(key), ...(save && { download: save }) });
    const about = [d.product, [d.name, d.business].filter(Boolean).join(', '), d.contact, d.amount, d.notes].filter(Boolean).join('\n');
    const colors = make('p', { className: 'swatches' }, ...d.inks.map(c => { const dot = make('i'); dot.style.background = c; return make('span', {}, dot, c.toUpperCase()); }));
    return make('li', {}, make('img', { src: '/designs/' + d.picture, alt: t('cupPicture'), loading: 'lazy' }), make('div', {}, make('h3', { textContent: d.code }), make('p', { textContent: about }), colors, make('p', { className: 'hint', textContent: dayOf(d.at) }),
      make('div', { className: 'papers' }, file(d.art, 'printFile', `cup-${d.id}-print.png`), file(d.picture, 'cupPictureFile'), deleter(async () => { drawDesigns((await api('DELETE', '/api/designs/' + d.id)).designs); toast(t('designDeleted')); }))));
  }));
}
document.querySelectorAll('[data-designs]').forEach(b => { b.onclick = async () => {
  try { drawDesigns((await api('GET', '/api/designs')).designs); designed = 0; draw(); $('designs').showModal(); $('designs').scrollTop = 0; }
  catch (e) { toast(e.message); }
}; });

// ---------- admin: read and delete those requests
function drawRequests() {
  $('noreq').hidden = requests.length > 0;
  $('reqs').replaceChildren(...requests.map(r => {
    const pic = make('a', { className: 'pic', href: '/requests/' + r.image, target: '_blank' }, make('img', { src: '/requests/' + r.image, alt: '', loading: 'lazy' }));
    pic.setAttribute('aria-label', t('openPicture', r.name));
    const del = deleter(async () => { ({ requests } = await api('DELETE', '/api/requests/' + r.id)); drawRequests(); draw(); toast(t('requestDeleted')); });
    return make('li', {}, pic, make('div', {}, make('h3', { textContent: r.name }), make('p', { textContent: r.desc }), make('p', { className: 'hint', textContent: [r.contact, dayOf(r.at)].filter(Boolean).join(' · ') }), del));
  }));
}
document.querySelectorAll('[data-requests]').forEach(b => { b.onclick = () => { drawRequests(); $('requests').showModal(); $('requests').scrollTop = 0; }; });

// ---------- admin: name, reorder, add and delete categories
let list = [], removed = [], openPicker = null;
const ARROW = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
function drawRows(focus) {
  $('rows').replaceChildren(...list.map((c, i) => {
    const label = nameOf(c, lang) || t('newCategory');
    const button = (what, path, off, run) => { const b = make('button', { type: 'button', innerHTML: ARROW(path), disabled: off, title: what, onclick: run }); b.setAttribute('aria-label', `${what}: ${label}`); return b; };
    const move = by => () => { list.splice(i + by, 0, list.splice(i, 1)[0]); drawRows([c, by < 0 ? 0 : 1]); };
    const pick = make('button', { type: 'button', className: 'ic', innerHTML: icon(c.icon), title: t('changeIcon'), onclick: () => { openPicker = openPicker === c ? null : c; drawRows([c, 'ic']); } });
    pick.setAttribute('aria-label', `${t('changeIcon')}: ${label}`); pick.setAttribute('aria-expanded', openPicker === c);
    const names = make('div', { className: 'names' }, ...(lang === 'zh' ? ['nameZh', 'nameEn'] : ['nameEn', 'nameZh']).map(which => {
      const key = which === 'nameEn' ? 'name' : 'nameZh';
      const input = make('input', { className: 'field', value: c[key], maxLength: 40, placeholder: t(which), oninput: () => { c[key] = input.value; fail('ecats'); li.querySelector('.err')?.remove(); } });
      input.setAttribute('aria-label', t(which)); return input;
    }));
    const ord = make('div', { className: 'ord' },
      button(t('moveUp'), 'M6 14l6-6 6 6', i === 0, move(-1)), button(t('moveDown'), 'M6 10l6 6 6-6', i === list.length - 1, move(1)),
      button(t('del'), 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5', false, () => { list.splice(i, 1); if (c.id) removed.push(c.id); drawRows(); }));
    const li = make('li', {}, pick, names, ord);
    if (c.error) li.append(make('p', { className: 'err', textContent: c.error }));
    if (openPicker === c) li.append(make('div', { className: 'picker' }, ...Object.entries(ICONS).map(([key, [english]]) => {
      const label = TEXT[lang].icons?.[key] || english, b = make('button', { type: 'button', className: 'ic', innerHTML: icon(key), title: label, onclick: () => { c.icon = key; openPicker = null; drawRows([c, 'ic']); } });
      b.setAttribute('aria-label', label); b.setAttribute('aria-pressed', c.icon === key); return b;
    })));
    c.li = li; return li;
  }));
  if (!focus) return;
  const [c, what] = focus, target = what === 'name' ? c.li.querySelector('input') : what === 'ic' ? c.li.querySelector('.ic') : c.li.querySelectorAll('.ord button')[what];
  (target.disabled ? c.li.querySelector('input') : target).focus();
}
$('editcats').onclick = () => { list = categories.map(c => ({ ...c })); removed = []; openPicker = null; fail('ecats'); drawRows(); $('catsedit').showModal(); $('catsedit').scrollTop = 0; };
$('addcat').onclick = () => { const c = { name: '', nameZh: '', icon: 'tag' }; list.push(c); drawRows([c, 'name']); c.li.scrollIntoView({ block: 'center' }); };
$('catsform').onsubmit = async e => {
  e.preventDefault(); if ($('savecats').disabled) return;
  fail('ecats'); list.forEach(c => { delete c.error; }); $('savecats').disabled = true;
  try {
    ({ categories, products } = await api('PUT', '/api/categories', { list: list.map(({ id, name, nameZh, icon }) => ({ id, name, nameZh, icon })), remove: removed }));
    $('catsedit').close(); draw(); toast(t('categoriesSaved'));
  } catch (err) {
    if (list[err.index]) { list[err.index].error = err.message; drawRows([list[err.index], 'name']); } else failSave('ecats', err);
  } finally { $('savecats').disabled = false; }
};

draw();
