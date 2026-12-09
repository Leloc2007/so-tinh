import { evaluate, formatNumber } from './calc.js';

// "__BUILD__" được GitHub Actions thay bằng mã commit khi đưa lên web.
const BUILD = '__BUILD__';
const STORE_KEY = 'sotinh.v1';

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

const $ = (s) => document.querySelector(s);
const editor = $('#editor');
const mirror = $('#mirror');
const results = $('#results');
const sheet = $('#sheet');
const scroller = $('#scroller');

// ---------- Lưu trữ ----------
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const newNote = (text = '') => ({ id: uid(), text, updated: Date.now() });

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s && Array.isArray(s.notes) && s.notes.length) {
      s.settings ??= { format: 'vn' };
      if (!s.notes.some((n) => n.id === s.currentId)) s.currentId = s.notes[0].id;
      return s;
    }
  } catch { /* dữ liệu hỏng thì tạo mới */ }
  const first = newNote(WELCOME);
  return { notes: [first], currentId: first.id, settings: { format: 'vn' } };
}

let state = load();
let saveTimer;
function save(now = false) {
  clearTimeout(saveTimer);
  const write = () => localStorage.setItem(STORE_KEY, JSON.stringify(state));
  if (now) write(); else saveTimer = setTimeout(write, 300);
}
const current = () => state.notes.find((n) => n.id === state.currentId);
const fmt = () => state.settings.format;

function noteTitle(n) {
  const line = n.text.split('\n').find((l) => l.trim()) || '';
  return line.replace(/^\s*(#|\/\/)\s*/, '').trim().slice(0, 60) || 'Ghi chú trống';
}

// ---------- Vẽ kết quả ----------
let lastLines = [];

function render() {
  const text = editor.value;
  const { lines, grand } = evaluate(text, fmt());
  lastLines = lines;

  // 1. Tạo nhãn kết quả và đo độ rộng để chừa cột bên phải
  results.textContent = '';
  const els = [];
  let maxW = 0;
  lines.forEach((l, i) => {
    if (l.value === null) return;
    const b = document.createElement('button');
    b.className = 'res' + (l.kind === 'total' ? ' total' : '') + (l.kind === 'error' ? ' error' : '');
    b.textContent = l.kind === 'error' ? 'lỗi' : formatNumber(l.value, fmt());
    b.dataset.copy = l.kind === 'error' ? '' : b.textContent;
    b.style.maxWidth = 'none';
    results.append(b);
    els.push([i, b]);
    maxW = Math.max(maxW, b.offsetWidth);
  });
  const reserve = Math.min(Math.max(maxW + 8, 72), sheet.clientWidth * 0.45);
  sheet.style.setProperty('--reserve', reserve + 'px');
  for (const [, b] of els) b.style.maxWidth = '';

  // 2. Dựng bản sao văn bản để biết mỗi dòng nằm ở độ cao nào (kể cả khi xuống dòng)
  mirror.textContent = '';
  const frag = document.createDocumentFragment();
  for (const ln of text.split('\n')) {
    const d = document.createElement('div');
    d.textContent = ln || '​';
    frag.append(d);
  }
  mirror.append(frag);
  const rows = mirror.children;
  for (const [i, b] of els) b.style.top = rows[i].offsetTop + 'px';

  editor.style.height = Math.max(mirror.offsetHeight, scroller.clientHeight) + 'px';

  $('#grand-value').textContent = formatNumber(grand, fmt());
  $('#note-title').textContent = noteTitle(current());
}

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

function openNote(id) {
  state.currentId = id;
  editor.value = current().text;
  scroller.scrollTop = 0;
  render();
  save();
}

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
function toast(msg, action) {
  const t = $('#toast');
  t.textContent = msg;
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = action.run;
    t.append(b);
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  if (!action) toastTimer = setTimeout(() => { t.hidden = true; }, 1800);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.append(ta); ta.select();
    document.execCommand('copy'); ta.remove();
  }
  toast('Đã chép ' + (text.length > 30 ? 'nội dung' : text));
}

results.addEventListener('click', (e) => {
  const b = e.target.closest('.res');
  if (b && b.dataset.copy) copy(b.dataset.copy);
});
$('#grand').addEventListener('click', () => copy($('#grand-value').textContent));

// ---------- Phím phép tính ----------
function insert(str) {
  if (document.activeElement !== editor) editor.focus();
  if (!document.execCommand('insertText', false, str)) {
    editor.setRangeText(str, editor.selectionStart, editor.selectionEnd, 'end');
    editor.dispatchEvent(new Event('input'));
  }
}

const keys = $('#keys');
// Giữ bàn phím điện thoại không bị đóng khi bấm phím phép tính
keys.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
keys.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.op) {
    const before = editor.value.slice(0, editor.selectionStart);
    const needSpace = before.length && !/\s$/.test(before);
    insert((needSpace ? ' ' : '') + b.dataset.op + ' ');
  } else if (b.dataset.ins) {
    insert(b.dataset.ins);
  }
});

