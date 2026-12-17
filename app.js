import { evaluate, formatNumber, FORMATS, LABEL_WORDS } from './calc.js';
import { t, applyLang, getLang } from './i18n.js';
import { loadState, saveState, requestPersist, storageWorks } from './storage.js';
import { makeBackup, backupFileName, parseBackup, mergeBackup, isEmptyNote } from './backup.js';
import { shareLink, decodeNote, codeFromHash, shareFileContent, shareFileName, MAX_LINK } from './share.js';
import * as drive from './drive.js';
import * as live from './live.js';

// "__BUILD__" được GitHub Actions thay bằng mã commit khi đưa lên web.
const BUILD = '__BUILD__';

// Ngôn ngữ của máy: tiếng Việt nếu máy đặt tiếng Việt, còn lại tiếng Anh
function deviceLang() {
  const list = navigator.languages?.length ? navigator.languages : [navigator.language || 'en'];
  return list.some((l) => l.toLowerCase().startsWith('vi')) ? 'vi' : 'en';
}
// settings.lang: 'auto' (theo máy, mặc định) | 'vi' | 'en'
const langPref = () => (state?.settings.lang === 'vi' || state?.settings.lang === 'en' ? state.settings.lang : 'auto');
const wantedLang = () => (langPref() === 'auto' ? deviceLang() : langPref());

const WELCOME = `Chào mừng đến Sổ Tính
Mỗi dòng là một phép tính, kết quả hiện bên phải

12 + 30
150.000 x 3
1.000.000 : 4
(5 + 3) * 2

Viết chữ xen kẽ thoải mái
Tiền điện 350.000
Tiền nước 120k
Tiền nhà 3tr
Tổng

Giảm giá: 500k - 10%
a = 25.000
b = a * 4
kq + 1

# Dòng bắt đầu bằng # là ghi chú, không tính
# Chạm vào kết quả để chép`;

const WELCOME_EN = `Welcome to Sổ Tính
Each line is a calculation, the result shows on the right

12 + 30
150 x 3
1000 / 4
(5 + 3) * 2

Mix in words freely
- 53180 Opening balance
8500 Deposit
3540 Nov fee
200 Party
Total

Discount: 500 - 10%
a = 25
b = a * 4
ans + 1

# Lines starting with # are comments
# Tap a result to copy it`;
const welcome = () => (wantedLang() === 'en' ? WELCOME_EN : WELCOME);

const $ = (s) => document.querySelector(s);
const editor = $('#editor');
const mirror = $('#mirror');
const results = $('#results');
const sheet = $('#sheet');
const scroller = $('#scroller');

// ---------- Lưu trữ ----------
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const newNote = (text = '') => ({ id: uid(), text, updated: Date.now() });

// Dữ liệu lưu ở cả localStorage và IndexedDB (xem storage.js); mở app lấy bản mới nhất.
let state = await loadState();
// Lần đầu mở app (chưa có dữ liệu): tạo ghi chú ví dụ và mở trang Hướng dẫn.
// Các lần sau: mở lại đúng ghi chú, vị trí cuộn và con trỏ lần trước.
const firstRun = !state;
if (state) {
  state.settings ??= {};
  // Giá trị lạ (dữ liệu cũ, hỏng) thì quay về mặc định để app không lỗi
  if (!FORMATS[state.settings.format]) state.settings.format = wantedLang() === 'en' ? 'us' : 'vn';
  state.notes = state.notes.filter((n) => n && typeof n.text === 'string' && n.id);
  // Ghi chú trống không giữ lại: mở app thì bỏ đi, quay về ghi chú gần nhất
  state.notes = state.notes.filter((n) => !isEmptyNote(n));
  if (!state.notes.length) state.notes.push(newNote());
  if (!state.notes.some((n) => n.id === state.currentId)) {
    state.currentId = [...state.notes].sort((x, y) => y.updated - x.updated)[0].id;
  }
} else {
  state = { notes: [], settings: { format: 'vn', lang: 'auto' } };
  state.settings.format = wantedLang() === 'en' ? 'us' : 'vn';
  const first = newNote(welcome());
  state.notes.push(first);
  state.currentId = first.id;
}

let saveTimer;
function save(now = false) {
  clearTimeout(saveTimer);
  if (now) return writeNow();
  saveTimer = setTimeout(writeNow, 250);
  return true;
}
let saveFailed = false;
function writeNow() {
  clearTimeout(saveTimer);
  const ok = saveState(state);
  // App tự lưu nên chỉ báo khi lưu hỏng (báo một lần, không lặp theo từng phím gõ)
  if (!ok && !saveFailed) toast(t('Không lưu được: bộ nhớ trình duyệt đầy hoặc bị chặn'), null, 'warn');
  saveFailed = !ok;
  return ok;
}
const current = () => state.notes.find((n) => n.id === state.currentId);
const fmt = () => state.settings.format;

