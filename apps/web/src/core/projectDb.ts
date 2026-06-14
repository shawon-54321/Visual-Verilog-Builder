import type { CircuitProject } from '../types/circuit';

const DB_NAME = 'visual-verilog-builder';
const DB_VERSION = 1;
const PROJECT_STORE = 'projects';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROJECT_STORE)) {
        const store = db.createObjectStore(PROJECT_STORE, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt');
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function putProject(project: CircuitProject): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(PROJECT_STORE, 'readwrite');
    transaction.objectStore(PROJECT_STORE).put(project);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
}

export async function getProject(id: string): Promise<CircuitProject | undefined> {
  const db = await openDb();
  const result = await new Promise<CircuitProject | undefined>((resolve, reject) => {
    const request = db.transaction(PROJECT_STORE, 'readonly').objectStore(PROJECT_STORE).get(id);
    request.onsuccess = () => resolve(request.result as CircuitProject | undefined);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return result;
}

export async function listProjects(): Promise<CircuitProject[]> {
  const db = await openDb();
  const result = await new Promise<CircuitProject[]>((resolve, reject) => {
    const request = db.transaction(PROJECT_STORE, 'readonly').objectStore(PROJECT_STORE).getAll();
    request.onsuccess = () => resolve((request.result as CircuitProject[]).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    request.onerror = () => reject(request.error);
  });
  db.close();
  return result;
}
