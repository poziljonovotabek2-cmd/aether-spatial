// Keeps opened files and their notes in this browser (IndexedDB) so a project survives a reload.
let opening;
const open = () =>
  (opening ||= new Promise((resolve, reject) => {
    const r = indexedDB.open('aether', 2);
    r.onupgradeneeded = () => {
      const names = r.result.objectStoreNames;
      if (!names.contains('models'))
        r.result.createObjectStore('models', { keyPath: 'key', autoIncrement: true });
      // Notes live apart from the model, so typing never rewrites a large file.
      if (!names.contains('notes')) r.result.createObjectStore('notes');
    };
    r.onsuccess = () => {
      // Let a newer version of the app in another tab upgrade the database.
      r.result.onversionchange = () => {
        r.result.close();
        opening = null;
      };
      resolve(r.result);
    };
    r.onerror = () => {
      opening = null;
      reject(r.error);
    };
  }));
async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['models', 'notes'], mode),
      request = fn(tx.objectStore('models'), tx.objectStore('notes'));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
export async function listModels() {
  const models = await run('readonly', (m) => m.getAll());
  for (const m of models) m.notes = (await run('readonly', (_, n) => n.get(m.key))) || [];
  return models;
}
export const putModel = (record) => run('readwrite', (m) => m.put(record));
export const putNotes = (key, notes) => run('readwrite', (_, n) => n.put(notes, key));
export const removeModel = (key) =>
  run('readwrite', (m, n) => {
    n.delete(key);
    return m.delete(key);
  });
