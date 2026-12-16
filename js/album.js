// 圖鑑只保存各景點最近一張照片。照片單獨存入 IndexedDB，避免耗盡進度存檔的空間。
let dbPromise;
function database() {
  if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open('sectools-airlines-album', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('photos', { keyPath:'name' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Album blocked'));
  });
  return dbPromise;
}

async function transact(mode, run) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('photos',mode);
    const request = run(tx.objectStore('photos'));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

export const storePhoto = (name, url, dest, date) =>
  transact('readwrite', store => store.put({ name, url, dest, date }));
export const readPhotos = () => transact('readonly', store => store.getAll());
