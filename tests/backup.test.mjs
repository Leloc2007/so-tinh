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
