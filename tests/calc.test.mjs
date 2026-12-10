import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, formatNumber } from '../calc.js';

const vals = (text, fmt) => evaluate(text, fmt).lines.map((l) => l.value);
const one = (line, fmt) => vals(line, fmt)[0];

test('phép cơ bản', () => {
  assert.equal(one('12 + 30'), 42);
  assert.equal(one('10 - 4'), 6);
  assert.equal(one('6 * 7'), 42);
  assert.equal(one('6 x 7'), 42);
  assert.equal(one('6x7'), 42);
  assert.equal(one('6 × 7'), 42);
  assert.equal(one('20 : 4'), 5);
  assert.equal(one('20 / 4'), 5);
  assert.equal(one('20 ÷ 4'), 5);
  assert.equal(one('(5 + 3) * 2'), 16);
  assert.equal(one('2 + 3 * 4'), 14);
  assert.equal(one('-5 + 2'), -3);
  assert.equal(one('2^10'), 1024);
});

test('định dạng số VN', () => {
  assert.equal(one('1.000.000 : 4'), 250000);
  assert.equal(one('1,5 + 1'), 2.5);
  assert.equal(one('1.5 + 1'), 2.5);
  assert.equal(one('1.500,5'), 1500.5);
  assert.equal(formatNumber(1234567.5, 'vn'), '1.234.567,5');
  assert.equal(formatNumber(0.1 + 0.2, 'vn'), '0,3');
});

test('định dạng số US', () => {
  assert.equal(one('1,000,000 / 4', 'us'), 250000);
  assert.equal(one('1.5 + 1', 'us'), 2.5);
  assert.equal(formatNumber(1234567.5, 'us'), '1,234,567.5');
});

test('k, tr, %', () => {
  assert.equal(one('150k x 3'), 450000);
  assert.equal(one('3tr'), 3000000);
  assert.equal(one('500k - 10%'), 450000);
  assert.equal(one('200 + 10%'), 220);
  assert.equal(one('200 * 10%'), 20);
  assert.equal(one('5kg'), 5);
});

test('chữ xen kẽ', () => {
  assert.equal(one('Tiền điện 350.000'), 350000);
  assert.equal(one('Tiền điện: 350.000'), 350000);
  assert.equal(one('Tiền điện = 300 + 50'), 350);
  assert.equal(one('- Mua sữa 30k'), 30000);
  assert.equal(one('Giảm -50'), -50);
  assert.equal(one('5 người x 30k'), 150000);
  assert.equal(one('300 + phí ship 30'), 330);
  assert.equal(one('Ngày 5 tiền điện 300 + 50'), 350);
  assert.equal(one('Chào bạn, hôm nay thế nào?'), null);
  assert.equal(one('Max 5'), 5);
  assert.equal(one('5 + 3 ='), 8);
  assert.equal(one('300 +'), 300);
  assert.equal(one('(2 + 3'), 5);
  assert.equal(one('350.000đ'), 350000);
});

test('các ví dụ trong trang Hướng dẫn', () => {
  assert.equal(one('15 - 4'), 11);
  assert.equal(one('(5 + 3) x 2'), 16);
  assert.equal(one('200k + 8%'), 216000);
  assert.equal(one('200k x 8%'), 16000);
  assert.equal(one('5 người x 120k'), 600000);
  assert.equal(one('Phở 50k + trà đá 5k'), 55000);
  assert.deepEqual(vals('luong = 15tr\nluong x 12\nkq : 2'), [15e6, 180e6, 90e6]);
});

test('biến, kq, tổng, ghi chú', () => {
  const r = vals('a = 25.000\nb = a * 4\nkq + 1\n\nĐiện 100\nNước 50\nTổng\n# 999\n1 : 0');
  assert.deepEqual(r.slice(0, 4), [25000, 100000, 100001, null]);
  assert.equal(r[6], 150);
  assert.equal(r[7], null);
  assert.ok(Number.isNaN(r[8]));
  const { grand } = evaluate('1\n2\nTổng\n3');
  assert.equal(grand, 6);
});

test('các ví dụ trong hướng dẫn English (kiểu số 1,234.5)', () => {
  assert.equal(one('1,250.75', 'us'), 1250.75);
  assert.equal(one('15k', 'us'), 15000);
  assert.equal(one('250 - 10%', 'us'), 225);
  assert.equal(one('Rent: 1200', 'us'), 1200);
  assert.equal(one('5 people x 12', 'us'), 60);
  assert.equal(one('Coffee 4.5 + cake 3', 'us'), 7.5);
  assert.deepEqual(vals('salary = 4500\nsalary x 12\nans / 2', 'us'), [4500, 54000, 27000]);
  assert.equal(vals('Rent 1200\nElectricity 85\nInternet 45\nTotal', 'us')[3], 1330);
});

test('số đứng sau tháng/ngày/đợt... là nhãn, không tính', () => {
  assert.equal(one('Chi tiêu tháng 12'), null);
  assert.equal(one('Chi tieu thang 12'), null);
  assert.equal(one('Tháng 12: 5tr'), 5e6);
  assert.equal(one('Lương tháng 11 15tr'), 15e6);
  assert.equal(one('Đợt 1 500tr'), 5e8);
  assert.equal(one('ngày 10/12 ăn trưa 50k'), 50000);
  assert.equal(one('Tháng 12/2026 tiền nhà 3tr'), 3e6);
  assert.equal(one('Phòng 302 tiền điện 450k'), 450000);
  assert.equal(one('12 tháng x 5tr'), 60e6);     // số đứng trước chữ vẫn tính
  assert.equal(one('Ngày 5 tiền điện 300 + 50'), 350);
  assert.equal(one('Month 3 rent 1200', 'us'), 1200);
  assert.equal(one('Year 2026 bonus 2k', 'us'), 2000);
  const { grand } = evaluate('Chi tiêu tháng 12\n350000 Tiền điện\n120000 Tiền nước\nTổng');
  assert.equal(grand, 470000);
});

test('từ không dấu dễ nhầm vẫn tính số', () => {
  assert.equal(one('ban 5 cai x 20k'), 100000);
  assert.equal(one('tang 10 cai x 5k'), 50000);
});
