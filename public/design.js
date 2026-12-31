import { ART, MAX_INKS, apart, cupOf, fit, pack, reduce, rgb } from './cup.js';
import { base64 } from './photo.js';
import { productPath } from './search.js';
import { at, codeOf, say } from './text.js';

const $ = id => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
const { lang, cups, first } = JSON.parse($('data').textContent), t = (key, ...args) => say(lang, key, ...args);

// ---------- the design: things on the cup, each at a place around it (u) and down it (v), and three colors they share
let inks = ['#24150f', '#e8336d', '#ffffff'], things = [], chosen = null, turn = 0, count = 0, touched = false, sending = false;
let product = cups.find(p => p.id === first) || cups[0], cup = cupOf(product);
const usedInks = () => [0, 1, 2].filter(k => things.some(a => a.slots.includes(k)));
const FONTS = { // the first four have their own Chinese letters; the others share them
  bubbly: '"Baloo 2", "ZCOOL KuaiLe"', brush: 'Pacifico, "Ma Shan Zheng"', modern: 'Outfit, "ZCOOL QingKe HuangYou"', elegant: '"Playfair Display", "ZCOOL XiaoWei"',
  chunky: '"Titan One", "ZCOOL KuaiLe"', hand: 'Caveat, "Ma Shan Zheng"', retro: 'Righteous, "ZCOOL QingKe HuangYou"', tall: '"Bebas Neue", "ZCOOL QingKe HuangYou"', vintage: 'Shrikhand, "Ma Shan Zheng"',
};
const fontOf = a => `800 200px ${FONTS[a.font]}, "PingFang SC", "Microsoft YaHei", sans-serif`;
const lettersFor = a => document.fonts.load(fontOf(a), a.text || ' ').catch(() => {}); // fetches the letters a text needs
function setText(a) { // shown at once, and again when its letters have arrived
  paintThing(a); draw();
  return lettersFor(a).then(() => { paintThing(a); if (a === chosen) $('size').value = a.size * 100; draw(); });
}

function paintThing(a) { // its picture, already in the design's colors
  const c = a.pic = document.createElement('canvas'), x = c.getContext('2d');
  if (a.text === undefined) {
    c.width = a.w; c.height = a.h;
    const out = x.createImageData(a.w, a.h), colors = [0, ...a.slots.map(k => paint32(inks[k]))], px = new Uint32Array(out.data.buffer);
    for (let i = 0; i < px.length; i++) px[i] = colors[a.map[i]];
    x.putImageData(out, 0, 0);
  } else {
    x.font = fontOf(a); const m = x.measureText(a.text || ' '), l = m.actualBoundingBoxLeft, up = m.actualBoundingBoxAscent;
    c.width = Math.max(1, Math.ceil(l + m.actualBoundingBoxRight) + 8); c.height = Math.max(1, Math.ceil(up + m.actualBoundingBoxDescent) + 8);
    x.font = fontOf(a); x.fillStyle = inks[a.slots[0]]; x.fillText(a.text, l + 4, up + 4);
    a.scale ??= a.size / c.width; a.size = Math.min(a.most || .32, a.scale * c.width); // the letters keep their size until the text fills the front of the cup
  }
}
const paint32 = color => { const [r, g, b] = rgb(color); return (255 << 24 | b << 16 | g << 8 | r) >>> 0; }; // red, green, blue, solid, in memory order

// ---------- the flat print area, once around the cup
function drawFlat(w) {
  const h = Math.round(w * cup.height / ART), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  c.width = w; c.height = h;
  for (const a of things) {
    if (!a.pic.width) continue;
    x.imageSmoothingEnabled = a.text !== undefined || w < ART; x.imageSmoothingQuality = 'high'; // logos stay sharp in the print file
    for (const side of $('both').checked ? [0, .5] : [0]) for (const lap of [-1, 0, 1]) {
      x.setTransform(1, 0, 0, 1, (a.u + side + lap) * w, a.v * h); x.rotate(a.tilt * Math.PI / 180);
      const wide = a.size * w, high = wide * a.pic.height / a.pic.width; x.drawImage(a.pic, -wide / 2, -high / 2, wide, high);
    }
  }
  x.setTransform(1, 0, 0, 1, 0, 0);
  return [x, w, h];
}
function printFile() { // every pixel one of the three colors, or nothing
  const [x, w, h] = drawFlat(ART), px = x.getImageData(0, 0, w, h).data, used = usedInks(), colors = used.map(k => rgb(inks[k])), map = new Uint8Array(w * h);
  for (let i = 0; i < map.length; i++) if (px[i * 4 + 3] > 127) { const c = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]]; let k = 0; for (let j = 1; j < colors.length; j++) if (apart(c, colors[j]) < apart(c, colors[k])) k = j; map[i] = k + 1; }
  return { height: h, inks: used.map(k => inks[k]), map };
}

