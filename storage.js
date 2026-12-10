// Lưu ghi chú ở 2 nơi trên máy: localStorage (ghi ngay, đồng bộ) và IndexedDB
// (bền hơn, ít bị trình duyệt dọn). Khi mở app lấy bản mới nhất trong 2 nơi.

const KEY = 'sotinh.v1';
const DB_NAME = 'sotinh';
const STORE = 'kv';

let dbPromise;
function db() {
  if (!('indexedDB' in self)) return Promise.resolve(null);
  dbPromise ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbGet() {
  const d = await db();
  if (!d) return null;
  return new Promise((resolve) => {
    try {
      const req = d.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(value) {
  const d = await db();
  if (!d) return false;
  return new Promise((resolve) => {
    try {
      const tx = d.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function lsGet() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

let lsOk = true;
function lsSet(json) {
  try {
    localStorage.setItem(KEY, json);
    lsOk = true;
  } catch {
    lsOk = false;
  }
}

const valid = (s) => s && Array.isArray(s.notes) && s.notes.length > 0;

/** Đọc dữ liệu đã lưu; trả về bản mới nhất giữa localStorage và IndexedDB. */
export async function loadState() {
  const a = lsGet();
  const b = await Promise.race([idbGet(), new Promise((r) => setTimeout(() => r(null), 1500))]);
  const candidates = [a, b].filter(valid);
  if (!candidates.length) return null;
  candidates.sort((x, y) => (y.savedAt || 0) - (x.savedAt || 0));
  return candidates[0];
}

/** Lưu ngay vào cả 2 nơi. */
export function saveState(state) {
  state.savedAt = Date.now();
  const json = JSON.stringify(state);
  lsSet(json);
  idbSet(JSON.parse(json));
  return lsOk;
}

/** Xin trình duyệt đừng tự xoá dữ liệu của app khi máy thiếu bộ nhớ. */
export async function requestPersist() {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch { /* trình duyệt không hỗ trợ */ }
  return false;
}

/** Thử xem trình duyệt có cho lưu không (vd. chế độ ẩn danh cũ của Safari chặn). */
export function storageWorks() {
  try {
    localStorage.setItem('sotinh.probe', '1');
    localStorage.removeItem('sotinh.probe');
    return lsOk;
  } catch {
    return false;
  }
}
