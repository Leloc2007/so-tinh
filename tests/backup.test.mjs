import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, parseBackup, mergeBackup, backupFileName } from '../backup.js';

const note = (id, text, updated, name) => ({ id, text, updated, ...(name ? { name } : {}) });

test('sao lưu rồi đọc lại được đúng ghi chú', () => {
  const state = { notes: [note('a', '1 + 2', 100, 'Chợ'), note('b', '5k', 200)], settings: { lang: 'vi' } };
  const file = JSON.stringify(makeBackup(state, 999));
  const b = parseBackup(file);
  assert.equal(b.exportedAt, 999);
  assert.deepEqual(b.notes, [note('a', '1 + 2', 100, 'Chợ'), note('b', '5k', 200)]);
  assert.ok(!file.includes('settings')); // không mang cài đặt máy này sang máy khác
});

test('file không phải sao lưu Sổ Tính thì báo lỗi', () => {
  assert.throws(() => parseBackup('hello'), /not-json/);
  assert.throws(() => parseBackup('{"a":1}'), /not-backup/);
  assert.throws(() => parseBackup('{"app":"khac","notes":[]}'), /not-backup/);
});

test('khôi phục gộp: thêm mới, lấy bản mới hơn, không xoá gì', () => {
  const state = { notes: [note('a', 'cũ', 100), note('b', 'máy mới hơn', 500), note('c', 'chỉ có trên máy', 50)] };
  const backup = { notes: [note('a', 'mới', 300, 'Tên'), note('b', 'bản sao lưu cũ', 400), note('d', 'chỉ có trong sao lưu', 10)] };
  const r = mergeBackup(state, backup);
  assert.deepEqual(r, { added: 1, updated: 1, same: 1 });
  const byId = Object.fromEntries(state.notes.map((n) => [n.id, n]));
  assert.equal(byId.a.text, 'mới');
  assert.equal(byId.a.name, 'Tên');
  assert.equal(byId.b.text, 'máy mới hơn');
  assert.equal(byId.c.text, 'chỉ có trên máy');
  assert.equal(byId.d.text, 'chỉ có trong sao lưu');
  assert.equal(state.notes.length, 4);
});

test('khôi phục cùng một file hai lần không tạo bản trùng', () => {
  const state = { notes: [note('a', 'x', 1)] };
  const backup = parseBackup(JSON.stringify(makeBackup({ notes: [note('a', 'x', 1), note('b', 'y', 2)] })));
  mergeBackup(state, backup);
  const r2 = mergeBackup(state, backup);
  assert.deepEqual(r2, { added: 0, updated: 0, same: 2 });
  assert.equal(state.notes.length, 2);
});

test('tên file theo ngày', () => {
  assert.equal(backupFileName(new Date('2026-12-10T05:00:00Z')), 'SoTinh-saoluu-2026-12-10.json');
});

import { mergeSync, sameContent } from '../backup.js';
const T = Date.now() - 1e6; // mốc thời gian gần đây

test('đồng bộ 2 chiều: hai máy sửa khác nhau đều giữ lại', () => {
  const phone = { notes: [note('a', 'điện thoại sửa', 300), note('p', 'chỉ trên điện thoại', 100)] };
  const cloud = { notes: [note('a', 'máy tính sửa trước', 200), note('c', 'chỉ trên mây', 150)] };
  const changed = mergeSync(phone, cloud);
  assert.equal(changed, true);
  const byId = Object.fromEntries(phone.notes.map((n) => [n.id, n.text]));
  assert.deepEqual(byId, { a: 'điện thoại sửa', p: 'chỉ trên điện thoại', c: 'chỉ trên mây' });
});