// ---------- the cup on screen
const CM = 28, SEE = 2, WIDE = 330, MID = WIDE / 2, view = $('cup'), pen = view.getContext('2d');
let HIGH = 0;
const DRINKS = { tea: ['#f0d3ae', '#c58a55'], matcha: ['#e3ecc6', '#8fae5a'], taro: ['#efe0f2', '#b08fc4'] };
let shape, spots;
function measure() { // for every pixel of the cup, which part of the flat print shows there
  const R = cup.R * CM, r = cup.r * CM, tall = cup.tall * CM, top = 100, base = top + tall, flat = .1, radius = v => R + (r - R) * v;
  HIGH = Math.ceil(base + 34); view.width = WIDE * SEE; view.height = HIGH * SEE;
  shape = { R, r, tall, base, top, flat, radius };
  const list = [];
  for (let py = 0; py < HIGH * SEE; py++) for (let px = 0; px < WIDE * SEE; px++) {
    const x = (px + .5) / SEE - MID, y = (py + .5) / SEE - top; let v = y / tall, s = 0;
    for (let k = 0; k < 4; k++) { const rr = radius(v); s = x / rr; if (Math.abs(s) >= 1) break; v = (y - rr * flat * Math.sqrt(1 - s * s)) / tall; }
    const down = (v - .1) / .8;
    if (Math.abs(s) < 1 && down >= 0 && down < 1) list.push(py * WIDE * SEE + px, Math.asin(s) / (2 * Math.PI), down);
  }
  spots = Float32Array.from(list);
}
let asked = 0;
const draw = () => { if (!asked) asked = requestAnimationFrame(() => { asked = 0; drawCup(); }); };
function drawCup() {
  const { R, r, tall, base, top, flat } = shape, x = pen, drink = DRINKS[$('drink').value];
  const ring = (y, rad, a = 0, b = 7) => x.ellipse(MID, y, rad, rad * flat, 0, a, b);
  const body = (from, gap = 0) => { const a = R + (r - R) * from - gap; x.beginPath(); x.moveTo(MID - a, top + tall * from); x.lineTo(MID - r + gap, base); x.ellipse(MID, base, r - gap, r * flat, 0, Math.PI, 0, true); x.lineTo(MID + a, top + tall * from); };
  x.setTransform(SEE, 0, 0, SEE, 0, 0); x.clearRect(0, 0, WIDE, HIGH);
  x.fillStyle = 'rgba(36,21,15,.13)'; x.beginPath(); x.ellipse(MID, base + 9, r * 1.15, r * .15, 0, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,.75)'; body(0); x.ellipse(MID, top, R, R * flat, 0, 0, Math.PI, true); x.fill();
  if (drink) {
    const wash = x.createLinearGradient(0, top + tall * .08, 0, base); wash.addColorStop(0, drink[0]); wash.addColorStop(1, drink[1]);
    x.fillStyle = wash; body(.07, 3); x.fill(); x.fillStyle = drink[0]; x.beginPath(); ring(top + tall * .07, R * .97); x.fill();
    x.save(); body(.07, 3); x.clip(); x.fillStyle = '#2b1710';
    for (let row = 0; row < 3; row++) for (let i = -5; i <= 5; i++) { x.beginPath(); x.arc(MID + i * 17 + (row % 2) * 8, base - 1 - row * 13 + r * flat * Math.sqrt(Math.max(0, 1 - (i * 17 / r) ** 2)) * .8 + ((i * 7 + row * 5) % 3), 7.500, 0, 7); x.fill(); }
    x.restore();
  }
  const shade = x.createLinearGradient(MID - R, 0, MID + R, 0); [[0, 'rgba(36,21,15,.24)'], [.16, 'rgba(36,21,15,.04)'], [.5, 'rgba(36,21,15,0)'], [.84, 'rgba(36,21,15,.05)'], [1, 'rgba(36,21,15,.28)']].forEach(s => shade.addColorStop(...s));

  const [art, w, h] = drawFlat(1200);
  if (!things.length) { art.strokeStyle = art.fillStyle = '#24150f'; art.lineWidth = 3; art.setLineDash([12, 9]); art.strokeRect(w * .39, h * .32, w * .22, h * .3); art.font = '600 36px Outfit, "PingFang SC", "Microsoft YaHei", sans-serif'; art.textAlign = 'center'; art.textBaseline = 'middle'; art.fillText(t('logoHere'), w / 2, h * .47, w * .2); }
  const from = new Uint32Array(art.getImageData(0, 0, w, h).data.buffer), sheet = document.createElement('canvas'); sheet.width = view.width; sheet.height = view.height;
  const s = sheet.getContext('2d'), out = s.createImageData(sheet.width, sheet.height), to = new Uint32Array(out.data.buffer), front = .5 + turn / 360;
  for (let i = 0; i < spots.length; i += 3) { // blend the four nearest points, for smooth edges
    let u = spots[i + 1] + front; u = (u - Math.floor(u)) * w; const v = spots[i + 2] * h, x0 = u | 0, y0 = v | 0, x1 = x0 + 1 < w ? x0 + 1 : 0, y1 = y0 + 1 < h ? y0 + 1 : y0;
    const a = from[y0 * w + x0], b = from[y0 * w + x1], c = from[y1 * w + x0], d = from[y1 * w + x1];
    if (a === b && a === c && a === d) { to[spots[i]] = a; continue; }
    const fx = u - x0, fy = v - y0, wa = (1 - fx) * (1 - fy) * (a >>> 24), wb = fx * (1 - fy) * (b >>> 24), wc = (1 - fx) * fy * (c >>> 24), wd = fx * fy * (d >>> 24), sum = wa + wb + wc + wd;
    const mix = s => ((a >> s & 255) * wa + (b >> s & 255) * wb + (c >> s & 255) * wc + (d >> s & 255) * wd) / sum | 0;
    to[spots[i]] = sum ? (Math.round(sum) << 24 | mix(16) << 16 | mix(8) << 8 | mix(0)) >>> 0 : 0;
  }
  s.putImageData(out, 0, 0); x.drawImage(sheet, 0, 0, WIDE, HIGH);

  x.fillStyle = shade; body(0); x.ellipse(MID, top, R, R * flat, 0, 0, Math.PI, false); x.fill();
  x.fillStyle = 'rgba(255,255,255,.3)'; x.beginPath(); x.moveTo(MID - R * .8, top + 26); x.lineTo(MID - R * .68, top + 28); x.lineTo(MID - r * .72, base - 16); x.lineTo(MID - r * .82, base - 18); x.fill();
  x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); ring(top, R); x.fill();
  x.lineWidth = 5; x.strokeStyle = '#fff'; x.beginPath(); ring(top, R + 1); x.stroke(); x.lineWidth = 1.2; x.strokeStyle = 'rgba(36,21,15,.4)'; x.beginPath(); ring(top, R + 3.500); x.stroke(); x.beginPath(); ring(top, R - 1.500); x.stroke();
  x.beginPath(); x.moveTo(MID - R, top + 6); x.lineTo(MID - r, base); x.ellipse(MID, base, r, r * flat, 0, Math.PI, 0, true); x.lineTo(MID + R, top + 6); x.stroke();
  x.fillStyle = '#e8336d'; x.beginPath(); x.moveTo(MID + 14, top + 2); x.lineTo(MID + 34, top - 82); x.lineTo(MID + 50, top - 82); x.lineTo(MID + 30, top + 2); x.ellipse(MID + 22, top + 2, 8, 3, 0, 0, Math.PI); x.fill();
  x.fillStyle = '#b81f51'; x.beginPath(); x.ellipse(MID + 42, top - 82, 8, 3, 0, 0, 7); x.fill();
}

