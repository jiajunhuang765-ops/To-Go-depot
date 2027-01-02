import { PAD, clean, isSigned, layout, placeSignature, problems, sellerOf } from './certificate.js';
import { base64, shrink } from './photo.js';
import { at, say } from './text.js';

const $ = id => document.getElementById(id);
const { lang, seller, date } = JSON.parse($('data').textContent), t = (key, ...args) => say(lang, key, ...args);
const TEXTS = ['first', 'last', 'title', 'phone', 'email', 'restaurant', 'company', 'street', 'city', 'state', 'zip', 'permit', 'items', 'business'];
const ORDER = [...TEXTS.slice(0, 5), 'password', ...TEXTS.slice(5, 12), 'ownerId', 'permitPic', 'items', 'business', 'signature']; // as they appear on the page
const read = () => clean(Object.fromEntries(TEXTS.map(id => [id, $(id).value])));
const pictures = {}; let strokes = [], sending = false, touched = false;

// ---------- one message under each field
function fail(id, text) {
  const field = $(id), box = field.closest('.drop') || field; let p = $('e-' + id);
  if (!p) { p = document.createElement('p'); p.className = 'err'; p.id = 'e-' + id; p.setAttribute('role', 'alert'); box.after(p); field.setAttribute('aria-describedby', p.id); }
  p.textContent = text || ''; p.hidden = !text; field.setAttribute('aria-invalid', !!text);
}

// ---------- the certificate fills itself in while they type
const svg = (tag, attrs) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) el.setAttribute(k, attrs[k]); return el; };
const ink = $('paper').appendChild(svg('g', { fill: '#000059', 'font-family': 'Helvetica, Arial, sans-serif' }));
function fillPaper() {
  const words = layout(read(), sellerOf(seller), date).map(({ text, x, y, size }) => { const el = svg('text', { x, y: 792 - y, 'font-size': size }); el.textContent = text; return el; });
  const lines = placeSignature(strokes).map(s => svg('polyline', { points: s.map(([x, y]) => `${x},${792 - y}`).join(' '), fill: 'none', stroke: '#000059', 'stroke-width': 1.1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  ink.replaceChildren(...words, ...lines);
}
for (const id of TEXTS) $(id).addEventListener('input', () => { touched = true; fail(id); fillPaper(); });

$('password').addEventListener('input', () => { touched = true; fail('password'); });

// ---------- pictures
for (const id of ['ownerId', 'permitPic']) {
  const input = $(id), [img, hint] = [input.nextElementSibling, input.nextElementSibling.nextElementSibling]; let turn = 0;
  input.onchange = async () => {
    const file = input.files[0], mine = ++turn;
    if (!file) return;
    touched = true; fail(id);
    try {
      const blob = await shrink(file, 1800); if (mine !== turn) return;
      if (img.src) URL.revokeObjectURL(img.src);
      pictures[id] = blob; img.src = URL.createObjectURL(blob); img.hidden = false; hint.hidden = true;
    } catch { if (mine === turn) { delete pictures[id]; img.hidden = true; hint.hidden = false; input.value = ''; fail(id, t(file.type && !file.type.startsWith('image/') ? 'notImage' : 'unreadable')); } }
  };
}

// ---------- signature
const pad = $('signature'), pen = pad.getContext('2d'); let line = null;
function drawPad() {
  const k = pad.clientWidth / PAD.width, dense = devicePixelRatio || 1;
  pad.width = pad.clientWidth * dense; pad.height = pad.clientHeight * dense;
  pen.setTransform(k * dense, 0, 0, k * dense, 0, 0);
  pen.strokeStyle = '#bfaea4'; pen.lineWidth = 1.5; pen.beginPath(); pen.moveTo(30, 145); pen.lineTo(570, 145); pen.stroke();
  pen.strokeStyle = '#000059'; pen.lineWidth = 3.2; pen.lineCap = pen.lineJoin = 'round';
  for (const s of strokes) { pen.beginPath(); pen.moveTo(...s[0]); for (const p of s.length > 1 ? s : [s[0], s[0]]) pen.lineTo(...p); pen.stroke(); }
}
const spot = e => { const r = pad.getBoundingClientRect(), k = PAD.width / pad.clientWidth; return [e.clientX - r.left - pad.clientLeft, e.clientY - r.top - pad.clientTop].map(v => Math.round(v * k * 10) / 10); };
pad.onpointerdown = e => { if (e.button || line) return; e.preventDefault(); pad.setPointerCapture(e.pointerId); touched = true; line = [spot(e)]; line.id = e.pointerId; strokes.push(line); fail('signature'); drawPad(); };
pad.onpointermove = e => { if (!line || e.pointerId !== line.id) return; const more = e.getCoalescedEvents?.() || []; line.push(...(more.length ? more : [e]).map(spot)); drawPad(); };
pad.onpointerup = pad.onpointercancel = e => { if (line && e.pointerId === line.id) { line = null; fillPaper(); } };
$('wipe').onclick = () => { strokes = []; drawPad(); fillPaper(); };
addEventListener('resize', drawPad);

// ---------- send
addEventListener('beforeunload', e => { if (touched) e.preventDefault(); });
$('reg').onsubmit = async e => {
  e.preventDefault(); if (sending) return;
  const v = read(), bad = problems(v);
  for (const id of ['ownerId', 'permitPic']) if (!pictures[id]) bad[id] = 'needThisPicture';
  if ($('password').value.length < 8) bad.password = 'needPassword';
  if (!isSigned(strokes)) bad.signature = 'needSignature';
  for (const id of ORDER) fail(id, bad[id] && t(bad[id]));
  $('regerr').hidden = true;
  const first = ORDER.find(id => bad[id]);
  if (first) { $(first).focus(); $(first).scrollIntoView({ block: 'center' }); return; }
  sending = true; $('regsend').disabled = true; $('regsend').textContent = t('sending');
  try {
    let r;
    try { r = await fetch(at(lang, '/api/register'), { method: 'POST', headers: { 'x-store': '1', 'content-type': 'application/json' }, body: JSON.stringify({ ...v, password: $('password').value, signature: strokes, ownerId: await base64(pictures.ownerId), permitPic: await base64(pictures.permitPic) }) }); }
    catch { throw { message: t('notSent') }; }
    if (!r.ok) { const d = await r.json().catch(() => ({})); throw { field: d.field, message: d.error || t('notSent') }; }
    $('getpdf').href = URL.createObjectURL(await r.blob());
    const save = Number(new URLSearchParams(location.search).get('save')); // a heart they tapped before registering
    if (save) fetch('/api/favorites', { method: 'POST', headers: { 'x-store': '1', 'content-type': 'application/json' }, body: JSON.stringify({ id: save, on: true }) }).catch(() => {});
    touched = false; $('reg').hidden = true; $('regdone').hidden = false; scrollTo(0, 0); $('donehead').focus();
  } catch (err) {
    if (ORDER.includes(err.field)) { fail(err.field, err.message); $(err.field).scrollIntoView({ block: 'center' }); } else { $('regerr').textContent = err.message; $('regerr').hidden = false; }
  } finally { sending = false; $('regsend').disabled = false; $('regsend').textContent = t('regSend'); }
};
drawPad(); fillPaper();
