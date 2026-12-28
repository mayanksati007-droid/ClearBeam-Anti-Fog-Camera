export interface RecordedClipMeta {
  id: string;
  createdAt: number;
  durationSec: number;
  sizeBytes: number;
  mimeType: string;
  cameraLabel: string;
  modeLabel: string;
  reason: 'manual' | 'incident' | 'impact' | 'loop';
  locked: boolean;
  speedKmh?: number | null;
  peakG?: number | null;
}

export interface RecordedClipRecord extends RecordedClipMeta {
  blob: Blob;
}

const DB_NAME = 'clearbeam_dashcam_db';
const DB_VERSION = 1;
const STORE_NAME = 'clips';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, {keyPath: 'id'});
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open clip storage.'));
  });
}

export async function saveClipRecord(record: RecordedClipRecord): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save clip.'));
    };
  });
}

export async function listClipRecords(): Promise<RecordedClipMeta[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      db.close();
      const rows = (req.result as RecordedClipRecord[])
        .map(({blob: _blob, ...meta}) => meta)
        .sort((a, b) => b.createdAt - a.createdAt);
      resolve(rows);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to list clips.'));
    };
  });
}

export async function getClipRecord(id: string): Promise<RecordedClipRecord | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(id);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as RecordedClipRecord) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to load clip.'));
    };
  });
}

export async function updateClipLock(id: string, locked: boolean): Promise<void> {
  const record = await getClipRecord(id);
  if (!record) return;
  record.locked = locked;
  await saveClipRecord(record);
}

export async function deleteClipRecord(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to delete clip.'));
    };
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