// ---------- controls
function fail(id, text) {
  const own = { edesign: 1, esend: 1 }[id], field = $(id); let p = own ? field : $('e-' + id);
  if (!p) { p = make('p', { className: 'err', id: 'e-' + id }); p.setAttribute('role', 'alert'); field.after(p); field.setAttribute('aria-describedby', p.id); }
  p.textContent = text || ''; p.hidden = !text; if (!own) field.setAttribute('aria-invalid', !!text);
}
const nameOf = a => a.text === undefined ? t('logoNo', a.no) : t('quoted', a.text || '…');
function refresh() {
  const used = usedInks(), a = chosen;
  $('parts').replaceChildren(...things.map(b => { const el = make('button', { type: 'button', className: 'btn line', textContent: nameOf(b), onclick: () => choose(b) }); el.setAttribute('aria-pressed', b === a); return el; }));
  $('part').hidden = !a;
  if (a) {
    const isText = a.text !== undefined;
    $('partname').textContent = nameOf(a); $('textparts').hidden = !isText; $('logoparts').hidden = isText;
    if (isText) { if ($('words').value !== a.text) $('words').value = a.text; drawFonts(a); } else $('ground').value = a.ground;
    $('size').value = a.size * 100; $('tilt').value = a.tilt; $('swap').textContent = t(isText ? 'nextColor' : 'swapColors'); $('swap').hidden = !isText && a.slots.length < 2;
  }
  $('inkcount').textContent = t('inksUsed', used.length);
  $('inks').replaceChildren(...inks.map((color, k) => {
    if (!used.includes(k)) return make('span', { className: 'ink free', textContent: t('freeInk') });
    const input = make('input', { type: 'color', value: color, oninput: () => { inks[k] = input.value; code.textContent = input.value.toUpperCase(); things.filter(b => b.slots.includes(k)).forEach(paintThing); draw(); } }), code = make('span', { textContent: color.toUpperCase() });
    input.setAttribute('aria-label', t('inkNo', k + 1));
    return make('label', { className: 'ink' }, input, code);
  }));
  draw();
}
function drawFonts(a) { // each style shown with the customer's own words
  const names = Object.keys(FONTS), latin = !a.text || /[a-z0-9]/i.test(a.text), list = latin ? names : names.filter((f, i) => i < 4 || f === a.font);
  if ($('fonts').dataset.list !== list.join()) {
    $('fonts').dataset.list = list.join();
    $('fonts').replaceChildren(...list.map(f => {
      const pick = make('input', { type: 'radio', name: 'font', value: f, onchange: () => { chosen.font = f; touched = true; setText(chosen); } });
      return make('label', { className: 'f-' + f }, pick, make('b'), make('span', { textContent: t('fonts')[f] }));
    }));
  }
  for (const el of $('fonts').children) { el.children[0].checked = el.children[0].value === a.font; el.children[1].textContent = a.text || t('textStart'); }
  fitFonts();
}
function fitFonts() { // long names are made smaller to fit their box
  const all = [...$('fonts').querySelectorAll('b')]; all.forEach(b => { b.style.fontSize = ''; });
  const wide = all.map(b => b.scrollWidth / b.clientWidth); all.forEach((b, i) => { if (wide[i] > 1) b.style.fontSize = Math.max(12, 24.5 / wide[i]) + 'px'; });
}
document.fonts.addEventListener('loadingdone', fitFonts);
const choose = a => { chosen = a; refresh(); };
const tallOf = a => a.size * a.pic.height / a.pic.width * ART / cup.height; // as a part of the print area
function add(a) { // under whatever is already there
  a.u = .5 + turn / 360; a.tilt = 0; paintThing(a);
  a.v = things.length ? Math.min(.92, Math.max(...things.map(b => b.v + tallOf(b) / 2)) + tallOf(a) / 2 + .05) : a.text === undefined ? .38 : .45;
  things.push(a); touched = true; fail('edesign'); choose(a); if (a.text !== undefined) setText(a); }

