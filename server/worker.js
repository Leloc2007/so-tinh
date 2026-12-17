// Máy chủ nhỏ giúp Sổ Tính gia hạn đăng nhập Google mà người dùng không phải chạm lại mỗi giờ.
//
//   POST /token   { code } -> { access_token, expires_in, scope, key }   (ngay sau khi đăng nhập)
//   POST /refresh { key }  -> { access_token, expires_in, scope }        (khi mã 1 giờ hết hạn)
//
// - Không lưu gì cả: khoá gia hạn (refresh token) được mã hoá thành "key" rồi trả về cho máy người dùng giữ.
//   Chỉ máy chủ này giải mã được, vì khoá mã hoá tính từ GOOGLE_CLIENT_SECRET.
// - Ghi chú không đi qua đây: app gửi thẳng lên Google Drive.
// - Không ghi log mã đăng nhập.

const TOKEN_URL = 'https://oauth2.googleapis.com/token';

const enc = new TextEncoder();
const dec = new TextDecoder();
const toB64 = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function aesKey(secret) {
  const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('so-tinh'), info: enc.encode('refresh-token-v1') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

export async function seal(text, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), enc.encode(text)));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv); out.set(ct, 12);
  return toB64(out);
}

/** Giải mã; trả về null nếu key sai hoặc bị sửa */
export async function unseal(key, secret) {
  try {
    const raw = fromB64(key);
    return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, await aesKey(secret), raw.slice(12)));
  } catch {
    return null;
  }
}

async function google(env, params) {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params }),
  });
  let data = {};
  try { data = await res.json(); } catch {}
  return { ok: res.ok && !!data.access_token, data };
}

export default {
  async fetch(req, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN,
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    const reply = (status, body) => new Response(JSON.stringify(body), {
      status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });

    // Chỉ nhận yêu cầu từ trang Sổ Tính
    if (req.headers.get('Origin') !== env.ALLOWED_ORIGIN) return reply(403, { error: 'origin' });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return reply(405, { error: 'method' });
    if (!env.GOOGLE_CLIENT_SECRET) return reply(500, { error: 'not_configured' });

    let body;
    try { body = JSON.parse((await req.text()).slice(0, 8192)); } catch { return reply(400, { error: 'bad_request' }); }
    const arg = (k) => (typeof body?.[k] === 'string' && body[k] ? body[k] : null);

    // invalid_grant = đăng nhập hết hiệu lực, phải đăng nhập lại (401). Lỗi khác là tạm thời hoặc do cấu hình (502).
    const failed = (d) => (d.error === 'invalid_grant' ? reply(401, { error: 'invalid_grant' }) : reply(502, { error: d.error || 'google' }));

    const path = new URL(req.url).pathname;
    try {
      if (path === '/token') {
        const code = arg('code');
        if (!code) return reply(400, { error: 'bad_request' });
        const grant = { grant_type: 'authorization_code', code };
        // Mã lấy từ cửa sổ đăng nhập (popup) đổi bằng "postmessage"; tài liệu mới của Google ghi là địa chỉ trang
        let r = await google(env, { ...grant, redirect_uri: 'postmessage' });
        if (r.data.error === 'redirect_uri_mismatch') r = await google(env, { ...grant, redirect_uri: env.ALLOWED_ORIGIN });
        if (!r.ok) return failed(r.data);
        const { access_token, expires_in, scope, refresh_token } = r.data;
        const key = refresh_token ? await seal(refresh_token, env.GOOGLE_CLIENT_SECRET) : null;
        return reply(200, { access_token, expires_in, scope, key });
      }
      if (path === '/refresh') {
        const key = arg('key');
        if (!key) return reply(400, { error: 'bad_request' });
        const refresh_token = await unseal(key, env.GOOGLE_CLIENT_SECRET);
        if (!refresh_token) return reply(401, { error: 'invalid_grant' });
        const r = await google(env, { grant_type: 'refresh_token', refresh_token });
        if (!r.ok) return failed(r.data);
        const { access_token, expires_in, scope } = r.data;
        return reply(200, { access_token, expires_in, scope });
      }
    } catch {
      return reply(502, { error: 'google' });
    }
    return reply(404, { error: 'not_found' });
  },
};
