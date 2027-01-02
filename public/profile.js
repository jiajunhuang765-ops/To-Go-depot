import { at, say } from './text.js';

const $ = id => document.getElementById(id), { lang } = JSON.parse($('data').textContent), t = key => say(lang, key);
async function post(path, body) {
  let r;
  try { r = await fetch(at(lang, path), { method: 'POST', headers: { 'x-store': '1', 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Error(t('notSent')); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || t('notSent'));
}
const fail = (id, text) => { $(id).textContent = text || ''; $(id).hidden = !text; };
function onSend(form, error, run) {
  form.onsubmit = async e => {
    e.preventDefault(); const button = form.querySelector('.btn:not([type])'); if (button.disabled) return;
    fail(error); button.disabled = true;
    try { await run(); } catch (err) { fail(error, err.message); } finally { button.disabled = false; }
  };
}
onSend($('signin'), 'esignin', async () => {
  if (!$('phone').value.trim() || !$('password').value) { $($('phone').value.trim() ? 'password' : 'phone').focus(); throw new Error(t('needSignIn')); }
  await post('/api/signin', { phone: $('phone').value, password: $('password').value });
  location.reload();
});
onSend($('change'), 'echange', async () => {
  $('changed').hidden = true;
  await post('/api/password', { now: $('now').value, password: $('next').value });
  $('now').value = $('next').value = ''; $('nowbox').hidden = false; $('change').querySelector('.sub').hidden = true; $('changed').hidden = false;
});
$('signout').onclick = async () => {
  try { await post('/api/signout', {}); } catch { return; }
  try { // their name and address leave this device too; the products on the list stay
    const list = JSON.parse(localStorage.getItem('store-list'));
    if (list?.info) { for (const key of ['name', 'phone', 'email', 'address']) list.info[key] = ''; localStorage.setItem('store-list', JSON.stringify(list)); }
  } catch { /* nothing kept here */ }
  location.assign(at(lang, '/'));
};
