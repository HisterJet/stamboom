// Foto's en documenten worden als bestanden in IndexedDB bewaard (veel ruimer dan localStorage); in de stamboom staat alleen een verwijzing.
const open = () => new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('stamboom-media', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await open(); return new Promise<T>((res, rej) => { const r = f(db.transaction('f', mode).objectStore('f')); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
export const putMedia = (id: string, b: Blob) => tx('readwrite', s => s.put(b, id));
export const getMedia = (id: string) => tx<Blob | undefined>('readonly', s => s.get(id));
/** Verkleint een foto (max. 480 px) zodat de opslag klein blijft. */
export async function resizeImage(f: File, max = 480): Promise<Blob> {
  const bmp = await createImageBitmap(f), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('resize')), 'image/jpeg', .85));
}
