import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { seal, unseal } from '../server/worker.js';

const ORIGIN = 'https://leloc2007.github.io';
const env = { GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'bi-mat', ALLOWED_ORIGIN: ORIGIN };
const post = (path, body, origin = ORIGIN, e = env) => worker.fetch(new Request('https://auth.test' + path, {
  method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}), e);

function fakeGoogle(t, ...answers) {
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    calls.push(Object.fromEntries(o.body));
    const [status, data] = answers.shift();
    return new Response(JSON.stringify(data), { status });
  };
  t.after(() => { globalThis.fetch = real; });
  return calls;
}

test('khoá gia hạn: mã hoá rồi giải mã đúng, sai bí mật hoặc bị sửa thì không mở được', async () => {
  const k = await seal('1//refresh', 'bi-mat');
  assert.ok(!k.includes('refresh'));
  assert.equal(await unseal(k, 'bi-mat'), '1//refresh');
  assert.equal(await unseal(k, 'khac'), null);
  assert.equal(await unseal((k[0] === 'A' ? 'B' : 'A') + k.slice(1), 'bi-mat'), null);
  assert.equal(await unseal('!!', 'bi-mat'), null);
});

test('đăng nhập rồi gia hạn: không để lộ refresh token', async (t) => {
  const calls = fakeGoogle(t,
    [200, { access_token: 'a1', expires_in: 3599, scope: 's', refresh_token: 'r1' }],
    [200, { access_token: 'a2', expires_in: 3599, scope: 's' }]);
  const res = await post('/token', { code: 'c' });
  const d = await res.json();
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.equal(d.access_token, 'a1');
  assert.ok(!JSON.stringify(d).includes('r1"') && !('refresh_token' in d));
  const d2 = await (await post('/refresh', { key: d.key })).json();
  assert.equal(d2.access_token, 'a2');
  assert.equal(calls[1].refresh_token, 'r1');
  assert.equal(calls[1].client_secret, 'bi-mat');
});

test('redirect_uri không khớp thì thử địa chỉ trang', async (t) => {
  const calls = fakeGoogle(t, [400, { error: 'redirect_uri_mismatch' }], [200, { access_token: 'a', refresh_token: 'r' }]);
  assert.equal((await post('/token', { code: 'c' })).status, 200);
  assert.deepEqual(calls.map((c) => c.redirect_uri), ['postmessage', ORIGIN]);
});

test('bị gỡ quyền: 401; lỗi tạm thời: 502', async (t) => {
  const key = await seal('r', env.GOOGLE_CLIENT_SECRET);
  fakeGoogle(t, [400, { error: 'invalid_grant' }], [503, {}]);
  assert.equal((await post('/refresh', { key })).status, 401);
  assert.equal((await post('/refresh', { key })).status, 502);
  assert.equal((await post('/refresh', { key: 'hong' })).status, 401);
});

test('từ chối trang lạ, dữ liệu sai, thiếu bí mật', async () => {
  assert.equal((await post('/token', { code: 'c' }, 'https://evil.test')).status, 403);
  assert.equal((await post('/token', {})).status, 400);
  assert.equal((await post('/token', { code: { a: 1 } })).status, 400);
  assert.equal((await post('/x', {})).status, 404);
  assert.equal((await post('/token', { code: 'c' }, ORIGIN, { ...env, GOOGLE_CLIENT_SECRET: '' })).status, 500);
  const pre = await worker.fetch(new Request('https://auth.test/token', { method: 'OPTIONS', headers: { Origin: ORIGIN } }), env);
  assert.equal(pre.status, 204);
});
