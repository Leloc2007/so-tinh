// Đồng bộ ghi chú với Google Drive của người dùng.
//
// - Đăng nhập bằng Google Identity Services (chạy hoàn toàn trên trình duyệt, không cần máy chủ).
// - Quyền "drive.file": app chỉ thấy file do chính app tạo, không đọc được file khác trong Drive.
// - Dữ liệu nằm trong 1 file SoTinh-dongbo.json ở Drive (người dùng nhìn thấy, tải về được).
// - Mã đăng nhập có hạn 1 giờ, được nhớ trên máy để mở lại app trong giờ đó không phải đăng nhập.
//   Hết hạn thì người dùng chạm "Đồng bộ" một lần; Google nhớ tài khoản nên cửa sổ tự đóng
//   (Google không cho web tự lấy mã mới mà không có thao tác của người dùng).

import { GOOGLE_CLIENT_ID } from './config.js';
import { makeBackup, mergeSync, sameContent } from './backup.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FILE_NAME = 'SoTinh-dongbo.json';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

const KEY = 'sotinh.drive'; // { token, exp, email }
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
let token = saved.token || null;
let tokenExp = saved.exp || 0;
let email = saved.email || '';
let fileId = null;
const remember = () => { try { localStorage.setItem(KEY, JSON.stringify({ token, exp: tokenExp, email })); } catch {} };
const forget = () => { token = null; tokenExp = 0; try { localStorage.removeItem(KEY); } catch {} };
let gisPromise = null;

export const driveConfigured = () => !!GOOGLE_CLIENT_ID;
export const getToken = () => token;
export const hasToken = () => !!token && Date.now() < tokenExp - 60_000;

/** Email tài khoản Google đang đồng bộ (rỗng nếu chưa biết) */
export const account = () => email;

export const preload = () => loadGis().catch(() => {});

function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  gisPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gisPromise = null; reject(new Error('offline')); };
    document.head.append(s);
  });
  return gisPromise;
}

/**
 * Xin mã truy cập Drive. Phải gọi từ một lần chạm/bấm của người dùng
 * (trình duyệt chặn cửa sổ đăng nhập nếu không có thao tác).
 * firstTime: hiện màn hình xin quyền đầy đủ.
 */
export function signIn(firstTime = false) {
  // Safari (iPhone) chỉ cho mở cửa sổ đăng nhập nếu gọi ngay trong lúc chạm, không được qua await.
  // Nên khi thư viện Google đã tải sẵn thì mở cửa sổ ngay lập tức.
  const ready = window.google?.accounts?.oauth2 ? requestToken(firstTime) : loadGis().then(() => requestToken(firstTime));
  return ready.then(fetchEmail);
}

function requestToken(firstTime) {
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error || 'denied'));
        if (!window.google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return reject(new Error('denied'));
        token = r.access_token;
        tokenExp = Date.now() + (Number(r.expires_in) || 3600) * 1000;
        remember();
        resolve();
      },
      // Gợi ý đúng tài khoản lần trước, để Google không hỏi chọn tài khoản nữa
      login_hint: email || undefined,
      error_callback: (e) => reject(new Error(e?.type === 'popup_closed' ? 'cancelled' : e?.type || 'popup')),
    });
    client.requestAccessToken({ prompt: firstTime ? 'consent' : '' });
  });
}

// Nhớ email tài khoản: để hiện trong Cài đặt, và để lần sau Google tự chọn đúng tài khoản
async function fetchEmail() {
  if (email || !token) return;
  try {
    const r = await api(`${API}/about?fields=user(emailAddress)`);
    email = (await r.json()).user?.emailAddress || '';
    remember();
  } catch {}
}

export function signOut() {
  if (token && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(token, () => {});
  forget();
  email = '';
  fileId = null;
}

/** Gọi Google API bằng mã đăng nhập hiện tại (dùng chung cho live.js) */
export async function api(url, opts = {}) {
  const res = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
  if (res.status === 401) { forget(); throw new Error('auth'); }
  if (!res.ok) throw new Error('http-' + res.status);
  return res;
}

async function findFile() {
  if (fileId) return fileId;
  const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
  const res = await api(`${API}/files?q=${q}&spaces=drive&fields=files(id,modifiedTime)&orderBy=modifiedTime desc&pageSize=1`);
  const { files } = await res.json();
  fileId = files?.[0]?.id || null;
  return fileId;
}

async function download(id) {
  const res = await api(`${API}/files/${id}?alt=media`);
  try {
    const data = await res.json();
    return data && Array.isArray(data.notes) ? data : { notes: [], deleted: [] };
  } catch {
    return { notes: [], deleted: [] };
  }
}

async function create(content) {
  const boundary = 'sotinh' + Math.random().toString(36).slice(2);
  const meta = { name: FILE_NAME, mimeType: 'application/json', description: 'Dữ liệu đồng bộ của Sổ Tính' };
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--`;
  const res = await api(`${UPLOAD}/files?uploadType=multipart&fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  fileId = (await res.json()).id;
}

async function update(id, content, keepalive = false) {
  await api(`${UPLOAD}/files/${id}?uploadType=media`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: content,
    keepalive, // để lần lưu cuối vẫn gửi được khi người dùng thoát app
  });
}

/**
 * Lúc thoát app: chỉ kịp gửi bản hiện tại lên (không kịp tải về để gộp).
 * Nếu máy khác vừa sửa, lần đồng bộ sau của máy đó sẽ gộp lại, không mất ghi chú.
 */
export function pushOnExit(state) {
  if (!hasToken() || !fileId) return;
  update(fileId, JSON.stringify(makeBackup(state)), true).catch(() => {});
}

/**
 * Đồng bộ 2 chiều: tải bản trên Drive, gộp vào máy này, rồi đưa bản đã gộp lên Drive.
 * Trả về { localChanged } — true nếu ghi chú trên máy này thay đổi (cần vẽ lại).
 */
export async function sync(state) {
  if (!hasToken()) throw new Error('auth');
  await fetchEmail();
  const id = await findFile();
  const remote = id ? await download(id) : { notes: [], deleted: [] };
  const localChanged = mergeSync(state, remote);
  const merged = makeBackup(state);
  if (!id) await create(JSON.stringify(merged));
  else if (!sameContent(merged, remote)) await update(id, JSON.stringify(merged));
  return { localChanged };
}