function noteTitle(n) {
  if (n.name && n.name.trim()) return n.name.trim();
  const line = n.text.split('\n').find((l) => l.trim()) || '';
  return line.replace(/^\s*(#|\/\/)\s*/, '').trim().slice(0, 60) || t('Ghi chú trống');
}

// ---------- Tô màu chữ ----------
const TOKEN = /(\d[\d.,]*(?:\s?(?:k|tr)(?![\p{L}\p{M}\p{N}_]))?%?)|([+\-−–*×·/÷:^%()=])|([\p{L}_][\p{L}\p{M}\p{N}_]*)|(\s+|.)/giu;
const TOTAL_RE = /^\s*(tổng cộng|tong cong|tổng|tong|total|sum)\s*[:=]?\s*$/iu;
const ASSIGN_RE = /^\s*([\p{L}_][\p{L}\p{M}\p{N}_]*)\s*=/u;
const esc = (t) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function colorize(line, vars) {
  if (!line) return '​';
  if (/^\s*(#|\/\/)/.test(line)) return `<span class="t-cmt">${esc(line)}</span>`;
  if (TOTAL_RE.test(line)) return `<span class="t-total">${esc(line)}</span>`;
  let out = '';
  // lab: 1 = vừa gặp chữ nhãn (tháng, ngày...), 2 = đang ở trong số của nhãn (12/2026)
  let lab = 0;
  for (const m of line.matchAll(TOKEN)) {
    const [t, num, op, word] = m;
    if (num) {
      out += `<span class="${lab ? 't-word' : 't-num'}">${esc(num)}</span>`;
      lab = lab ? 2 : 0;
    } else if (op) {
      const inLabel = lab === 2 && '/-'.includes(op);
      out += `<span class="${inLabel ? 't-word' : 't-op'}">${esc(op)}</span>`;
      if (!inLabel) lab = 0;
    } else if (word) {
      const w = word.toLowerCase();
      if (w === 'x') out += `<span class="t-op">${esc(word)}</span>`;
      else out += `<span class="${vars.has(w) || w === 'kq' || w === 'ans' ? 't-var' : 't-word'}">${esc(word)}</span>`;
      lab = LABEL_WORDS.has(w) ? 1 : 0;
    } else {
      out += esc(t);
      if (!(lab === 1 && /^[ \t]+$/.test(t))) lab = 0;
    }
  }
  return out;
}

// ---------- Vẽ trang ----------
let lastLines = [];
let rowTops = [];
const rowsEl = $('#rows');
const hl = $('#hl');
const lineH = () => parseFloat(getComputedStyle(sheet).getPropertyValue('--lh')) || 36;

function render() {
  const text = editor.value;
  const { lines, grand } = evaluate(text, fmt());
  lastLines = lines;
  const src = text.split('\n');

  // Cột số thứ tự: rộng theo số dòng
  const digits = String(src.length).length;
  sheet.style.setProperty('--gutw', (18 + digits * 12) + 'px');

  // 1. Tạo nhãn kết quả và đo độ rộng để chừa cột bên phải
  results.textContent = '';
  const els = [];
  let maxW = 0;
  lines.forEach((l, i) => {
    if (l.value === null) return;
    const b = document.createElement('button');
    b.className = 'res' + (l.kind === 'total' ? ' total' : '') + (l.kind === 'error' ? ' error' : '');
    b.textContent = l.kind === 'error' ? t('lỗi') : formatNumber(l.value, fmt());
    b.dataset.copy = l.kind === 'error' ? '' : b.textContent;
    b.style.width = 'auto';
    results.append(b);
    els.push([i, b]);
    maxW = Math.max(maxW, b.offsetWidth);
  });
  const W = sheet.clientWidth;
  const reserve = Math.min(Math.max(maxW + 4, W * 0.27, 90), W * 0.5);
  sheet.style.setProperty('--reserve', Math.round(reserve) + 'px');
  for (const [, b] of els) b.style.width = '';

  // 2. Bản sao có tô màu, nằm dưới ô gõ (chữ trong ô gõ trong suốt)
  const vars = new Set();
  mirror.innerHTML = src.map((ln) => {
    const html = colorize(ln, vars);
    const m = ASSIGN_RE.exec(ln);
    if (m) vars.add(m[1].toLowerCase());
    return `<div>${html}</div>`;
  }).join('');
  const rows = mirror.children;
  rowTops = [];
  let html = '';
  for (let i = 0; i < rows.length; i++) {
    const top = rows[i].offsetTop, h = rows[i].offsetHeight;
    rowTops.push([top, h]);
    html += `<div class="r" style="top:${top}px;height:${h}px"></div><div class="n" data-row="${i}" style="top:${top}px">${i + 1}</div>`;
  }
  // Kẻ thêm các dòng trống cho kín trang
  const lh = lineH();
  const used = mirror.offsetHeight;
  const fill = Math.max(used + lh * 3, scroller.clientHeight);
  for (let y = used; y + lh <= fill + 0.5; y += lh) html += `<div class="r" style="top:${y}px;height:${lh}px"></div>`;
  rowsEl.innerHTML = html;
  for (const [i, b] of els) b.style.top = rowTops[i][0] + 'px';

  editor.style.height = Math.max(used + lh * 3, scroller.clientHeight) + 'px';

  $('#grand-value').textContent = formatNumber(grand, fmt());
  $('#dec-label').textContent = FORMATS[fmt()].decimal;
  $('#note-title').textContent = noteTitle(current());
  applyReadonly();
  highlightRow();
}

function caretLine() {
  return editor.value.slice(0, editor.selectionStart).split('\n').length - 1;
}
function highlightRow() {
  const on = document.activeElement === editor;
  const r = rowTops[caretLine()];
  hl.classList.toggle('on', on && !!r);
  if (on && r) { hl.style.top = r[0] + 'px'; hl.style.height = r[1] + 'px'; }
}
document.addEventListener('selectionchange', () => { if (document.activeElement === editor) highlightRow(); });
editor.addEventListener('blur', highlightRow);

// Chạm số thứ tự dòng: chọn cả dòng
rowsEl.addEventListener('pointerdown', (e) => {
  const n = e.target.closest('.n');
  if (!n) return;
  e.preventDefault();
  const i = +n.dataset.row;
  const src = editor.value.split('\n');
  let start = 0;
  for (let k = 0; k < i; k++) start += src[k].length + 1;
  editor.focus();
  editor.setSelectionRange(start, start + src[i].length);
  highlightRow();
});

function ensureCaretVisible() {
  const idx = editor.value.slice(0, editor.selectionEnd).split('\n').length - 1;
  const row = mirror.children[idx];
  if (!row) return;
  const top = row.offsetTop;
  const bottom = top + row.offsetHeight;
  if (bottom + 12 > scroller.scrollTop + scroller.clientHeight) {
    scroller.scrollTop = bottom + 12 - scroller.clientHeight;
  } else if (top < scroller.scrollTop) {
    scroller.scrollTop = top - 8;
  }
}

// Bỏ các ghi chú trống, trừ ghi chú keepId (đang mở)
function dropEmptyNotes(keepId) {
  state.notes = state.notes.filter((n) => n.id === keepId || !isEmptyNote(n));
}

function openNote(id, restore = false) {
  dropEmptyNotes(id);
  state.currentId = id;
  const n = current();
  editor.value = n.text;
  render();
  // Mở lại đúng chỗ đang làm dở (vị trí cuộn, con trỏ) khi khởi động app
  scroller.scrollTop = restore ? n.scroll || 0 : 0;
  if (restore && Number.isInteger(n.caret)) {
    const c = Math.min(n.caret, editor.value.length);
    editor.setSelectionRange(c, c);
    editor.dataset.touched = '1';
  }
  save();
  onLiveOpen();
}

// Nhớ vị trí cuộn và con trỏ của ghi chú đang mở
let posTimer;
function rememberPos() {
  clearTimeout(posTimer);
  posTimer = setTimeout(() => {
    const n = current();
    if (!n) return;
    n.scroll = Math.round(scroller.scrollTop);
    if (document.activeElement === editor) n.caret = editor.selectionStart;
    save();
  }, 400);
}
scroller.addEventListener('scroll', rememberPos, { passive: true });
document.addEventListener('selectionchange', () => { if (document.activeElement === editor) rememberPos(); });

editor.addEventListener('input', () => {
  const n = current();
  n.text = editor.value;
  n.updated = Date.now();
  render();
  ensureCaretVisible();
  save();
});

// ---------- Chép kết quả ----------
let toastTimer;
// kind: 'ok' (✓ xanh lá), 'warn' (! cam), 'cloud' (☁ xanh dương), hoặc bỏ trống
function toast(msg, action, kind) {
  if (typeof action === 'string') { kind = action; action = null; }
  const el = $('#toast');
  el.textContent = '';
  if (kind) {
    const i = document.createElement('span');
    i.className = 'toast-ico ' + kind;
    i.textContent = { ok: '✓', warn: '!', cloud: '☁' }[kind] || '';
    el.append(i);
  }
  el.append(document.createTextNode(msg));
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = action.run;
    el.append(b);
  }
  // chạy lại hiệu ứng trượt lên mỗi lần hiện
  el.classList.remove('out');
  hideToastEl(el); void el.offsetWidth; showToastEl(el);
  clearTimeout(toastTimer);
  if (!action) toastTimer = setTimeout(() => {
    el.classList.add('out');
    toastTimer = setTimeout(() => { hideToastEl(el); el.classList.remove('out'); }, 220);
  }, 2200);
}
// Thông báo nằm ở "lớp trên cùng" (popover), nên hiện đè lên cả hộp thoại Cài đặt / Hướng dẫn.
// Mỗi lần hiện lại thì đưa lên trên cùng, phía trên hộp thoại mở sau nó.
function showToastEl(el) {
  el.hidden = false;
  if (el.showPopover) { try { el.showPopover(); } catch {} }
}
function hideToastEl(el) {
  if (el.hidePopover) { try { el.hidePopover(); } catch {} }
  el.hidden = true;
}

// Hộp thoại xác nhận riêng (thay cho confirm/alert xám của trình duyệt).
// Trả về Promise<boolean>.
const askDlg = $('#ask');
// onOk: chạy ngay trong lúc chạm nút OK (cần cho việc mở cửa sổ đăng nhập trên iPhone)
function ask({ icon = '?', title = '', msg = '', ok = t('Đồng ý'), cancel = t('Huỷ'), danger = false, alertOnly = false, onOk = null }) {
  const okBtn = $('#ask-ok');
  if (onOk) okBtn.addEventListener('click', onOk, { once: true });
  $('#ask-icon').textContent = icon;
  $('#ask-title').textContent = title;
  $('#ask-msg').textContent = msg;
  $('#ask-ok').textContent = ok;
  $('#ask-cancel').textContent = cancel;
  askDlg.classList.toggle('danger', danger);
  askDlg.classList.toggle('alert', alertOnly);
  askDlg.returnValue = '';
  askDlg.showModal();
  $('#ask-ok').focus();
  return new Promise((resolve) => {
    askDlg.addEventListener('close', () => {
      if (onOk) okBtn.removeEventListener('click', onOk);
      resolve(askDlg.returnValue === 'ok');
    }, { once: true });
  });
}
$('#ask-cancel').addEventListener('click', () => askDlg.close('cancel'));
askDlg.addEventListener('click', (e) => { if (e.target === askDlg) askDlg.close('cancel'); }); // chạm ra ngoài để huỷ

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.append(ta); ta.select();
    document.execCommand('copy'); ta.remove();
  }
  toast(t('Đã chép') + ' ' + (text.length > 30 ? t('nội dung') : text), 'ok');
}

results.addEventListener('click', (e) => {
  const b = e.target.closest('.res');
  if (b && b.dataset.copy) copy(b.dataset.copy);
});
$('#grand').addEventListener('click', () => copy($('#grand-value').textContent));

// ---------- Bàn phím số của app ----------
function insert(str) {
  if (isRO()) { roToast(); return; }
  if (document.activeElement !== editor) focusEditor();
  if (!document.execCommand('insertText', false, str)) {
    editor.setRangeText(str, editor.selectionStart, editor.selectionEnd, 'end');
    editor.dispatchEvent(new Event('input'));
  }
}
function focusEditor() {
  if (document.activeElement === editor) return;
  const wasFresh = !editor.dataset.touched;
  editor.focus({ preventScroll: true });
  if (wasFresh) { const e = editor.value.length; editor.setSelectionRange(e, e); }
  editor.dataset.touched = '1';
}
editor.addEventListener('pointerdown', () => { editor.dataset.touched = '1'; });

function lineBounds() {
  const v = editor.value, p = editor.selectionStart;
  const s = v.lastIndexOf('\n', p - 1) + 1;
  let e = v.indexOf('\n', p); if (e === -1) e = v.length;
  return [s, e];
}
function moveCaret(pos) {
  pos = Math.max(0, Math.min(editor.value.length, pos));
  editor.setSelectionRange(pos, pos);
  highlightRow(); ensureCaretVisible();
}

function press(k) {
  if (isRO() && !['left', 'right', 'home', 'end'].includes(k)) { roToast(); return; }
  focusEditor();
  const dec = FORMATS[fmt()].decimal;
  switch (k) {
    case 'del':
      if (editor.selectionStart === editor.selectionEnd && editor.selectionStart === 0) return;
      if (!document.execCommand('delete')) {
        const s = editor.selectionStart, e = editor.selectionEnd;
        editor.setRangeText('', s === e ? s - 1 : s, e, 'end');
        editor.dispatchEvent(new Event('input'));
      }
      return;
    case 'clearline': {
      const [s, e] = lineBounds();
      editor.setSelectionRange(s, e);
      if (s !== e) document.execCommand('delete') || (editor.setRangeText('', s, e, 'end'), editor.dispatchEvent(new Event('input')));
      toast(t('Đã xoá dòng'));
      return;
    }
    case 'enter': insert('\n'); ensureCaretVisible(); return;
    case 'dec': insert(dec); return;
    case 'left': moveCaret(editor.selectionStart - (editor.selectionStart === editor.selectionEnd ? 1 : 0)); return;
    case 'right': moveCaret(editor.selectionEnd + (editor.selectionStart === editor.selectionEnd ? 1 : 0)); return;
    case 'home': moveCaret(lineBounds()[0]); return;
    case 'end': moveCaret(lineBounds()[1]); return;
    case '+': case '-': case '×': case '÷': insert(k === '-' ? '-' : k); return;
    case 'kq': {
      const before = editor.value.slice(0, editor.selectionStart);
      insert((before && !/[\s\n(]$/.test(before) ? ' ' : '') + (getLang() === 'en' ? 'ans' : 'kq'));
      return;
    }
    default: insert(k);
  }
}

const pad = $('#pad');
let holdTimer = null, held = false, repeatTimer = null, activeKey = null;
pad.addEventListener('contextmenu', (e) => e.preventDefault());
pad.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  e.preventDefault(); // giữ con trỏ trong ô gõ
  activeKey = b; held = false; b.classList.add('press');
  navigator.vibrate?.(6);
  clearTimeout(holdTimer); clearInterval(repeatTimer);
  holdTimer = setTimeout(() => {
    held = true;
    if (b.dataset.alt) { navigator.vibrate?.(18); press(b.dataset.alt); }
    else if (['left', 'right'].includes(b.dataset.k)) repeatTimer = setInterval(() => press(b.dataset.k), 70);
  }, 420);
});
function release(e, cancel) {
  const b = activeKey;
  if (!b) return;
  b.classList.remove('press');
  clearTimeout(holdTimer); clearInterval(repeatTimer);
  if (!held && !cancel) press(b.dataset.k);
  activeKey = null;
}
pad.addEventListener('pointerup', (e) => release(e, false));
pad.addEventListener('pointercancel', (e) => release(e, true));
pad.addEventListener('pointerleave', (e) => release(e, true));
// Bàn phím máy tính: Enter/Space trên phím đang chọn
pad.addEventListener('keydown', (e) => {
  const b = e.target.closest('button');
  if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); press(b.dataset.k); }
});

