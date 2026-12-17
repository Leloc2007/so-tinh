// Đồng bộ ghi chú với Google Drive của người dùng.
//
// - Đăng nhập bằng Google Identity Services.
// - Quyền "drive.file": app chỉ thấy file do chính app tạo, không đọc được file khác trong Drive.
// - Dữ liệu nằm trong 1 file SoTinh-dongbo.json ở Drive (người dùng nhìn thấy, tải về được).
// - Mã truy cập của Google có hạn 1 giờ. Có máy chủ gia hạn (AUTH_SERVER, xem server/worker.js) thì app
//   tự xin mã mới, người dùng chỉ đăng nhập một lần. Ghi chú không đi qua máy chủ này.
// - Không có máy chủ (AUTH_SERVER trống) thì hết giờ người dùng chạm "Đồng bộ" một lần.

import { AUTH_SERVER, GOOGLE_CLIENT_ID } from './config.js';
import { makeBackup, mergeSync, sameContent } from './backup.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FILE_NAME = 'SoTinh-dongbo.json';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

const KEY = 'sotinh.drive'; // { token, exp, email, key }
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
let token = saved.token || null;
let tokenExp = saved.exp || 0;
let email = saved.email || '';
let key = (AUTH_SERVER && saved.key) || null; // khoá gia hạn, đã được máy chủ mã hoá
let fileId = null;
const remember = () => { try { localStorage.setItem(KEY, JSON.stringify({ token, exp: tokenExp, email, key })); } catch {} };
// Hết đăng nhập: bỏ mã, chỉ giữ email để lần sau Google chọn sẵn đúng tài khoản
const forget = () => { token = null; tokenExp = 0; key = null; remember(); };
let gisPromise = null;

export const driveConfigured = () => !!GOOGLE_CLIENT_ID;
const tokenValid = () => !!token && Date.now() < tokenExp - 60_000;
/** Đang đăng nhập: mã còn hạn, hoặc tự gia hạn được (xem freshToken) */
export const hasToken = () => tokenValid() || !!key;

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
  return ready.then(() => { fileId = null; return fetchEmail(true); }); // có thể vừa đổi sang tài khoản khác
}

function requestToken(firstTime) {
  const g = window.google.accounts.oauth2;
  return new Promise((resolve, reject) => {
    const common = {
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE,
      // Gợi ý đúng tài khoản lần trước, để Google không hỏi chọn tài khoản nữa
      login_hint: email || undefined,
      error_callback: (e) => reject(new Error(e?.type === 'popup_closed' ? 'cancelled' : e?.type || 'popup')),
    };
    if (AUTH_SERVER) {
      // Có máy chủ gia hạn: lấy mã một lần, nhờ máy chủ đổi lấy mã truy cập kèm khoá gia hạn
      g.initCodeClient({
        ...common,
        ux_mode: 'popup',
        callback: (r) => {
          if (r.error || !r.code) return reject(new Error(r.error || 'denied'));
          askServer('/token', { code: r.code }).then((d) => {
            if (!String(d.scope || '').split(' ').includes(SCOPE)) throw new Error('denied');
            key = d.key || null;
            setToken(d);
          }).then(resolve, reject);
        },
      }).requestCode();
      return;
    }
    g.initTokenClient({
      ...common,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error || 'denied'));
        if (!g.hasGrantedAllScopes(r, SCOPE)) return reject(new Error('denied'));
        setToken(r);
        resolve();
      },
    }).requestAccessToken({ prompt: firstTime ? 'consent' : '' });
  });
}

function setToken(r) {
  token = r.access_token;
  tokenExp = Date.now() + (Number(r.expires_in) || 3600) * 1000;
  remember();
}

// Gọi máy chủ gia hạn. Lỗi: 'offline' (mất mạng, máy chủ bận — thử lại sau được), 'auth' (phải đăng nhập lại)
async function askServer(path, body) {
  let res;
  try {
    res = await fetch(AUTH_SERVER + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch { throw new Error('offline'); }
  if (res.status === 401) throw new Error('auth');
  if (!res.ok) throw new Error('offline');
  return res.json();
}

// Mã truy cập hết hạn thì tự xin mã mới bằng khoá gia hạn, người dùng không phải làm gì.
// Nhiều nơi cùng cần một lúc thì chỉ xin một lần.
let renewing = null;
function renew() {
  const k = key;
  renewing ??= askServer('/refresh', { key: k })
    .then((d) => {
      if (key !== k) throw new Error('auth'); // vừa tắt đồng bộ trong lúc chờ
      setToken(d);
    })
    .catch((e) => { if (e.message === 'auth' && key === k) forget(); throw e; })
    .finally(() => { renewing = null; });
  return renewing;
}

/** Mã truy cập còn hạn (tự gia hạn nếu cần). Báo lỗi 'auth' nếu phải đăng nhập lại. */
export async function freshToken() {
  if (!tokenValid()) {
    if (!key) throw new Error('auth');
    await renew();
  }
  return token;
}

// Nhớ email tài khoản: để hiện trong Cài đặt, và để lần sau Google tự chọn đúng tài khoản
async function fetchEmail(again = false) {
  if ((email && !again) || !hasToken()) return;
  try {
    const r = await api(`${API}/about?fields=user(emailAddress)`);
    email = (await r.json()).user?.emailAddress || '';
    remember();
  } catch {}
}

export function signOut() {
  // Chỉ quên trên máy này. Không gọi revoke: lệnh đó gỡ quyền của cả tài khoản, làm các máy khác mất đồng bộ.
  forget();
  email = '';
  fileId = null;
  try { localStorage.removeItem(KEY); } catch {}
}

/** Gọi Google API bằng mã đăng nhập hiện tại (dùng chung cho live.js) */
export async function api(url, opts = {}) {
  const call = () => fetch(url, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
  if (!tokenValid() && key) await freshToken();
  let res = await call();
  if (res.status === 401 && key) { tokenExp = 0; await freshToken(); res = await call(); } // mã bị huỷ sớm: gia hạn rồi thử lại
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
  if (!tokenValid() || !fileId) return; // lúc thoát không kịp chờ gia hạn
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
