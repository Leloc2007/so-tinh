// Đăng nhập và tự gia hạn (drive.js), với Google và máy chủ gia hạn giả lập.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({
  load(url, ctx, next) {
    if (!url.endsWith('/config.js')) return next(url, ctx);
    return { format: 'module', shortCircuit: true, source: "export const GOOGLE_CLIENT_ID='1-x'; export const GOOGLE_API_KEY=''; export const AUTH_SERVER='https://auth.test';" };
  },
});

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
const saved = () => JSON.parse(store.get('sotinh.drive') || 'null');
let n = 0;
/** Mở lại app: nạp drive.js mới với dữ liệu đã nhớ */
async function boot(mem) {
  store.clear();
  if (mem) store.set('sotinh.drive', JSON.stringify(mem));
  return import('../drive.js?' + ++n);
}
const J = (d, status = 200) => new Response(JSON.stringify(d), { status });
const log = [];
function net(handler) {
  log.length = 0;
  globalThis.fetch = async (url, o = {}) => { log.push(url); return handler(url, o); };
}
const expired = { token: 'cu', exp: 1, email: 'a@b.c', key: 'K' };

test('đăng nhập một lần: nhớ khoá gia hạn và email', async () => {
  const d = await boot();
  globalThis.window = { google: { accounts: { oauth2: { initCodeClient: (c) => ({ requestCode: () => c.callback({ code: 'C' }) }) } } } };
  net((u) => (u.endsWith('/token') ? J({ access_token: 'a1', expires_in: 3600, scope: SCOPE, key: 'K' }) : J({ user: { emailAddress: 'a@b.c' } })));
  assert.equal(d.hasToken(), false);
  await d.signIn(true);
  assert.equal(saved().key, 'K');
  assert.equal(d.account(), 'a@b.c');
});

test('không tick quyền Drive thì báo denied', async () => {
  const d = await boot();
  globalThis.window = { google: { accounts: { oauth2: { initCodeClient: (c) => ({ requestCode: () => c.callback({ code: 'C' }) }) } } } };
  net(() => J({ access_token: 'a1', scope: 'openid', key: 'K' }));
  await assert.rejects(d.signIn(true), { message: 'denied' });
  assert.equal(d.hasToken(), false);
});

test('mở lại sau nhiều giờ: tự gia hạn, gọi cùng lúc chỉ xin một lần', async () => {
  const d = await boot(expired);
  assert.equal(d.hasToken(), true);
  net((u, o) => (u.endsWith('/refresh') ? J({ access_token: 'moi', expires_in: 3600 }) : J({ auth: o.headers.Authorization })));
  const rs = await Promise.all([1, 2, 3].map((i) => d.api('https://g.test/' + i).then((r) => r.json())));
  assert.deepEqual(rs.map((r) => r.auth), Array(3).fill('Bearer moi'));
  assert.equal(log.filter((u) => u.endsWith('/refresh')).length, 1);
  assert.equal(saved().key, 'K');
});

test('mất mạng hoặc máy chủ bận: giữ đăng nhập để thử lại', async () => {
  const d = await boot(expired);
  net(() => { throw new TypeError('mạng'); });
  await assert.rejects(d.api('https://g.test/'), { message: 'offline' });
  net(() => J({}, 502));
  await assert.rejects(d.api('https://g.test/'), { message: 'offline' });
  assert.equal(d.hasToken(), true);
});

test('người dùng đã gỡ quyền: hết đăng nhập, vẫn nhớ email', async () => {
  const d = await boot(expired);
  net(() => J({}, 401));
  await assert.rejects(d.api('https://g.test/'), { message: 'auth' });
  assert.equal(d.hasToken(), false);
  assert.equal(saved().email, 'a@b.c');
  assert.equal(saved().key, null);
});

test('mã bị huỷ trước giờ: gia hạn rồi thử lại một lần', async () => {
  const d = await boot({ ...expired, exp: Date.now() + 3e6 });
  net((u, o) => (u.endsWith('/refresh') ? J({ access_token: 'moi' }) : J({ ok: 1 }, o.headers.Authorization === 'Bearer moi' ? 200 : 401)));
  assert.equal((await d.api('https://g.test/')).status, 200);
  assert.equal(log.length, 3);
});

test('tắt đồng bộ trong lúc đang gia hạn: không đăng nhập lại ngầm', async () => {
  const d = await boot(expired);
  net(async () => { await new Promise((r) => setTimeout(r, 20)); return J({ access_token: 'moi' }); });
  const p = d.freshToken();
  d.signOut();
  await assert.rejects(p);
  assert.equal(d.hasToken(), false);
  assert.equal(saved(), null);
});