// Chọn bàn phím: 123 (bàn phím số của app) / ABC (bàn phím điện thoại) / ẩn
const hideBtn = $('#btn-hide');
let padHidden = false;
function setKeyboard(mode) {
  if (mode !== 'text') mode = 'pad';
  state.settings.keyboard = mode;
  editor.inputMode = mode === 'pad' ? 'none' : 'text';
  for (const b of document.querySelectorAll('.mode[data-mode]')) b.classList.toggle('on', b.dataset.mode === mode);
  pad.hidden = mode !== 'pad' || padHidden;
  hideBtn.classList.toggle('up', pad.hidden);
  save();
  requestAnimationFrame(() => { fitViewport(); render(); ensureCaretVisible(); });
}
for (const b of document.querySelectorAll('.mode[data-mode]')) {
  b.addEventListener('pointerdown', (e) => e.preventDefault());
  b.addEventListener('click', () => {
    const focused = document.activeElement === editor;
    padHidden = false;
    setKeyboard(b.dataset.mode);
    if (focused) { editor.blur(); }
    focusEditor();
  });
}
hideBtn.addEventListener('pointerdown', (e) => e.preventDefault());
hideBtn.addEventListener('click', () => {
  if (state.settings.keyboard === 'text') {
    if (document.activeElement === editor) editor.blur(); else focusEditor();
    return;
  }
  padHidden = !padHidden;
  if (padHidden) editor.blur();
  setKeyboard('pad');
});
editor.addEventListener('focus', () => {
  if (state.settings.keyboard === 'pad' && padHidden) { padHidden = false; setKeyboard('pad'); }
  highlightRow();
});

// ---------- Danh sách ghi chú ----------
const drawer = $('#drawer');
const backdrop = $('#drawer-backdrop');
function openDrawer() {
  const list = $('#note-list');
  list.textContent = '';
  const sorted = [...state.notes].sort((a, b) => b.updated - a.updated);
  for (const n of sorted) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    if (n.id === state.currentId) b.className = 'current';
    const tt = document.createElement('span'); tt.className = 't'; tt.textContent = (n.live ? '👥 ' : n.ro ? '🔒 ' : '') + noteTitle(n);
    const v = document.createElement('span'); v.className = 'v';
    v.textContent = formatNumber(evaluate(n.text, fmt()).grand, fmt());
    const d = document.createElement('span'); d.className = 'd';
    d.textContent = new Date(n.updated).toLocaleString(getLang() === 'en' ? 'en-GB' : 'vi-VN', { dateStyle: 'short', timeStyle: 'short' });
    b.append(tt, v, d);
    b.onclick = () => { openNote(n.id); closeDrawer(); };
    li.append(b);
    list.append(li);
  }
  drawer.classList.add('open');
  backdrop.hidden = false;
}
function closeDrawer() { drawer.classList.remove('open'); backdrop.hidden = true; }

function createNote() {
  current().text = editor.value;
  if (isEmptyNote(current())) { closeDrawer(); editor.focus(); return; }
  const n = newNote();
  state.notes.push(n);
  openNote(n.id);
  closeDrawer();
  editor.focus();
}