async function pixelsOf(file) { // small logos are made larger first, so that their edges stay smooth
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const w = im.naturalWidth || 800, h = im.naturalHeight || 800, k = 1000 / Math.max(w, h), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
    return x.getImageData(0, 0, c.width, c.height);
  } finally { URL.revokeObjectURL(url); }
}
function setLogo(a) { // cut away the empty part around it, then give its colors a place among the three
  const { data, width: w, height: h } = a.source, { map, inks: colors } = reduce(data, w, h, a.ground);
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (map[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (!colors.length || x1 < x0) return false;
  a.w = x1 - x0 + 1; a.h = y1 - y0 + 1; a.map = new Uint8Array(a.w * a.h);
  for (let y = 0; y < a.h; y++) a.map.set(map.subarray((y + y0) * w + x0, (y + y0) * w + x1 + 1), y * a.w);
  a.slots = []; const placed = fit(colors, inks, usedInks()); inks = placed.inks; a.slots = placed.slots;
  return true;
}
$('logo').onchange = async () => {
  const file = $('logo').files[0]; $('logo').value = ''; if (!file) return;
  fail('edesign');
  if (things.length >= 8) return fail('edesign', t('tooManyParts'));
  if (file.type && !file.type.startsWith('image/')) return fail('edesign', t('notImage'));
  try {
    const a = { source: await pixelsOf(file), ground: 'all', slots: [], no: ++count };
    if (!setLogo(a)) { a.ground = 'keep'; if (!setLogo(a)) throw 0; }
    a.size = Math.min(.24, .24 * a.w / a.h, .58 * cup.height / ART * a.w / a.h); add(a);
  } catch { fail('edesign', t('unreadable')); }
};
$('addtext').onclick = () => {
  if (things.length >= 8) return fail('edesign', t('tooManyParts'));
  const behind = rgb(DRINKS[$('drink').value]?.[1] || '#ffffff'), used = usedInks().sort((a, b) => apart(rgb(inks[b]), behind) - apart(rgb(inks[a]), behind)); // the color that shows best
  add({ text: t('textStart'), font: 'bubbly', slots: [used[0] ?? 0], size: .24 }); $('words').focus(); $('words').select();
};
$('words').oninput = () => { chosen.text = $('words').value; touched = true; setText(chosen); refresh(); };
$('ground').onchange = () => { const a = chosen, was = a.ground; a.ground = $('ground').value; fail('edesign'); if (!setLogo(a)) { a.ground = was; setLogo(a); fail('edesign', t('nothingLeft')); } things.forEach(paintThing); refresh(); };
$('size').oninput = () => { chosen.size = $('size').value / 100; if (chosen.text !== undefined) { chosen.scale = chosen.size / chosen.pic.width; chosen.most = Math.max(.32, chosen.size); } draw(); };
$('tilt').oninput = () => { chosen.tilt = +$('tilt').value; draw(); };
$('center').onclick = () => { Object.assign(chosen, { u: .5 + turn / 360, v: .5, tilt: 0 }); refresh(); };
$('swap').onclick = () => { const a = chosen; a.slots = a.text !== undefined ? [(a.slots[0] + 1) % MAX_INKS] : [...a.slots.slice(1), a.slots[0]]; paintThing(a); refresh(); };
$('remove').onclick = () => { things = things.filter(a => a !== chosen); choose(things.at(-1) || null); };
$('both').onchange = draw; $('drink').onchange = draw;
$('turn').oninput = () => { turn = +$('turn').value; draw(); };
function setCup(p) {
  product = p; cup = cupOf(p); $('cupsize').value = p.id; $('cupback').textContent = codeOf(p, lang); $('cupback').href = at(lang, productPath(p));
  history.replaceState(null, '', location.pathname + '?cup=' + p.id); $('lang').href = at(lang === 'zh' ? 'en' : 'zh', '/design?cup=' + p.id);
  measure(); draw();
}
$('cupsize').append(...cups.map(p => make('option', { value: p.id, textContent: t('cupName', codeOf(p, lang), cupOf(p).mm, cupOf(p).oz) })));
$('cupsize').onchange = () => setCup(cups.find(p => p.id === +$('cupsize').value));

// ---------- move things with a finger, the mouse or the arrow keys. Dragging the cup itself turns it.
function place(e) { const b = view.getBoundingClientRect(); return [(e.clientX - b.left) * WIDE / b.width - MID, (e.clientY - b.top) * HIGH / b.height]; }
function under(e) {
  const [x, y] = place(e), w = 1, h = cup.height / ART;
  const v0 = ((y - shape.top) / shape.tall), s = x / shape.radius(v0); if (Math.abs(s) >= 1) return null;
  const v = ((y - shape.top - shape.radius(v0) * shape.flat * Math.sqrt(1 - s * s)) / shape.tall - .1) / .8, u = Math.asin(s) / (2 * Math.PI) + .5 + turn / 360;
  return [...things].reverse().find(a => ($('both').checked ? [0, .5] : [0]).some(side => {
    let dx = u - a.u - side; dx -= Math.round(dx); const dy = (v - a.v) * h, c = Math.cos(-a.tilt * Math.PI / 180), n = Math.sin(-a.tilt * Math.PI / 180);
    return Math.abs(dx * c - dy * n) < a.size / 2 + .015 && Math.abs(dx * n + dy * c) < a.size * a.pic.height / a.pic.width / 2 + .015;
  })) || null;
}
let grip = null;
view.addEventListener('touchstart', e => { if (under(e.touches[0])) e.preventDefault(); }, { passive: false });
view.onpointerdown = e => { if (e.button || grip) return; const a = under(e); grip = { id: e.pointerId, a, from: place(e), u: a?.u, v: a?.v, turn }; view.setPointerCapture(e.pointerId); if (a && a !== chosen) choose(a); };
view.onpointermove = e => {
  if (!grip || e.pointerId !== grip.id) { view.classList.toggle('grab', !!under(e)); return; }
  const [x, y] = place(e), du = (x - grip.from[0]) / (Math.PI * (shape.R + shape.r)), dv = (y - grip.from[1]) / shape.tall / .8;
  if (grip.a) { grip.a.u = grip.u + du; grip.a.v = Math.max(0, Math.min(1, grip.v + dv)); touched = true; } else { let to = grip.turn - du * 360; turn = to - 360 * Math.round(to / 360); $('turn').value = turn; }
  draw();
};
view.onpointerup = view.onpointercancel = e => { if (grip && e.pointerId === grip.id) grip = null; };
view.onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d || !chosen) return; e.preventDefault(); chosen.u += d[0] * .006; chosen.v = Math.max(0, Math.min(1, chosen.v + d[1] * .012)); draw(); };

