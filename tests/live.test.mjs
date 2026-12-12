import test from 'node:test';
import assert from 'node:assert/strict';
import { merge3 } from '../merge3.js';
import { syncNote, createLive, invite, fileIdFromHash, liveLink, liveFileName } from '../live.js';
import { makeBackup, mergeSync, mergeBackup } from '../backup.js';

// ---------- Gộp 3 bản ----------
test('merge3: chỉ một bên sửa thì lấy bên đó', () => {
  const base = 'a\nb\nc';
  assert.equal(merge3(base, base, 'a\nB\nc'), 'a\nB\nc');
  assert.equal(merge3(base, 'a\nb\nc\nd', base), 'a\nb\nc\nd');
});

test('merge3: hai bên sửa hai dòng khác nhau thì giữ cả hai', () => {
  const base = 'Tiền điện 350k\nTiền nước 120k\nTiền nhà 3tr\nTổng';
  const mine = 'Tiền điện 400k\nTiền nước 120k\nTiền nhà 3tr\nTổng';
  const theirs = 'Tiền điện 350k\nTiền nước 120k\nTiền nhà 3tr\nTiền mạng 200k\nTổng';
  assert.equal(merge3(base, mine, theirs), 'Tiền điện 400k\nTiền nước 120k\nTiền nhà 3tr\nTiền mạng 200k\nTổng');
});

test('merge3: hai bên thêm dòng ở cuối thì giữ cả hai', () => {
  assert.equal(merge3('a', 'a\nme', 'a\nyou'), 'a\nyou\nme');
});

test('merge3: hai bên sửa cùng một dòng khác nhau thì không mất chữ của ai', () => {
  const r = merge3('x\n100\ny', 'x\n150\ny', 'x\n200\ny');
  assert.equal(r, 'x\n200\n150\ny');
});

test('merge3: xoá dòng ở một bên, sửa dòng khác ở bên kia', () => {
  assert.equal(merge3('a\nb\nc\nd', 'a\nc\nd', 'a\nb\nc\nD'), 'a\nc\nD');
});

test('merge3: hai bên sửa giống hệt nhau', () => {
  assert.equal(merge3('a\nb', 'a\nB', 'a\nB'), 'a\nB');
});

// ---------- Google Drive giả lập trong bộ nhớ ----------
function fakeDrive() {
  const files = new Map(); // id -> { body, version, perms: Map(email -> role) }
  let nextId = 1;
  const who = { email: 'owner@gmail.com' }; // người đang gọi API
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    const u = new URL(url);
    const method = opts.method || 'GET';
    calls.push(method + ' ' + u.pathname);
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
    if (method === 'POST' && u.pathname === '/upload/drive/v3/files') {
      const body = opts.body.split('\r\n\r\n')[2].split('\r\n--')[0];
      const id = 'file' + String(nextId++).padStart(12, '0');
      files.set(id, { body, version: 1, owner: who.email, perms: new Map() });
      return json({ id, version: '1' });
    }
    const m = u.pathname.match(/\/files\/([^/]+)(\/permissions)?$/);
    const f = m && files.get(m[1]);
    const role = f && (f.owner === who.email ? 'owner' : f.perms.get(who.email));
    if (!f || !role) return json({ error: 'not found' }, 404);
    if (m[2]) { // thêm quyền
      if (role !== 'owner') return json({}, 403);
      const p = JSON.parse(opts.body);
      if (!p.emailAddress.includes('@')) return json({}, 400);
      f.perms.set(p.emailAddress, p.role);
      f.version++;
      return json({ id: 'perm' });
    }
    if (method === 'PATCH') {
      if (role === 'reader') return json({}, 403);
      f.body = opts.body; f.version++;
      return json({ version: String(f.version) });
    }
    if (u.searchParams.get('alt') === 'media') return new Response(f.body);
    return json({ version: String(f.version), trashed: false, capabilities: { canEdit: role !== 'reader' } });
  };
  return { files, who, calls };
}

const as = (d, email, fn) => async () => { d.who.email = email; return fn(); };

test('sửa chung: chủ tạo, mời, người nhận mở và hai bên thấy thay đổi của nhau', async () => {
  const d = fakeDrive();
  const A = { id: 'a', name: 'Chợ', text: 'Rau 20k\nThịt 100k\nTổng', updated: 1 };
  const id = await createLive(A, 'Chợ');
  assert.equal(A.live.role, 'owner');
  await invite(id, 'ban@gmail.com', 'writer');

  // Người nhận mở lần đầu
  const B = { id: 'b', text: '', updated: 1, live: { fileId: id, role: 'writer' } };
  await as(d, 'ban@gmail.com', () => syncNote(B))();
  assert.equal(B.text, A.text);
  assert.equal(B.name, 'Chợ');
  assert.equal(B.live.role, 'writer');
  assert.ok(!B.ro);

  // Cùng lúc: chủ sửa dòng 1, người nhận thêm một dòng
  A.text = 'Rau 25k\nThịt 100k\nTổng';
  B.text = 'Rau 20k\nThịt 100k\nCá 80k\nTổng';
  await as(d, 'owner@gmail.com', () => syncNote(A))();
  await as(d, 'ban@gmail.com', () => syncNote(B))();
  await as(d, 'owner@gmail.com', () => syncNote(A))();
  const want = 'Rau 25k\nThịt 100k\nCá 80k\nTổng';
  assert.equal(A.text, want);
  assert.equal(B.text, want);

  // Không ai sửa: không gửi gì lên nữa
  const before = d.files.get(id).version;
  await as(d, 'ban@gmail.com', () => syncNote(B))();
  await as(d, 'owner@gmail.com', () => syncNote(A))();
  assert.equal(d.files.get(id).version, before);
});