$('#btn-menu').addEventListener('click', openDrawer);
backdrop.addEventListener('click', closeDrawer);
$('#btn-new').addEventListener('click', createNote);
$('#btn-new-2').addEventListener('click', createNote);

// ---------- Cài đặt ----------
const dlg = $('#settings');
$('#btn-settings').addEventListener('click', () => {
  for (const r of dlg.querySelectorAll('input[name=format]')) r.checked = r.value === fmt();
  for (const r of dlg.querySelectorAll('input[name=theme]')) r.checked = r.value === (state.settings.theme || 'auto');
  for (const r of dlg.querySelectorAll('input[name=lang]')) r.checked = r.value === langPref();
  $('#row-install').hidden = isStandalone();
  showBackupStatus();
  showDriveStatus();
  dlg.showModal();
  // Tải sẵn thư viện đăng nhập Google, để cửa sổ đăng nhập không bị chặn sau hộp thoại xác nhận
  if (drive.driveConfigured()) drive.preload();
});

// ---------- Tự đồng bộ Google Drive ----------
// settings.drive = { on: true/false, lastSync: thời điểm } — xem drive.js
const driveOn = () => drive.driveConfigured() && !!state.settings.drive?.on;
let syncing = false, syncError = false, syncTimer;
const timeStr = (ms) => new Date(ms).toLocaleTimeString(getLang() === 'en' ? 'en-GB' : 'vi-VN', { hour: '2-digit', minute: '2-digit' })
  + (new Date(ms).toDateString() === new Date().toDateString() ? '' : ' ' + new Date(ms).toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'vi-VN'));

function showDriveStatus() {
  const box = $('#drive-box');
  box.hidden = !drive.driveConfigured();
  if (box.hidden) return;
  const on = driveOn();
  const el = $('#drive-status');
  $('#btn-drive-connect').hidden = on;
  $('#drive-actions').hidden = !on;
  const mail = $('#drive-email');
  mail.textContent = on ? drive.account() : '';
  mail.hidden = !mail.textContent;
  el.className = 'muted small';
  if (!on) el.textContent = t('Chưa bật. Ghi chú sẽ tự lưu vào file SoTinh-dongbo.json trong Drive của bạn, dùng chung được giữa điện thoại và máy tính.');
  else if (syncing) el.textContent = t('Đang đồng bộ...');
  else if (syncError) { el.textContent = t('Không đồng bộ được (mất mạng?). Ghi chú vẫn được lưu trên máy.'); el.classList.add('warn'); }
  else if (!drive.hasToken()) el.textContent = t('Đang bật, chạm "Đồng bộ ngay" để tiếp tục');
  else if (state.settings.drive.lastSync) { el.textContent = t('Đã đồng bộ lúc {time}', { time: timeStr(state.settings.drive.lastSync) }); el.classList.add('ok'); }
  $('#sync-banner').hidden = !on || drive.hasToken();
}

// Đưa ghi chú vừa đồng bộ về lên màn hình, giữ chỗ đang gõ nếu được
function refreshAfterSync() {
  if (!state.notes.length) state.notes.push(newNote());
  if (!current()) { openNote([...state.notes].sort((a, b) => b.updated - a.updated)[0].id); return; }
  if (editor.value !== current().text) {
    const s = editor.selectionStart, e = editor.selectionEnd;
    editor.value = current().text;
    editor.setSelectionRange(Math.min(s, editor.value.length), Math.min(e, editor.value.length));
    render();
  }
  if (drawer.classList.contains('open')) openDrawer();
}

async function doSync({ quiet = true } = {}) {
  if (!driveOn() || syncing) return;
  if (!drive.hasToken()) { showDriveStatus(); return; }
  syncing = true; showDriveStatus();
  try {
    current().text = editor.value;
    const { localChanged } = await drive.sync(state);
    state.settings.drive.lastSync = Date.now();
    syncError = false;
    writeNow();
    if (localChanged) { refreshAfterSync(); if (!quiet) toast(t('Đã cập nhật ghi chú từ Google Drive'), 'cloud'); }
  } catch (e) {
    syncError = e.message !== 'auth';
  } finally {
    syncing = false;
    showDriveStatus();
  }
}
// Sửa ghi chú xong 4 giây thì tự đồng bộ
const scheduleSync = () => { if (driveOn() && drive.hasToken()) { clearTimeout(syncTimer); syncTimer = setTimeout(doSync, 4000); } };

// Báo lỗi đăng nhập Google (dùng chung cho đồng bộ và ghi chú sửa chung)
function signInError(e) {
  const m = e.message;
  if (m !== 'cancelled') toast(
    m === 'offline' ? t('Không đồng bộ được (mất mạng?). Ghi chú vẫn được lưu trên máy.')
      : m === 'popup_failed_to_open' ? t('Trình duyệt chặn cửa sổ đăng nhập Google. Chạm lại lần nữa.')
        : t('Chưa cấp quyền Google Drive') + (m === 'denied' || m === 'access_denied' ? '' : ` (${m})`),
    'warn');
}

// Chạm nút: lấy mã đăng nhập (cần thao tác của người dùng) rồi đồng bộ
async function signInAndSync(firstTime) {
  try {
    await drive.signIn(firstTime);
  } catch (e) {
    signInError(e);
    showDriveStatus();
    return false;
  }
  state.settings.drive = { ...(state.settings.drive || {}), on: true };
  writeNow();
  await doSync({ quiet: false });
  return true;
}

$('#btn-drive-connect').addEventListener('click', async () => {
  drive.preload();
  let job = null;
  await ask({
    icon: '☁', title: t('Đăng nhập Google của bạn'), ok: t('Tiếp tục'),
    msg: t('Ghi chú sẽ lưu vào Google Drive của chính bạn. Sổ Tính chỉ thấy file do nó tạo, không ai khác xem được ghi chú của bạn.'),
    onOk: () => { job = signInAndSync(true); }, // mở cửa sổ Google ngay lúc chạm "Tiếp tục"
  });
  if (job && await job) toast(t('Đã bật đồng bộ Google Drive'), 'cloud');
});
$('#btn-drive-sync').addEventListener('click', () => (drive.hasToken() ? doSync({ quiet: false }) : signInAndSync(false)));
$('#btn-sync-banner').addEventListener('click', () => signInAndSync(false));
$('#btn-drive-off').addEventListener('click', async () => {
  if (!await ask({ icon: '☁', title: t('Tắt đồng bộ?'), ok: t('Tắt đồng bộ'),
    msg: t('Tắt đồng bộ Google Drive trên máy này? Ghi chú trên máy và file trong Drive vẫn được giữ.') })) return;
  drive.signOut();
  state.settings.drive = { on: false };
  writeNow();
  showDriveStatus();
});
editor.addEventListener('input', scheduleSync);
editor.addEventListener('input', () => queueLive(1200));
window.addEventListener('online', () => doSync({ quiet: false })); // có mạng lại thì đồng bộ tiếp
document.addEventListener('visibilitychange', () => {
  if (!driveOn()) return;
  if (document.visibilityState === 'visible') doSync({ quiet: false }); // lấy thay đổi từ máy khác
  else { current().text = editor.value; drive.pushOnExit(state); }
});

// ---------- Sao lưu lên mây (Google Drive / iCloud Drive) qua file ----------
const dateStr = (ms) => new Date(ms).toLocaleString(getLang() === 'en' ? 'en-GB' : 'vi-VN', { dateStyle: 'short', timeStyle: 'short' });
function showBackupStatus() {
  const el = $('#backup-status');
  const last = state.settings.lastBackup;
  const old = !last || Date.now() - last > 7 * 864e5;
  el.textContent = last ? t('Sao lưu gần nhất: {date}', { date: dateStr(last) }) : t('Chưa sao lưu lần nào');
  if (last && old) el.textContent += ' · ' + t('Đã hơn 7 ngày chưa sao lưu');
  el.classList.toggle('warn', old);
}