// ---------- send
addEventListener('beforeunload', e => { if (touched) e.preventDefault(); });
for (const id of ['name', 'contact']) $(id).oninput = () => fail(id);
$('designform').onsubmit = async e => {
  e.preventDefault(); if (sending) return;
  sending = true; await Promise.all(things.filter(a => a.text !== undefined).map(setText)); sending = false;
  const v = Object.fromEntries(['name', 'contact', 'business', 'amount', 'notes'].map(id => [id, $(id).value.trim()]));
  const file = printFile(), blank = !file.map.some(Boolean);
  fail('edesign', blank && t('needDesign')); fail('name', !v.name && t('needThis')); fail('contact', !v.contact && t('needThis')); fail('esend');
  if (blank) { $('logo').focus(); $('edesign').scrollIntoView({ block: 'center' }); return; }
  if (!v.name || !v.contact) return $(v.name ? 'contact' : 'name').focus();
  sending = true; $('senddesign').disabled = true; $('senddesign').textContent = t('sending');
  try {
    turn = (things[0].u - .5) * 360; turn -= 360 * Math.round(turn / 360); $('turn').value = turn; // the picture shows the logo from the front
    drawCup(); const picture = view.toDataURL('image/png').split(',')[1]; // toBlob waits for a quiet moment, which can take seconds
    const body = JSON.stringify({ ...v, cup: product.id, inks: file.inks, height: file.height, art: await base64(new Blob([pack(file.map, ART, file.height)])), picture });
    let r; try { r = await fetch(at(lang, '/api/designs'), { method: 'POST', headers: { 'x-store': '1', 'content-type': 'application/json' }, body }); } catch { throw new Error(t('notSent')); }
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || t('notSent'));
    $('donepic').src = $('getpic').href = URL.createObjectURL(new Blob([Uint8Array.from(atob(picture), c => c.charCodeAt(0))], { type: 'image/png' })); touched = false;
    $('studio').hidden = true; $('designdone').hidden = false; scrollTo(0, 0); $('donehead').focus({ preventScroll: true });
  } catch (err) { fail('esend', err.message); }
  finally { sending = false; $('senddesign').disabled = false; $('senddesign').textContent = t('sendToStore'); }
};
$('change').onclick = () => { $('designdone').hidden = true; $('studio').hidden = false; scrollTo(0, 0); };

setCup(product); refresh();
document.fonts.load('600 36px Outfit').then(draw, () => {});