test('ghi chú đã xoá không bị đồng bộ sống lại', () => {
  const phone = { notes: [note('b', 'giữ', 100)], deleted: [{ id: 'a', at: T + 500 }] };
  const cloud = { notes: [note('a', 'đã xoá trên điện thoại', T + 400), note('b', 'giữ', 100)] };
  mergeSync(phone, cloud);
  assert.deepEqual(phone.notes.map((n) => n.id), ['b']);
  // máy khác nhận danh sách xoá và cũng xoá theo
  const laptop = { notes: [note('a', 'đã xoá trên điện thoại', T + 400), note('b', 'giữ', 100)] };
  mergeSync(laptop, makeBackup(phone));
  assert.deepEqual(laptop.notes.map((n) => n.id), ['b']);
});

test('sửa ghi chú sau khi máy khác xoá thì ghi chú được giữ', () => {
  const phone = { notes: [note('a', 'sửa lại sau khi xoá', T + 900)] };
  const cloud = { notes: [], deleted: [{ id: 'a', at: T + 500 }] };
  mergeSync(phone, cloud);
  assert.equal(phone.notes.length, 1);
});

test('đồng bộ 2 lần liên tiếp: lần 2 không đổi gì', () => {
  const a = { notes: [note('x', '1', 1)] };
  const cloud = { notes: [note('y', '2', 2)] };
  mergeSync(a, cloud);
  assert.equal(mergeSync(a, makeBackup(a)), false);
  assert.ok(sameContent(makeBackup(a), makeBackup(a)));
});

test('giữ vị trí cuộn của máy này khi đồng bộ', () => {
  const a = { notes: [{ ...note('x', 'cũ', 1), scroll: 120, caret: 3 }] };
  mergeSync(a, { notes: [note('x', 'mới', 5)] });
  assert.equal(a.notes[0].text, 'mới');
  assert.equal(a.notes[0].scroll, 120);
});

test('danh sách đã xoá quá 90 ngày được dọn bớt', () => {
  const a = { notes: [], deleted: [{ id: 'cu', at: Date.now() - 100 * 864e5 }, { id: 'moi', at: Date.now() }] };
  mergeSync(a, { notes: [] });
  assert.deepEqual(a.deleted.map((d) => d.id), ['moi']);
});

import { isEmptyNote } from '../backup.js';

test('ghi chú trống không vào bản sao lưu / đồng bộ', () => {
  const s = { notes: [note('a', 'có chữ', 1), note('b', '  \n ', 2), { ...note('c', '', 3), name: 'Có tên' }], currentId: 'a' };
  assert.deepEqual(makeBackup(s).notes.map((n) => n.id), ['a', 'c']);
  assert.equal(isEmptyNote(note('x', '\n\n', 1)), true);
});

test('đồng bộ bỏ ghi chú trống, trừ ghi chú đang mở', () => {
  const s = { notes: [note('a', 'x', 1), note('cur', '', 5)], currentId: 'cur' };
  mergeSync(s, { notes: [note('old', '', 2)] });
  assert.deepEqual(s.notes.map((n) => n.id).sort(), ['a', 'cur']);
});

test('ghi chú chỉ đọc giữ nguyên khi sao lưu và đồng bộ', async () => {
  const { makeBackup, mergeSync, mergeBackup } = await import('../backup.js');
  const st = { currentId: 'x', notes: [{ id: 'x', text: '1', updated: 1 }, { id: 'r', text: '2', updated: 1, ro: true }], deleted: [] };
  const bk = makeBackup(st);
  assert.equal(bk.notes.find((n) => n.id === 'r').ro, true);
  assert.equal('ro' in bk.notes.find((n) => n.id === 'x'), false);
  const other = { currentId: 'y', notes: [{ id: 'y', text: '3', updated: 1 }], deleted: [] };
  mergeSync(other, bk);
  assert.equal(other.notes.find((n) => n.id === 'r').ro, true);
  const third = { currentId: 'z', notes: [{ id: 'z', text: '4', updated: 1 }] };
  mergeBackup(third, bk);
  assert.equal(third.notes.find((n) => n.id === 'r').ro, true);
});
