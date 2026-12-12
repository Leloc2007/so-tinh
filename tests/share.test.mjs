import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeNote, decodeNote, shareLink, codeFromHash, shareFileContent, shareFileName } from '../share.js';
import { parseBackup } from '../backup.js';

const note = { name: 'Jon fee', text: '- 53180\n8500 Deposit\n4500 Fiber+Niteworks+Aloe\nTiền điện 350k 🎉' };

test('link: mã hoá rồi giải mã ra đúng ghi chú (có tiếng Việt, emoji)', async () => {
  const code = await encodeNote(note);
  assert.equal(code[0], 'z');
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  assert.deepEqual(await decodeNote(code), { ...note, ro: false });
});

test('link: đọc được bản không nén', async () => {
  const raw = 'j' + Buffer.from(JSON.stringify({ v: 1, n: 'a', t: '1+1' })).toString('base64url');
  assert.deepEqual(await decodeNote(raw), { name: 'a', text: '1+1', ro: false });
});

test('link: gắn đúng địa chỉ và đọc lại từ #', async () => {
  const link = await shareLink(note, 'https://leloc2007.github.io/so-tinh/');
  const hash = link.slice(link.indexOf('#'));
  assert.ok(link.startsWith('https://leloc2007.github.io/so-tinh/#s='));
  assert.deepEqual(await decodeNote(codeFromHash(hash)), { ...note, ro: false });
  assert.equal(codeFromHash('#abc'), null);
  assert.equal(codeFromHash(''), null);
});

test('link hỏng thì báo lỗi', async () => {
  await assert.rejects(decodeNote('zAAAA'));
  await assert.rejects(decodeNote('x123'));
});

test('file chia sẻ: là bản sao lưu 1 ghi chú, đánh dấu share', () => {
  const b = parseBackup(shareFileContent(note));
  assert.equal(b.notes.length, 1);
  assert.equal(b.notes[0].text, note.text);
  assert.equal(b.notes[0].name, 'Jon fee');
  assert.equal(b.share, true);
});

test('tên file bỏ dấu', () => {
  assert.equal(shareFileName('Phí tháng 12 / Đợt 1'), 'SoTinh-Phi-thang-12-Dot-1.txt');
  assert.equal(shareFileName(''), 'SoTinh-ghi-chu.txt');
});

test('quyền chỉ đọc đi theo link và file', async () => {
  assert.equal((await decodeNote(await encodeNote({ ...note, ro: true }))).ro, true);
  const b = parseBackup(shareFileContent({ ...note, ro: true }));
  assert.equal(b.notes[0].ro, true);
  assert.equal(parseBackup(shareFileContent(note)).notes[0].ro, undefined);
});
