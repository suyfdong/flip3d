import type { MulticolorOptions } from "@/lib/multicolor/build";

export type MulticolorTaskSettings = MulticolorOptions & {
  colorCount: number;
  resolution: number;
};

export type MulticolorPaymentTask = {
  id: string;
  name: string;
  buffer: ArrayBuffer;
  settings: MulticolorTaskSettings;
  updatedAt: number;
};

const DB = "flip3d-pro";
const STORE = "payment-tasks";
const ACTIVE_KEY = "flip3d-multicolor-active-task";

export function getActivePaymentTaskId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActivePaymentTaskId(id: string | null): void {
  try {
    if (id) localStorage.setItem(ACTIVE_KEY, id);
    else localStorage.removeItem(ACTIVE_KEY);
  } catch {}
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function savePaymentTask(task: MulticolorPaymentTask): Promise<boolean> {
  try {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, "readwrite");
      transaction.objectStore(STORE).put(task, task.id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function loadPaymentTask(id: string): Promise<MulticolorPaymentTask | null> {
  try {
    const db = await open();
    const task = await new Promise<MulticolorPaymentTask | undefined>((resolve, reject) => {
      const transaction = db.transaction(STORE, "readonly");
      const request = transaction.objectStore(STORE).get(id);
      request.onsuccess = () => resolve(request.result as MulticolorPaymentTask | undefined);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return task ?? null;
  } catch {
    return null;
  }
}