test('sửa chung: người chỉ xem không sửa được, luôn theo bản của chủ', async () => {
  const d = fakeDrive();
  const A = { id: 'a', text: '1 + 1', updated: 1 };
  const id = await createLive(A, 'x');
  await invite(id, 'xem@gmail.com', 'reader');
  const B = { id: 'b', text: '', updated: 1, live: { fileId: id, role: 'writer' } };
  await as(d, 'xem@gmail.com', () => syncNote(B))();
  assert.equal(B.live.role, 'reader');
  assert.equal(B.ro, true);
  B.text = 'sửa lén'; // giả sử sửa được trên máy
  A.text = '2 + 2';
  await as(d, 'owner@gmail.com', () => syncNote(A))();
  await as(d, 'xem@gmail.com', () => syncNote(B))();
  assert.equal(B.text, '2 + 2');
});

test('sửa chung: gõ thêm trong lúc đang chờ mạng thì không mất', async () => {
  const d = fakeDrive();
  const A = { id: 'a', text: 'a\nb', updated: 1 };
  const id = await createLive(A, 'x');
  await invite(id, 'b@gmail.com', 'writer');
  const B = { id: 'b', text: '', updated: 1, live: { fileId: id, role: 'writer' } };
  await as(d, 'b@gmail.com', () => syncNote(B))();
  B.text = 'a\nb\nc';
  await as(d, 'b@gmail.com', () => syncNote(B))();
  // Chủ đang đồng bộ thì gõ thêm dòng "z"
  d.who.email = 'owner@gmail.com';
  const realFetch = globalThis.fetch;
  let typed = false;
  globalThis.fetch = async (...args) => {
    if (!typed) { typed = true; A.text = 'a\nb\nz'; }
    return realFetch(...args);
  };
  const r = await syncNote(A);
  globalThis.fetch = realFetch;
  assert.equal(r.changed, true);
  assert.equal(A.text, 'a\nb\nc\nz');
  await syncNote(A); // phần gõ thêm được gửi lên ở lần sau
  await as(d, 'b@gmail.com', () => syncNote(B))();
  assert.equal(B.text, 'a\nb\nc\nz');
});

test('sửa chung: người chưa được mời thì báo no-access', async () => {
  const d = fakeDrive();
  const A = { id: 'a', text: 'a', updated: 1 };
  const id = await createLive(A, 'x');
  const B = { id: 'b', text: '', updated: 1, live: { fileId: id, role: 'writer' } };
  await assert.rejects(as(d, 'la@gmail.com', () => syncNote(B))(), /no-access/);
});

test('link sửa chung: tạo và đọc lại mã file', () => {
  const link = liveLink('1AbC_def-GHIjkl', 'https://leloc2007.github.io/so-tinh/');
  assert.equal(link, 'https://leloc2007.github.io/so-tinh/#c=1AbC_def-GHIjkl');
  assert.equal(fileIdFromHash(link.slice(link.indexOf('#'))), '1AbC_def-GHIjkl');
  assert.equal(fileIdFromHash('#c=<script>'), null);
  assert.equal(fileIdFromHash('#s=abc'), null);
  assert.equal(liveFileName('Tiền chợ tháng 12'), 'SoTinh-chung-Tien-cho-thang-12.json');
});

// ---------- Sao lưu / đồng bộ riêng giữ thông tin sửa chung ----------
test('sao lưu và đồng bộ riêng giữ mã file sửa chung', () => {
  const live = { fileId: 'f1', role: 'owner', base: 'x', baseName: '', ver: '3', at: 5 };
  const state = { notes: [{ id: 'n', text: 'x', updated: 10, live }] };
  const b = makeBackup(state);
  assert.deepEqual(b.notes[0].live, { fileId: 'f1', role: 'owner' });

  // Máy khác của mình không đổi chữ: giữ bản chung lần trước
  const s1 = { notes: [{ id: 'n', text: 'x', updated: 10, live: { ...live } }] };
  mergeSync(s1, b);
  assert.equal(s1.notes[0].live.base, 'x');

  // Bản trên Drive riêng mới hơn và khác chữ: bỏ bản chung cũ để lần sau lấy theo file chung
  const s2 = { notes: [{ id: 'n', text: 'old', updated: 1, live: { ...live, base: 'old' } }] };
  mergeSync(s2, b);
  assert.equal(s2.notes[0].text, 'x');
  assert.deepEqual(s2.notes[0].live, { fileId: 'f1', role: 'owner' });

  // Khôi phục từ file vào máy chưa có ghi chú
  const s3 = { notes: [] };
  mergeBackup(s3, { notes: b.notes });
  assert.deepEqual(s3.notes[0].live, { fileId: 'f1', role: 'owner' });
});
