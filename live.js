// Ghi chú sửa chung qua Google Drive (kiểu Google Sheet).
//
// - Chủ ghi chú bấm "Sửa chung": app tạo 1 file riêng cho ghi chú đó trong Drive của chủ
//   (SoTinh-chung-....json), rồi chia sẻ file cho Gmail người nhận (xem hoặc sửa).
// - Người nhận mở link #c=<mã file>, đăng nhập Google đúng Gmail được mời, chọn file một lần
//   trong khung Google Drive (quyền drive.file chỉ cho app mở file người dùng tự chọn).
// - Mỗi máy kiểm tra file vài giây một lần; ai sửa thì gộp theo từng dòng (merge3.js) rồi lưu lên.
//
// Dữ liệu của ghi chú: n.live = { fileId, role: 'owner' | 'writer' | 'reader', base, baseName, ver, at }
//   base/baseName: bản chung lần trước máy này thấy; ver: số phiên bản file trên Drive.

import { GOOGLE_API_KEY, GOOGLE_CLIENT_ID } from './config.js';
import { api, freshToken } from './drive.js';
import { merge3 } from './merge3.js';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const APP_ID = GOOGLE_CLIENT_ID.split('-')[0]; // số project Google Cloud
export const LIVE_PREFIX = '#c=';

export const liveOf = (n) => (n?.live?.fileId ? n.live : null);

/** Mã file trong phần # của địa chỉ (#c=...); không có thì null */
export function fileIdFromHash(hash) {
  if (!hash || !hash.startsWith(LIVE_PREFIX)) return null;
  const id = hash.slice(LIVE_PREFIX.length).split('&')[0];
  return /^[A-Za-z0-9_-]{10,200}$/.test(id) ? id : null;
}
export const liveLink = (fileId, base) => base + LIVE_PREFIX + fileId;

export function liveFileName(title) {
  const base = (title || 'ghi-chu').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 _-]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 40) || 'ghi-chu';
  return `SoTinh-chung-${base}.json`;
}

const content = (name, text) => JSON.stringify({ app: 'so-tinh', live: 1, name: name || '', text, updated: Date.now() });

/** Tạo file chung cho ghi chú n trong Drive của người đang đăng nhập; gắn n.live */
export async function createLive(n, title) {
  const boundary = 'sotinh' + Math.random().toString(36).slice(2);
  const meta = { name: liveFileName(title), mimeType: 'application/json', description: 'Ghi chú sửa chung của Sổ Tính' };
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`
    + `--${boundary}\r\nContent-Type: application/json\r\n\r\n${content(n.name, n.text)}\r\n--${boundary}--`;
  const res = await api(`${UPLOAD}/files?uploadType=multipart&fields=id,version`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  const f = await res.json();
  n.live = { fileId: f.id, role: 'owner', base: n.text, baseName: n.name || '', ver: String(f.version), at: Date.now() };
  return f.id;
}

/** Cho Gmail `email` quyền xem (reader) hoặc sửa (writer) file chung */
export async function invite(fileId, email, role) {
  await api(`${API}/files/${fileId}/permissions?sendNotificationEmail=false&fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'user', role: role === 'writer' ? 'writer' : 'reader', emailAddress: email }),
  });
}

/** Thông tin file: phiên bản, có sửa được không. Báo lỗi 'no-access' nếu máy này chưa mở được file. */
export async function head(fileId) {
  try {
    const r = await api(`${API}/files/${fileId}?fields=version,trashed,capabilities(canEdit)&supportsAllDrives=true`);
    const f = await r.json();
    if (f.trashed) throw new Error('gone');
    return { version: String(f.version), canEdit: !!f.capabilities?.canEdit };
  } catch (e) {
    if (e.message === 'http-404' || e.message === 'http-403') throw new Error('no-access');
    throw e;
  }
}

async function download(fileId) {
  const r = await api(`${API}/files/${fileId}?alt=media&supportsAllDrives=true`);
  let d = {};
  try { d = JSON.parse(await r.text()); } catch {}
  return { text: typeof d.text === 'string' ? d.text : '', name: typeof d.name === 'string' ? d.name.slice(0, 60) : '' };
}

async function upload(fileId, name, text) {
  const r = await api(`${UPLOAD}/files/${fileId}?uploadType=media&fields=version&supportsAllDrives=true`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: content(name, text),
  });
  return String((await r.json()).version);
}