$('#btn-backup').addEventListener('click', async () => {
  current().text = editor.value;
  writeNow();
  const json = JSON.stringify(makeBackup(state), null, 1);
  const name = backupFileName();
  const file = new File([json], name, { type: 'application/json' });
  // Chrome Android không cho chia sẻ file .json, nên trên điện thoại gửi bản .txt (cùng nội dung)
  const txt = new File([json], name.replace(/\.json$/, '.txt'), { type: 'text/plain' });
  const mobile = window.matchMedia('(pointer: coarse)').matches;
  let done = false;
  let why = ''; // lý do không mở được bảng chia sẻ, để báo lỗi
  // Điện thoại: mở bảng chia sẻ để chọn Google Drive / Lưu vào Tệp (iCloud) / Zalo...
  if (mobile) {
    if (!navigator.share) why = 'no-share';
    else {
      const can = (f) => (navigator.canShare ? navigator.canShare({ files: [f] }) : true);
      // Ưu tiên .txt: Chrome Android không cho chia sẻ .json; iPhone nhận cả hai
      const shareFile = can(txt) ? txt : can(file) ? file : null;
      // Một số trình duyệt báo "không hỗ trợ" nhưng vẫn chia sẻ được, nên vẫn thử
      try {
        await navigator.share({ files: [shareFile || txt], title: (shareFile || txt).name });
        done = true;
      } catch (e) {
        if (e.name === 'AbortError') return; // người dùng đóng bảng chia sẻ
        why = (shareFile ? '' : 'no-files ') + e.name;
      }
    }
  }
  // Máy tính (hoặc không chia sẻ được): tải file về, rồi đưa lên Drive / iCloud
  if (!done) {
    const url = URL.createObjectURL(file);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  state.settings.lastBackup = Date.now();
  writeNow();
  showBackupStatus();
  if (done || !mobile) { toast(done ? t('Đã lưu file sao lưu') : t('Đã tải file sao lưu về máy (thư mục Download)'), 'ok'); return; }
  // Điện thoại mà không chia sẻ được: chỉ cách đưa file lên Drive bằng tay
  ask({
    icon: '⤓', alertOnly: true, ok: t('Đã hiểu'), title: t('Đã tải file về máy'),
    msg: t('Trình duyệt này chưa mở được bảng chia sẻ, nên file {name} đã được lưu vào thư mục Download.\n\nĐể đưa lên Drive: mở app Google Drive → nút + → Tải lên → chọn file này.\n\nMẹo: mở Sổ Tính bằng Chrome (Android) hoặc Safari (iPhone) thì bấm một lần là lưu thẳng lên Drive.', { name })
      + '\n\n(' + why + ' · ' + browserName() + ')',
  });
});

// Tên trình duyệt ngắn gọn, để biết máy nào chưa chia sẻ được file
function browserName() {
  const ua = navigator.userAgent;
  const m = ua.match(/(MiuiBrowser|XiaoMi|SamsungBrowser|Zalo|FBAN|FB_IAB|Instagram|CocCoc|coc_coc_browser|OPR|EdgA|Firefox|CriOS|FxiOS|Chrome)\/?([\d.]*)/);
  const standalone = window.matchMedia('(display-mode: standalone)').matches ? ' app' : '';
  return (m ? m[1] + ' ' + m[2].split('.')[0] : /iPhone|iPad/.test(ua) ? 'Safari' : 'web') + standalone;
}

const restoreInput = $('#restore-file');
$('#btn-restore').addEventListener('click', () => { restoreInput.value = ''; restoreInput.click(); });
restoreInput.addEventListener('change', async () => {
  const f = restoreInput.files?.[0];
  if (!f) return;
  let backup;
  try {
    backup = parseBackup(await f.text());
  } catch {
    toast(t('File này không phải bản sao lưu của Sổ Tính'), 'warn');
    return;
  }
  if (backup.share && backup.notes.length === 1) {
    if (dlg.open) dlg.close();
    receiveNote(backup.notes[0]);
    return;
  }
  const msg = t('Khôi phục {count} ghi chú từ bản sao lưu ngày {date}?\n\nGhi chú đang có vẫn được giữ. Ghi chú trùng sẽ lấy bản sửa gần đây hơn.',
    { count: backup.notes.length, date: dateStr(backup.exportedAt || f.lastModified) });
  if (!await ask({ icon: '⤓', title: t('Khôi phục ghi chú?'), msg, ok: t('Khôi phục') })) return;
  current().text = editor.value;
  const r = mergeBackup(state, backup);
  writeNow();
  openNote(state.currentId);
  toast(r.added || r.updated
    ? t('Đã khôi phục: thêm {added}, cập nhật {updated} ghi chú', r)
    : t('Bản sao lưu không có gì mới so với máy này'), 'ok');
});
dlg.addEventListener('change', (e) => {
  if (e.target.name === 'format') { state.settings.format = e.target.value; render(); save(); }
  if (e.target.name === 'theme') { applyTheme(e.target.value); save(); }
  if (e.target.name === 'lang') { setLang(e.target.value); save(); }
});
// Người dùng đổi ngôn ngữ của máy khi app đang mở
window.addEventListener('languagechange', () => { if (langPref() === 'auto') setLang('auto'); });

// ---------- Giao diện sáng / tối ----------
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme(theme = 'auto') {
  state.settings.theme = theme;
  if (theme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  // Màu thanh trạng thái điện thoại khớp với thanh trên của app
  const bar = getComputedStyle(document.documentElement).getPropertyValue('--bar').trim();
  document.querySelector('meta[name=theme-color]').setAttribute('content', bar || '#0288d1');
}
darkQuery.addEventListener('change', () => applyTheme(state.settings.theme));
applyTheme(state.settings.theme);

// ---------- Hướng dẫn sử dụng ----------
const help = $('#help');
const openHelp = () => { if (dlg.open) dlg.close(); help.showModal(); help.scrollTop = 0; };
$('#btn-help-settings').addEventListener('click', openHelp);
$('#btn-sample').addEventListener('click', () => {
  help.close();
  const n = newNote(welcome());
  state.notes.push(n);
  openNote(n.id);
});

// ---------- Cài ứng dụng ----------
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(ua);
const isInApp = /Zalo|FBAN|FBAV|FB_IAB|Messenger|Instagram|Line\/|TikTok/i.test(ua);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let installPrompt = null;

const banner = $('#install-banner');
function updateBanner() {
  const canOffer = installPrompt || isIOS || isInApp;
  banner.hidden = isStandalone() || state.settings.installDismissed || !canOffer || !$('#storage-warning').hidden;
  requestAnimationFrame(render);
}

function showInstallGuide() {
  const kind = isInApp ? 'inapp' : isIOS ? 'ios' : isAndroid ? 'android' : 'desktop';
  for (const g of document.querySelectorAll('#install-guide .guide')) g.hidden = g.dataset.for !== kind;
  if (dlg.open) dlg.close();
  $('#install-guide').showModal();
}

async function install() {
  if (isStandalone()) { toast(t('Sổ Tính đã được cài trên máy này')); return; }
  if (installPrompt && !isInApp) {
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    installPrompt = null;
    if (outcome === 'accepted') { banner.hidden = true; requestAnimationFrame(render); }
    return;
  }
  showInstallGuide();
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // tự hiện nút của mình thay cho gợi ý mặc định
  installPrompt = e;
  updateBanner();
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  banner.hidden = true;
  requestAnimationFrame(render);
  toast(t('Đã cài Sổ Tính lên máy'), 'ok');
});

$('#btn-install-banner').addEventListener('click', install);
$('#btn-install-settings').addEventListener('click', install);
$('#btn-install-dismiss').addEventListener('click', () => {
  state.settings.installDismissed = true;
  save();
  updateBanner();
  toast(t('Có thể cài lại trong ⚙ Cài đặt'));
});
$('#btn-copy-link').addEventListener('click', () => copy(location.href.split('#')[0]));

// ---------- Cảnh báo khi trình duyệt không giữ được dữ liệu ----------
const canStore = storageWorks();
const warning = $('#storage-warning');
warning.hidden = !(isInApp || !canStore);
$('#warn-inapp').hidden = !isInApp;
$('#warn-nostore').hidden = isInApp;
$('#btn-warning-how').addEventListener('click', () => {
  if (isInApp) showInstallGuide();
  else ask({ icon: '!', alertOnly: true, danger: true, title: t('Dữ liệu có thể bị mất'), ok: t('Đã hiểu'), msg: t('Trình duyệt này không giữ được dữ liệu (thường do chế độ ẩn danh). Hãy tắt ẩn danh, mở link bằng Chrome/Safari, và nên cài Sổ Tính lên màn hình chính.') });
});
updateBanner();
function noteAsText() {
  const lines = editor.value.split('\n').map((ln, i) => {
    const l = lastLines[i];
    return l && l.value !== null && l.kind !== 'error' ? `${ln}  → ${formatNumber(l.value, fmt())}` : ln;
  });
  return [noteTitle(current()), '', ...lines, '', t('Tổng:') + ' ' + $('#grand-value').textContent].join('\n');
}

// ---------- Ghi chú chỉ đọc (nhận từ người khác) ----------
const isRO = () => !!current()?.ro;
function roToast() { toast(t('Ghi chú chỉ đọc. Bấm "Tạo bản sao để sửa" để sửa được.'), 'warn'); }
function applyReadonly() {
  const ro = isRO();
  editor.readOnly = ro;
  document.body.classList.toggle('ro', ro);
  $('#ro-band').hidden = !ro;
}
$('#btn-ro-copy').addEventListener('click', () => {
  const src = current();
  const n = newNote(src.text);
  n.name = t('{name} (bản sao)', { name: noteTitle(src) }).slice(0, 60);
  state.notes.push(n);
  openNote(n.id);
  writeNow();
  toast(t('Đã tạo bản sao, giờ sửa được rồi'), 'ok');
});

// ---------- Chia sẻ ghi chú giữa người dùng ----------
const shareDlg = $('#share');
function openShare() {
  current().text = editor.value;
  if (isEmptyNote(current())) { toast(t('Ghi chú đang trống, chưa có gì để chia sẻ'), 'warn'); return; }
  $('#share-name').textContent = noteTitle(current());
  const ro = isRO();
  const perm = ro ? 'ro' : state.settings.sharePerm === 'edit' ? 'edit' : 'ro';
  for (const r of shareDlg.querySelectorAll('input[name=perm]')) {
    r.checked = r.value === perm;
    r.disabled = ro && r.value === 'edit';
  }
  showPermHint();
  // Sửa chung: chỉ chủ ghi chú mời thêm được; ghi chú nhận dạng bản khoá thì không
  const L = live.liveOf(current());
  $('#share-live').hidden = !drive.driveConfigured() || (L ? L.role !== 'owner' : ro);
  shareDlg.showModal();
}
const sharePerm = () => shareDlg.querySelector('input[name=perm]:checked')?.value || 'ro';
function showPermHint() {
  $('#perm-hint').textContent = isRO()
    ? t('Ghi chú này chỉ đọc nên chỉ gửi đi được dạng chỉ đọc.')
    : sharePerm() === 'ro'
      ? t('Người nhận chỉ xem được. Muốn sửa thì họ phải tạo bản sao riêng.')
      : t('Người nhận sửa được bản của họ. Bản gốc không bị ảnh hưởng.');
}
shareDlg.addEventListener('change', (e) => {
  if (e.target.name !== 'perm') return;
  state.settings.sharePerm = e.target.value;
  save();
  showPermHint();
});
async function sendShare(data, fallbackCopy) {
  if (navigator.share && (!data.files || navigator.canShare?.(data))) {
    try { await navigator.share(data); return true; } catch (e) { if (e.name === 'AbortError') return true; }
  }
  if (fallbackCopy) { await copy(fallbackCopy); return true; }
  return false;
}
async function shareAsFile(n, ro) {
  const name = shareFileName(noteTitle(n));
  const file = new File([shareFileContent({ name: noteTitle(n), text: n.text, ro })], name, { type: 'text/plain' });
  if (await sendShare({ files: [file], title: noteTitle(n) })) return;
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast(t('Đã tải file về máy (thư mục Download). Gửi file đó cho người nhận'), 'ok');
}
shareDlg.addEventListener('click', async (e) => {
  if (e.target === shareDlg) { shareDlg.close(); return; }
  const how = e.target.closest('[data-how]')?.dataset.how;
  if (!how) return;
  const n = current();
  shareDlg.close();
  if (how === 'text') { await sendShare({ text: noteAsText() }, noteAsText()); return; }
  if (how === 'live') { openInvite(sharePerm() === 'edit' ? 'writer' : 'reader'); return; }
  const ro = isRO() || sharePerm() === 'ro';
  if (how === 'file') { await shareAsFile(n, ro); return; }
  const link = await shareLink({ name: noteTitle(n), text: n.text, ro }, location.origin + location.pathname);
  if (link.length > MAX_LINK) {
    toast(t('Ghi chú dài quá để gửi bằng link, chuyển sang gửi file'), 'warn');
    await shareAsFile(n, ro);
    return;
  }
  const msg = t('Gửi bạn ghi chú "{name}" trong Sổ Tính. Bấm link để thêm vào máy:', { name: noteTitle(n) });
  await sendShare({ title: noteTitle(n), text: msg, url: link }, link);
});

/** Hỏi rồi thêm ghi chú người khác gửi thành một ghi chú mới */
let receiving = false;
async function receiveNote({ name = '', text = '', ro = false }) {
  if (receiving) return;
  receiving = true;
  try {
    current().text = editor.value;
    const title = (name || '').trim() || text.split('\n').find((l) => l.trim())?.trim() || t('Ghi chú trống');
    const same = state.notes.find((x) => x.text === text && (x.name || '') === (name || '') && !!x.ro === !!ro);
    if (same) { openNote(same.id); toast(t('Ghi chú này đã có trong máy'), 'ok'); return; }
    const lines = text.split('\n');
    const preview = lines.slice(0, 5).join('\n') + (lines.length > 5 ? '\n…' : '');
    let msg = t('"{name}" · {count} dòng', { name: title, count: lines.length }) + '\n'
      + (ro ? t('🔒 Chỉ đọc: chỉ xem, muốn sửa thì tạo bản sao') : t('✏️ Được chỉnh sửa bản của mình')) + '\n\n' + preview;
    if (isInApp) msg += '\n\n' + t('Anh/chị đang mở trong Zalo/Facebook: ghi chú chỉ lưu trong trình duyệt của Zalo/Facebook. Nên bấm ⋯ → Mở bằng trình duyệt rồi mở lại link.');
    if (!await ask({ icon: '📥', title: t('Nhận ghi chú được chia sẻ'), msg, ok: t('Thêm vào Sổ Tính') })) return;
    const n = newNote(text);
    if (name.trim()) n.name = name.trim();
    if (ro) n.ro = true;
    state.notes.push(n);
    openNote(n.id);
    writeNow();
    toast(t('Đã thêm ghi chú "{name}"', { name: title }), 'ok');
  } finally {
    receiving = false;
  }
}
async function checkShareLink() {
  const code = codeFromHash(location.hash);
  if (!code) return;
  history.replaceState(null, '', location.pathname + location.search); // xoá mã khỏi địa chỉ
  try {
    await receiveNote(await decodeNote(code));
  } catch (e) {
    toast(e.message === 'old-browser' ? t('Trình duyệt này cũ quá, chưa mở được link chia sẻ') : t('Link chia sẻ bị hỏng hoặc thiếu'), 'warn');
  }
}
window.addEventListener('hashchange', checkShareLink);

// ---------- Ghi chú sửa chung qua Google Drive (xem live.js) ----------
const liveBand = $('#live-band');
let liveBusy = false, liveAgain = false, liveErr = '', liveTimer;
const clock = (ms) => new Date(ms).toLocaleTimeString(getLang() === 'en' ? 'en-GB' : 'vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function showLiveBand() {
  const L = live.liveOf(current());
  liveBand.hidden = !L;
  if (!L) return;
  const btn = $('#btn-live'), txt = $('#live-text');
  liveBand.classList.remove('warn');
  btn.hidden = true;
  const act = (label, a) => { btn.textContent = label; btn.dataset.act = a; btn.hidden = false; };
  if (!drive.hasToken()) {
    txt.textContent = t('👥 Ghi chú chung đang tạm dừng');
    act(t('Kết nối'), 'connect');
  } else if (liveErr === 'no-access' || liveErr === 'gone') {
    liveBand.classList.add('warn');
    txt.textContent = t('👥 Không mở được ghi chú chung (đã bị xoá hoặc ngừng chia sẻ)');
    if (liveErr === 'no-access' && L.role !== 'owner') act(t('Mở lại'), 'pick');
  } else if (liveErr) {
    liveBand.classList.add('warn');
    txt.textContent = t('👥 Chưa cập nhật được (mất mạng?), đang thử lại');
  } else {
    const who = L.role === 'owner' ? t('bạn là chủ') : L.role === 'reader' ? t('chỉ xem') : t('được sửa');
    txt.textContent = t('👥 Ghi chú chung · {who}', { who }) + (L.at ? ' · ' + clock(L.at) : '');
    if (L.role === 'owner') act(t('Mời thêm'), 'invite');
  }
}

// Đưa chữ mới từ Drive lên màn hình, giữ con trỏ ở đúng chỗ đang gõ
function showRemoteText(n) {
  const old = editor.value, nv = n.text;
  if (old !== nv) {
    const focused = document.activeElement === editor;
    const s = editor.selectionStart, e = editor.selectionEnd;
    let p = 0;
    while (p < old.length && p < nv.length && old[p] === nv[p]) p++;
    const d = nv.length - old.length;
    const move = (x) => (x <= p ? x : Math.max(p, Math.min(nv.length, x + d)));
    editor.value = nv;
    if (focused) editor.setSelectionRange(move(s), move(e));
  }
  render();
}

function queueLive(ms = 0) {
  if (!live.liveOf(current())) return;
  clearTimeout(liveTimer);
  liveTimer = setTimeout(liveSync, ms);
}

async function liveSync() {
  const n = current();
  if (!live.liveOf(n)) return;
  if (!drive.hasToken()) { showLiveBand(); return; }
  if (liveBusy) { liveAgain = true; return; }
  liveBusy = true;
  try {
    n.text = editor.value;
    const { changed } = await live.syncNote(n);
    liveErr = '';
    if (n === current()) { if (changed) showRemoteText(n); else render(); }
    save();
  } catch (e) {
    liveErr = e.message === 'auth' ? '' : e.message;
  } finally {
    liveBusy = false;
    showLiveBand();
    if (liveAgain) { liveAgain = false; queueLive(300); }
  }
}

function onLiveOpen() {
  liveErr = '';
  showLiveBand();
  if (live.liveOf(current())) { drive.preload(); queueLive(0); }
}

// Mở ghi chú đang mở thì cứ 4 giây xem bên kia có sửa gì không
setInterval(() => {
  if (document.visibilityState !== 'visible' || !live.liveOf(current())) return;
  if (!drive.hasToken()) { showLiveBand(); return; }
  if (!liveBusy) liveSync();
}, 4000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') queueLive(0);
});

