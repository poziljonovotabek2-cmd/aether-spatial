// Keeps opened files in this browser (IndexedDB) so a project survives a reload.
let opening;
const open = () =>
  (opening ||= new Promise((resolve, reject) => {
    const r = indexedDB.open('aether', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('models', { keyPath: 'key', autoIncrement: true });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('models', mode),
      request = fn(tx.objectStore('models'));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
export const listModels = () => run('readonly', (s) => s.getAll());
export const putModel = (record) => run('readwrite', (s) => s.put(record));
export const removeModel = (key) => run('readwrite', (s) => s.delete(key));
