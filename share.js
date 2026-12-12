// Chia sẻ một ghi chú giữa người dùng với nhau, không cần máy chủ.
// - Link: ghi chú được nén và gắn vào cuối đường link (#s=...). Người nhận mở link
//   là app hỏi "Thêm vào Sổ Tính?". Nội dung nằm trong link, không gửi lên đâu cả.
// - File: file .txt cùng định dạng với file sao lưu, đánh dấu share = true.
// - Quyền: ro = chỉ đọc (người nhận chỉ xem, muốn sửa phải tạo bản sao), không có ro = chỉnh sửa.
//   Đây là khoá tiện dụng trong app, không phải bảo mật: ai rành kỹ thuật vẫn gỡ được.

import { makeBackup } from './backup.js';

export const SHARE_PREFIX = '#s=';
/** Link dài hơn mức này thì khuyên gửi file (Zalo, Messenger có thể cắt link quá dài) */
export const MAX_LINK = 6000;

function toB64url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function pipe(bytes, stream) {
  const res = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}
const canZip = () => typeof CompressionStream === 'function';

/** Ghi chú → chuỗi gắn vào link. 'z' = đã nén, 'j' = không nén (máy cũ). */
export async function encodeNote({ name = '', text = '', ro = false }) {
  const data = { v: 1, n: name || '', t: text };
  if (ro) data.r = 1; // người nhận chỉ được xem
  const json = new TextEncoder().encode(JSON.stringify(data));
  if (canZip()) {
    try { return 'z' + toB64url(await pipe(json, new CompressionStream('deflate-raw'))); } catch { /* dùng bản không nén */ }
  }
  return 'j' + toB64url(json);
}

/** Chuỗi trong link → { name, text }. Báo lỗi nếu link hỏng. */
export async function decodeNote(code) {
  const kind = code[0];
  let bytes = fromB64url(code.slice(1));
  if (kind === 'z') {
    if (typeof DecompressionStream !== 'function') throw new Error('old-browser');
    bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
  } else if (kind !== 'j') throw new Error('bad-link');
  const data = JSON.parse(new TextDecoder().decode(bytes));
  if (!data || typeof data.t !== 'string') throw new Error('bad-link');
  return { name: typeof data.n === 'string' ? data.n.slice(0, 60) : '', text: data.t, ro: data.r === 1 };
}

/** Tạo link chia sẻ trên trang app hiện tại */
export async function shareLink(note, base) {
  return base + SHARE_PREFIX + (await encodeNote(note));
}

/** Đọc mã chia sẻ trong phần # của địa chỉ; không có thì trả về null */
export function codeFromHash(hash) {
  return hash && hash.startsWith(SHARE_PREFIX) ? hash.slice(SHARE_PREFIX.length) : null;
}

/** Nội dung file chia sẻ một ghi chú (đọc được bằng nút Khôi phục / Mở file) */
export function shareFileContent(note, now = Date.now()) {
  const b = makeBackup({ notes: [{ id: 'shared', text: note.text, name: note.name || '', updated: now, ro: !!note.ro }], deleted: [] }, now);
  b.share = true;
  return JSON.stringify(b, null, 1);
}

/** Tên file an toàn từ tên ghi chú */
export function shareFileName(title) {
  const base = (title || 'ghi-chu').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 _-]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 40) || 'ghi-chu';
  return `SoTinh-${base}.txt`;
}