$('#btn-live').addEventListener('click', () => {
  const a = $('#btn-live').dataset.act;
  const n = current();
  if (a === 'connect') {
    // Mở cửa sổ Google ngay lúc chạm (Safari chặn nếu chờ)
    drive.signIn(false).then(() => { liveErr = ''; liveSync(); }, (e) => { signInError(e); showLiveBand(); });
  } else if (a === 'invite') {
    openInvite(state.settings.sharePerm === 'edit' ? 'writer' : 'reader');
  } else if (a === 'pick') {
    pickLive(n.live.fileId).then(async (ok) => { if (ok) { liveErr = ''; await liveSync(); } });
  }
});

// Người nhận chọn file trong khung Google Drive một lần để app được mở file đó
async function pickLive(fileId) {
  try {
    if (!await live.pick(fileId, t('Chọn ghi chú rồi bấm Select'))) {
      toast(t('Chưa chọn ghi chú nên chưa mở được'), 'warn');
      return false;
    }
    await live.head(fileId);
    return true;
  } catch (e) {
    toast(e.message === 'no-access'
      ? t('Gmail {email} chưa được mời vào ghi chú này', { email: drive.account() || '?' })
      : t('Không mở được khung chọn file của Google Drive (mất mạng?)'), 'warn');
    return false;
  }
}