/**
 * Đồng bộ một ghi chú chung với file trên Drive.
 * n.text có thể bị app sửa trong lúc chờ mạng (người dùng gõ tiếp): phần gõ thêm được giữ
 * và gửi lên ở lần sau. Trả về { changed } — true nếu chữ trên máy này đổi (cần vẽ lại).
 */
export async function syncNote(n) {
  const L = n.live;
  const mine = n.text, mineName = n.name || '';
  const base = typeof L.base === 'string' ? L.base : mine;
  const baseName = typeof L.baseName === 'string' ? L.baseName : mineName;
  let text = mine, name = mineName, ver = L.ver;
  for (let round = 0; round < 3; round++) {
    const meta = await head(L.fileId);
    if (L.role !== 'owner') L.role = meta.canEdit ? 'writer' : 'reader';
    let theirs = base, theirsName = baseName;
    if (meta.version !== L.ver || round > 0) ({ text: theirs, name: theirsName } = await download(L.fileId));
    if (L.role === 'reader') { text = theirs; name = theirsName; ver = meta.version; break; }
    text = merge3(base, mine, theirs);
    name = mineName !== baseName ? mineName : theirsName;
    ver = meta.version;
    if (text === theirs && name === theirsName) break;
    // Có người vừa lưu sau lúc mình xem: tải lại để gộp, không ghi đè lên họ
    if ((await head(L.fileId)).version !== meta.version) continue;
    ver = await upload(L.fileId, name, text);
    break;
  }
  // Người dùng gõ thêm trong lúc chờ mạng: giữ phần gõ thêm
  const now = n.text, nowName = n.name || '';
  const finalText = now === mine ? text : merge3(mine, now, text);
  const finalName = nowName !== mineName ? nowName : name;
  const changed = finalText !== now || finalName !== nowName;
  if (changed) {
    n.text = finalText;
    if (finalName) n.name = finalName; else delete n.name;
    n.updated = Date.now();
  }
  L.base = text; L.baseName = name; L.ver = ver; L.at = Date.now();
  if (L.role === 'reader') n.ro = true; else delete n.ro;
  return { changed };
}

// ---------- Khung chọn file của Google (Google Picker) ----------
let pickerPromise = null;
function loadPicker() {
  if (window.google?.picker) return Promise.resolve();
  pickerPromise ??= new Promise((resolve, reject) => {
    const done = () => window.gapi.load('picker', { callback: resolve, onerror: () => reject(new Error('offline')) });
    if (window.gapi?.load) return done();
    const s = document.createElement('script');
    s.src = 'https://apis.google.com/js/api.js';
    s.async = true;
    s.onload = done;
    s.onerror = () => { pickerPromise = null; reject(new Error('offline')); };
    document.head.append(s);
  });
  return pickerPromise;
}
export const preloadPicker = () => loadPicker().catch(() => {});

/**
 * Mở khung Google Drive đã trỏ sẵn tới file fileId để người dùng bấm "Chọn".
 * Sau khi chọn, app (quyền drive.file) mới đọc/ghi được file người khác chia sẻ.
 * Trả về true nếu đã chọn đúng file.
 */
export async function pick(fileId, title) {
  await loadPicker();
  const token = await freshToken();
  const P = window.google.picker;
  return new Promise((resolve) => {
    const view = new P.DocsView(P.ViewId.DOCS).setFileIds(fileId).setMode(P.DocsViewMode.LIST).setIncludeFolders(false);
    const b = new P.PickerBuilder()
      .addView(view)
      .enableFeature(P.Feature.NAV_HIDDEN)
      .setOAuthToken(token)
      .setAppId(APP_ID)
      .setOrigin(location.protocol + '//' + location.host)
      .setTitle(title || '')
      .setCallback((d) => {
        const act = d[P.Response.ACTION];
        if (act === P.Action.PICKED) resolve((d[P.Response.DOCUMENTS] || []).some((x) => x[P.Document.ID] === fileId));
        else if (act === P.Action.CANCEL) resolve(false);
      });
    if (GOOGLE_API_KEY) b.setDeveloperKey(GOOGLE_API_KEY);
    const w = Math.min(window.innerWidth - 16, 760), h = Math.min(window.innerHeight - 16, 560);
    b.setSize(w, h);
    b.build().setVisible(true);
  });
}
