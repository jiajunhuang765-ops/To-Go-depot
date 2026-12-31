// Makes a picture from someone's phone small enough to send: white background, JPEG.
export async function shrink(file, longest = 1400) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const w = im.naturalWidth || 1000, h = im.naturalHeight || 1000, k = Math.min(1, longest / Math.max(w, h));
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('encode')), 'image/jpeg', .88));
  } finally { URL.revokeObjectURL(url); }
}
export const base64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