// Đổi bàn phím: số (có dấu chấm/phẩy) <-> chữ
const kbdBtn = $('#btn-kbd');
function setKeyboard(mode) {
  state.settings.keyboard = mode;
  editor.inputMode = mode === 'num' ? 'decimal' : 'text';
  kbdBtn.textContent = mode === 'num' ? 'abc' : '123';
  save();
}
kbdBtn.addEventListener('click', () => {
  setKeyboard(state.settings.keyboard === 'num' ? 'text' : 'num');
  if (document.activeElement === editor) { editor.blur(); editor.focus(); }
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
    const t = document.createElement('span'); t.className = 't'; t.textContent = noteTitle(n);
    const v = document.createElement('span'); v.className = 'v';
    v.textContent = formatNumber(evaluate(n.text, fmt()).grand, fmt());
    const d = document.createElement('span'); d.className = 'd';
    d.textContent = new Date(n.updated).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
    b.append(t, v, d);
    b.onclick = () => { openNote(n.id); closeDrawer(); };
    li.append(b);
    list.append(li);
  }
  drawer.classList.add('open');
  backdrop.hidden = false;
}
function closeDrawer() { drawer.classList.remove('open'); backdrop.hidden = true; }

function createNote() {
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
  $('#row-install').hidden = isStandalone();
  dlg.showModal();
});
dlg.addEventListener('change', (e) => {
  if (e.target.name === 'format') { state.settings.format = e.target.value; render(); save(); }
  if (e.target.name === 'theme') { applyTheme(e.target.value); save(); }
});

// ---------- Giao diện sáng / tối ----------
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme(theme = 'auto') {
  state.settings.theme = theme;
  if (theme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  // Màu thanh trạng thái điện thoại khớp với thanh trên của app
  const surface = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim();
  document.querySelector('meta[name=theme-color]').setAttribute('content', surface || '#ffffff');
}
darkQuery.addEventListener('change', () => applyTheme(state.settings.theme));
applyTheme(state.settings.theme);

// ---------- Hướng dẫn sử dụng ----------
const help = $('#help');
const openHelp = () => { if (dlg.open) dlg.close(); help.showModal(); help.scrollTop = 0; };
$('#btn-help').addEventListener('click', openHelp);
$('#btn-help-settings').addEventListener('click', openHelp);
$('#btn-sample').addEventListener('click', () => {
  help.close();
  const n = newNote(WELCOME);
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
  banner.hidden = isStandalone() || state.settings.installDismissed || !canOffer;
  requestAnimationFrame(render);
}

function showInstallGuide() {
  const kind = isInApp ? 'inapp' : isIOS ? 'ios' : isAndroid ? 'android' : 'desktop';
  for (const g of document.querySelectorAll('#install-guide .guide')) g.hidden = g.dataset.for !== kind;
  if (dlg.open) dlg.close();
  $('#install-guide').showModal();
}

async function install() {
  if (isStandalone()) { toast('Sổ Tính đã được cài trên máy này'); return; }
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
  toast('Đã cài Sổ Tính lên máy');
});

$('#btn-install-banner').addEventListener('click', install);
$('#btn-install-settings').addEventListener('click', install);
$('#btn-install-dismiss').addEventListener('click', () => {
  state.settings.installDismissed = true;
  save();
  updateBanner();
  toast('Có thể cài lại trong ⚙ Cài đặt');
});
$('#btn-copy-link').addEventListener('click', () => copy(location.href.split('#')[0]));
updateBanner();
$('#btn-export').addEventListener('click', () => {
  const lines = editor.value.split('\n').map((ln, i) => {
    const l = lastLines[i];
    return l && l.value !== null && l.kind !== 'error' ? `${ln}  → ${formatNumber(l.value, fmt())}` : ln;
  });
  copy(lines.join('\n'));
});
$('#btn-delete').addEventListener('click', () => {
  if (!confirm('Xoá ghi chú "' + noteTitle(current()) + '"? Không khôi phục được.')) return;
  state.notes = state.notes.filter((n) => n.id !== state.currentId);
  if (!state.notes.length) state.notes.push(newNote());
  dlg.close();
  openNote([...state.notes].sort((a, b) => b.updated - a.updated)[0].id);
  save(true);
});
$('#app-version').textContent = BUILD.startsWith('__') ? 'dev' : BUILD;

// ---------- Khung nhìn khi bàn phím điện thoại bật (nhất là iOS) ----------
const vv = window.visualViewport;
function fitViewport() {
  if (!vv) return;
  const root = document.documentElement.style;
  root.setProperty('--app-h', vv.height + 'px');
  root.setProperty('--app-top', vv.offsetTop + 'px');
  root.setProperty('--toast-bottom', (window.innerHeight - vv.height - vv.offsetTop + 120) + 'px');
}
vv?.addEventListener('resize', () => { fitViewport(); render(); ensureCaretVisible(); });
vv?.addEventListener('scroll', fitViewport);
window.addEventListener('resize', render);
fitViewport();

// ---------- Tự động cập nhật ----------
let swReg;
let updating = false;
function offerUpdate(worker) {
  toast('Có phiên bản mới', {
    label: 'Cập nhật',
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
  if (!swReg) { toast('Chưa hỗ trợ cập nhật ở đây'); return; }
  try {
    await swReg.update();
    if (!swReg.installing && !swReg.waiting) toast('Bạn đang dùng bản mới nhất');
  } catch { toast('Không kiểm tra được, thử lại khi có mạng'); }
});

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(true); });
window.addEventListener('pagehide', () => save(true));

// ---------- Khởi động ----------
setKeyboard(state.settings.keyboard || 'text');
openNote(state.currentId);