// ----- Mời người khác (chủ ghi chú) -----
const inviteDlg = $('#invite');
let inviteRole = 'reader';
function openInvite(role) {
  inviteRole = role === 'writer' ? 'writer' : 'reader';
  $('#invite-hint').textContent = inviteRole === 'writer'
    ? t('Nhập Gmail của người được cùng sửa "{name}".', { name: noteTitle(current()) })
    : t('Nhập Gmail của người được xem "{name}". Bạn sửa thì bên họ tự cập nhật.', { name: noteTitle(current()) });
  $('#invite-email').value = '';
  drive.preload();
  inviteDlg.showModal();
  $('#invite-email').focus();
}
$('#invite-cancel').addEventListener('click', () => inviteDlg.close());
$('#invite-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const email = $('#invite-email').value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast(t('Gmail chưa đúng, nhập lại giúp nhé'), 'warn'); return; }
  inviteDlg.close();
  // Mở cửa sổ đăng nhập Google ngay lúc chạm "Mời" (Safari chặn nếu chờ)
  const ready = drive.hasToken() ? Promise.resolve() : drive.signIn(!drive.account());
  startInvite(ready, email, inviteRole);
});

async function startInvite(ready, email, role) {
  const n = current();
  try { await ready; } catch (e) { signInError(e); return; }
  toast(t('Đang chia sẻ qua Google Drive...'), 'cloud');
  try {
    n.text = editor.value;
    if (!live.liveOf(n)) {
      await live.createLive(n, noteTitle(n));
      n.updated = Date.now();
      writeNow();
    }
    await live.invite(n.live.fileId, email, role);
  } catch (e) {
    toast(e.message === 'http-400'
      ? t('Không chia sẻ được cho {email}. Địa chỉ này có tài khoản Google chưa?', { email })
      : t('Không chia sẻ được (mất mạng?). Thử lại sau nhé'), 'warn');
    showLiveBand();
    return;
  }
  liveErr = '';
  showLiveBand();
  render();
  const link = live.liveLink(n.live.fileId, location.origin + location.pathname);
  const msg = role === 'writer'
    ? t('Mời bạn cùng sửa ghi chú "{name}" trong Sổ Tính. Mở link rồi đăng nhập Google bằng {email}:', { name: noteTitle(n), email })
    : t('Mời bạn xem ghi chú "{name}" trong Sổ Tính, tự cập nhật khi mình sửa. Mở link rồi đăng nhập Google bằng {email}:', { name: noteTitle(n), email });
  // Bảng chia sẻ của điện thoại cần một lần chạm, nên hỏi thêm một bước
  await ask({
    icon: '👥', title: t('Đã mời {email}', { email }), ok: t('Gửi link'), cancel: t('Để sau'),
    msg: t('Gửi link cho họ qua Zalo, Messenger... Họ mở link, đăng nhập Google bằng {email} là thấy ghi chú này.', { email }),
    onOk: () => { sendShare({ title: noteTitle(n), text: msg, url: link }, msg + ' ' + link); },
  });
}

