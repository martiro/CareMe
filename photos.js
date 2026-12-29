// Foto dei farmaci: IndexedDB su disco, copia in memoria per disegnare subito le viste
export const photos = new Map();
export const isPhoto = s => typeof s === 'string' && s.length < 3e6 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(s);

const openDB = () => new Promise((ok, no) => {
  const r = indexedDB.open('careme', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('photos');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function tx(mode, fn) {
  const db = await openDB();
  try {
    return await new Promise((ok, no) => {
      const t = db.transaction('photos', mode), out = fn(t.objectStore('photos'));
      t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error);
    });
  } finally { db.close(); }
}
export async function loadPhotos() {
  const [k, v] = await tx('readonly', s => [s.getAllKeys(), s.getAll()]);
  k.result.forEach((id, n) => { if (isPhoto(v.result[n])) photos.set(id, v.result[n]); });
}
export async function putPhotos(map) {
  const e = Object.entries(map); if (!e.length) return;
  await tx('readwrite', s => { for (const [id, d] of e) s.put(d, id); });
  for (const [id, d] of e) photos.set(id, d);
}
export async function keepOnly(ids) {
  const gone = [...photos.keys()].filter(id => !ids.has(id)); if (!gone.length) return;
  gone.forEach(id => photos.delete(id));
  await tx('readwrite', s => gone.forEach(id => s.delete(id)));
}
// Ridimensiona a 900 px e ricodifica: file leggero e senza metadati (posizione compresa)
export async function shrink(file) {
  const b = await createImageBitmap(file), k = Math.min(1, 900 / Math.max(b.width, b.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); b.close();
  const d = c.toDataURL('image/jpeg', .8); if (!isPhoto(d)) throw new Error('foto'); return d;
}
