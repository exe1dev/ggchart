/** IndexedDB: candele già scaricate e tutto lo stato dell'utente, sul suo computer. */
let db: Promise<IDBDatabase> | undefined;

function apri(): Promise<IDBDatabase> {
  return (db ??= new Promise((ok, no) => {
    const r = indexedDB.open('ggchart', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('candele');
      r.result.createObjectStore('stato');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { db = undefined; no(r.error); };
  }));
}

async function fai<T>(negozio: string, modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const t = (await apri()).transaction(negozio, modo);
  return new Promise((ok, no) => {
    const r = f(t.objectStore(negozio));
    // una scrittura è fatta quando si chiude la transazione, non quando risponde la richiesta
    if (modo === 'readwrite') t.oncomplete = () => ok(r.result);
    else r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    t.onabort = () => no(t.error);
  });
}

export const leggi = <T>(negozio: 'candele' | 'stato', k: string) => fai<T | undefined>(negozio, 'readonly', (s) => s.get(k));
export const scrivi = (negozio: 'candele' | 'stato', k: string, v: unknown) => fai(negozio, 'readwrite', (s) => s.put(v, k));
export const svuotaCandele = (prefisso = '') =>
  fai('candele', 'readwrite', (s) => (prefisso ? s.delete(IDBKeyRange.bound(prefisso, prefisso + '\uffff')) : s.clear()));
