/**
 * Where saved strips live.
 *
 * v0.1 keeps them on this device in IndexedDB. When Spaces arrive (v0.2) a
 * `SupabaseStripStore` with the same interface will upload to Storage and
 * create an `items` row of kind "strip", and the booth will not need to change.
 */

export interface SavedStrip {
  id: string;
  createdAt: number;
  blob: Blob;
  width: number;
  height: number;
  layoutId: string;
  frameId: string;
  filterId: string;
  caption: string;
}

export interface StripStore {
  save(strip: SavedStrip): Promise<void>;
  list(): Promise<SavedStrip[]>;
  remove(id: string): Promise<void>;
}

const DB_NAME = "hasbia";
const DB_VERSION = 1;
const STORE = "strips";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser cannot save strips on the device."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const os = db.createObjectStore(STORE, { keyPath: "id" });
        os.createIndex("createdAt", "createdAt");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, run: (os: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = run(t.objectStore(STORE));
        t.oncomplete = () => {
          db.close();
          resolve(req.result);
        };
        t.onerror = () => {
          db.close();
          reject(t.error);
        };
      }),
  );
}

export const localStripStore: StripStore = {
  async save(strip) {
    await tx("readwrite", (os) => os.put(strip));
  },
  async list() {
    const all = await tx<SavedStrip[]>("readonly", (os) => os.getAll());
    return all.sort((a, b) => b.createdAt - a.createdAt);
  },
  async remove(id) {
    await tx("readwrite", (os) => os.delete(id));
  },
};

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