// ----- Người nhận mở link #c=... -----
let openingLive = false;
async function checkLiveLink() {
  const fileId = live.fileIdFromHash(location.hash);
  if (!fileId || openingLive) return;
  history.replaceState(null, '', location.pathname + location.search); // xoá mã khỏi địa chỉ
  const have = state.notes.find((x) => x.live?.fileId === fileId);
  if (have) { openNote(have.id); toast(t('Ghi chú chung này đã có trong máy'), 'ok'); return; }
  if (!drive.driveConfigured()) return;
  openingLive = true;
  try {
    drive.preload();
    live.preloadPicker();
    let msg = t('Bạn được mời xem hoặc cùng sửa một ghi chú Sổ Tính lưu trên Google Drive. Đăng nhập Google bằng đúng Gmail được mời để mở.');
    if (isInApp) msg += '\n\n' + t('Anh/chị đang mở trong Zalo/Facebook: nên bấm ⋯ → Mở bằng trình duyệt rồi mở lại link.');
    let job = null;
    await ask({
      icon: '👥', title: t('Mở ghi chú chung'), ok: t('Đăng nhập Google'), msg,
      onOk: () => { job = drive.hasToken() ? Promise.resolve() : drive.signIn(!drive.account()); },
    });
    if (!job) return;
    try { await job; } catch (e) { signInError(e); return; }
    let ok = true;
    try { await live.head(fileId); } catch (e) {
      if (e.message !== 'no-access') { toast(t('Không mở được ghi chú chung (mất mạng?)'), 'warn'); return; }
      ok = await pickLive(fileId);
    }
    if (!ok) return;
    current().text = editor.value;
    const n = newNote('');
    n.live = { fileId, role: 'writer' };
    try { await live.syncNote(n); } catch { toast(t('Không mở được ghi chú chung (mất mạng?)'), 'warn'); return; }
    state.notes.push(n);
    openNote(n.id);
    writeNow();
    toast(t('Đã mở ghi chú chung "{name}"', { name: noteTitle(n) }), 'ok');
  } finally {
    openingLive = false;
  }
}
window.addEventListener('hashchange', checkLiveLink);

function exportNote() {
  const lines = editor.value.split('\n').map((ln, i) => {
    const l = lastLines[i];
    return l && l.value !== null && l.kind !== 'error' ? `${ln}  → ${formatNumber(l.value, fmt())}` : ln;
  });
  lines.push('', 'Tổng: ' + $('#grand-value').textContent);
  copy(lines.join('\n'));
}
async function deleteNote() {
  if (!await ask({ icon: '🗑', danger: true, title: t('Xoá ghi chú?'), ok: t('Xoá'),
    msg: t('Xoá ghi chú "{name}"? Không khôi phục được.', { name: noteTitle(current()) }) })) return;
  // Ghi nhớ đã xoá, để đồng bộ Drive không đưa ghi chú này trở lại
  (state.deleted ??= []).push({ id: state.currentId, at: Date.now() });
  state.notes = state.notes.filter((n) => n.id !== state.currentId);
  if (!state.notes.length) state.notes.push(newNote());
  if (dlg.open) dlg.close();
  openNote([...state.notes].sort((a, b) => b.updated - a.updated)[0].id);
  save(true);
}
async function clearLines() {
  if (isRO()) { roToast(); return; }
  if (!editor.value || !await ask({ icon: '🧹', danger: true, title: t('Xoá hết các dòng?'), ok: t('Xoá hết'),
    msg: t('Xoá hết các dòng của ghi chú này?') })) return;
  editor.focus();
  editor.select();
  if (!document.execCommand('delete')) { editor.value = ''; editor.dispatchEvent(new Event('input')); }
  toast(t('Đã xoá hết. Bấm Ctrl+Z / lắc máy để hoàn tác nếu cần'));
}
$('#btn-export').addEventListener('click', exportNote);
$('#btn-delete').addEventListener('click', deleteNote);

// Menu ⋮
const menu = $('#more-menu');
const closeMenu = () => { menu.hidden = true; };
$('#btn-more').addEventListener('click', (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; });
document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !e.target.closest('#more-menu, #btn-more')) closeMenu(); });
menu.addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  closeMenu();
  if (act === 'share') openShare();
  else if (act === 'rename') openRename();
  else if (act === 'export') exportNote();
  else if (act === 'clear') clearLines();
  else if (act === 'help') openHelp();
  else if (act === 'delete') deleteNote();
});

// Đổi tên ghi chú
const rename = $('#rename');
const renameInput = $('#rename-input');
function openRename() {
  if (isRO()) { roToast(); return; }
  renameInput.value = current().name || '';
  rename.showModal();
  renameInput.focus();
}
$('#note-title').addEventListener('click', openRename);
$('#rename-cancel').addEventListener('click', () => rename.close());
rename.addEventListener('close', () => {
  if (rename.returnValue !== 'ok') return;
  rename.returnValue = '';
  const n = current();
  n.name = renameInput.value.trim();
  n.updated = Date.now();
  render(); save();
});
// Hiện gọn ngày giờ của bản (giờ máy), mã đầy đủ để trong tooltip
$('#app-version').textContent = (() => {
  const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)/.exec(BUILD);
  if (!m) return 'dev';
  const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]));
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
})();
$('#app-version').title = BUILD;

// ---------- Khung nhìn khi bàn phím điện thoại bật (nhất là iOS) ----------
const vv = window.visualViewport;
function fitViewport() {
  if (!vv) return;
  const root = document.documentElement.style;
  root.setProperty('--app-h', vv.height + 'px');
  root.setProperty('--app-top', vv.offsetTop + 'px');
  const foot = document.querySelector('.bottom').offsetHeight;
  root.setProperty('--toast-bottom', (window.innerHeight - vv.height - vv.offsetTop + foot + 12) + 'px');
}
vv?.addEventListener('resize', () => { fitViewport(); render(); ensureCaretVisible(); });
vv?.addEventListener('scroll', fitViewport);
window.addEventListener('resize', render);
fitViewport();

// ---------- Tự động cập nhật ----------
let swReg;
let updating = false;
function offerUpdate(worker) {
  toast(t('Có phiên bản mới'), {
    label: t('Cập nhật'),
    run: () => {
      updating = true;
      save(true);
      worker.postMessage('SKIP_WAITING');
    },
  });
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    swReg = reg;
    if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w);
      });
    });
    // App trên điện thoại hay để mở lâu: mỗi lần quay lại thì kiểm tra bản mới
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updating) location.reload();
  });
}

$('#btn-check-update').addEventListener('click', async () => {
  if (!swReg) { toast(t('Chưa hỗ trợ cập nhật ở đây')); return; }
  try {
    await swReg.update();
    if (!swReg.installing && !swReg.waiting) toast(t('Bạn đang dùng bản mới nhất'), 'ok');
  } catch { toast(t('Không kiểm tra được, thử lại khi có mạng'), 'warn'); }
});

// Lưu ngay khi rời app (chuyển app, khoá máy, đóng tab)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(true); });
window.addEventListener('pagehide', () => save(true));
window.addEventListener('blur', () => save(true));

// App tự lưu nên không có nút Lưu. Ctrl+S / Cmd+S trên máy tính: lưu ngay (và chặn hộp "Lưu trang" của trình duyệt)
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return;
  e.preventDefault();
  current().text = editor.value;
  saveFailed = false; // người dùng chủ động lưu thì luôn báo lại nếu hỏng
  if (writeNow()) toast(t('Đã lưu'), 'ok');
});

// ---------- Ngôn ngữ ----------
// pref: 'auto' = theo ngôn ngữ của máy, hoặc 'vi' / 'en'
function setLang(pref) {
  state.settings.lang = pref === 'vi' || pref === 'en' ? pref : 'auto';
  applyLang(wantedLang());
  document.querySelector('#pad [data-alt="kq"] small').textContent = getLang() === 'en' ? 'ans' : 'kq';
  showBackupStatus();
  showDriveStatus();
  render();
}

// ---------- Khởi động ----------
setLang(state.settings.lang);
setKeyboard(state.settings.keyboard === 'text' ? 'text' : 'pad');
openNote(state.currentId, true);
writeNow();
requestPersist();
showDriveStatus(); // bật đồng bộ Drive thì hiện dải "Chạm để đồng bộ"
if (driveOn()) { drive.preload(); doSync(); } // còn đăng nhập thì đồng bộ ngay khi mở app
const hasShare = !!codeFromHash(location.hash);
const hasLive = !!live.fileIdFromHash(location.hash);
if (firstRun) {
  state.settings.seenHelp = true;
  writeNow();
  if (!hasShare && !hasLive) requestAnimationFrame(openHelp); // người mới mở link chia sẻ: hỏi nhận ghi chú trước
}
if (hasShare) requestAnimationFrame(checkShareLink);
if (hasLive) requestAnimationFrame(checkLiveLink);
