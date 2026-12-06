import type {
  TimedCaptionItem,
  VideoEditorEffects,
  VideoFilterPreset,
  VideoOverlayItem,
} from '../types/tikeo';

export interface VideoDraftRecord {
  id: string;
  updatedAt: number;
  caption: string;
  soundName: string;
  soundId?: string;
  filterPreset: VideoFilterPreset;
  playbackSpeed: number;
  trimStartSec: number;
  trimEndSec: number;
  durationSec: number;
  editorEffects: VideoEditorEffects;
  overlays: VideoOverlayItem[];
  timedCaptions: TimedCaptionItem[];
  taggedUserIds: string[];
  taggedUsernames: string[];
  clips: Blob[];
  posterBlob: Blob | null;
}

const DB_NAME = 'tikeo_drafts_v1';
const STORE_NAME = 'drafts';

function openDraftsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open drafts DB.'));
  });
}

export async function saveDraft(draft: VideoDraftRecord): Promise<void> {
  const db = await openDraftsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(draft);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to save draft.'));
    };
  });
}

export async function listDrafts(): Promise<VideoDraftRecord[]> {
  try {
    const db = await openDraftsDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        db.close();
        const items = (req.result as VideoDraftRecord[]) || [];
        resolve(items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return [];
  }
}

export async function deleteDraft(id: string): Promise<void> {
  const db = await openDraftsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}
