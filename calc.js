// Bộ máy tính cho Sổ Tính: mỗi dòng ghi chú được tính riêng.
//
// Hỗ trợ:
//   + - * / và × ÷ : x (nhân/chia kiểu Việt Nam), ( ), ^, %
//   150k = 150.000, 3tr = 3.000.000
//   chữ viết xen kẽ (bị bỏ qua khi tính), "Tiền điện: 350.000"
//   biến: "a = 5", dùng lại "a * 2"
//   "kq" / "ans" = kết quả dòng trước
//   dòng "Tổng" = cộng các dòng ngay phía trên (dừng ở dòng trống)
//   dòng bắt đầu bằng # hoặc // là ghi chú, không tính

export const FORMATS = {
  vn: { group: '.', decimal: ',', locale: 'vi-VN' },
  us: { group: ',', decimal: '.', locale: 'en-US' },
};

const WORD_START = /[\p{L}_]/u;
const WORD_CHAR = /[\p{L}\p{M}\p{N}_]/u;
const SUFFIX = /^(k|tr)(?![\p{L}\p{M}\p{N}_])/iu;
const TOTAL_LINE = /^\s*(tổng cộng|tong cong|tổng|tong|total|sum)\s*[:=]?\s*$/iu;
const ASSIGN = /^\s*([\p{L}_][\p{L}\p{M}\p{N}_]*)\s*=/u;
const COMMENT = /^\s*(#|\/\/)/;
const PREV_WORDS = new Set(['kq', 'ans']);
const OPS = {
  '+': '+', '-': '-', '−': '-', '–': '-',
  '*': '*', '×': '*', '·': '*',
  '/': '/', '÷': '/', ':': ':', '^': '^',
};

const isDigit = (c) => c >= '0' && c <= '9';

// Số đứng ngay sau các chữ này là một phần của nhãn, không phải số tiền:
// "Chi tiêu tháng 12", "Đợt 1 500tr", "ngày 10/12 ăn trưa 50k".
export const LABEL_WORDS = new Set([
  'tháng', 'thang', 'ngày', 'ngay', 'năm', 'nam', 'tuần', 'tuan', 'quý', 'quy',
  'đợt', 'dot', 'lần', 'lan', 'kỳ', 'ky', 'số', 'lớp', 'lop', 'phòng', 'phong',
  'tầng', 'bàn', 'căn', 'lô', 'khu', 'tổ', 'tập', 'tap',
  'bài', 'bai', 'câu', 'cau', 'chương', 'chuong', 'phần', 'vòng', 'vong', 'mục', 'muc',
  'month', 'day', 'year', 'week', 'quarter', 'room', 'floor', 'table', 'no', 'part',
  'round', 'phase', 'item', 'lot', 'unit', 'apt', 'chapter', 'page', 'grade', 'class',
]);
// Số nhãn có thể kèm dạng ngày: 12/2026, 10/12, 1-3
const LABEL_NUM = /^[ \t]*\d+(?:[/.\-]\d+)*(?![\p{L}\p{M}\p{N}_%])/u;

// Đọc một số, hiểu được cả dấu nhóm nghìn và dấu thập phân.
// Dấu nhóm chỉ được tính là nhóm nghìn khi theo sau đúng 3 chữ số,
// nên ở chế độ VN "1.500" = 1500 nhưng "1.5" vẫn = 1,5.
function readNumber(s, i, fmt) {
  let j = i;
  let out = '';
  let hasDec = false;
  while (j < s.length) {
    const c = s[j];
    if (isDigit(c)) { out += c; j++; continue; }
    if (c === '.' || c === ',') {
      let k = j + 1;
      while (k < s.length && isDigit(s[k])) k++;
      const n = k - j - 1;
      if (n === 0 || hasDec) break;
      if (c === fmt.group && n === 3 && out.length > 0) {
        out += s.slice(j + 1, k);
      } else {
        hasDec = true;
        out += '.' + s.slice(j + 1, k);
      }
      j = k;
      continue;
    }
    break;
  }
  return { value: parseFloat(out.startsWith('.') ? '0' + out : out), end: j };
}

function tokenize(s, fmt) {
  const t = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === ' ' || c === '\t') { i++; continue; }

    const startsNumber = isDigit(c) ||
      ((c === '.' || c === ',') && isDigit(s[i + 1] ?? '') && !isDigit(s[i - 1] ?? ''));
    if (startsNumber) {
      const r = readNumber(s, i, fmt);
      let v = r.value;
      i = r.end;
      const suf = SUFFIX.exec(s.slice(i));
      if (suf) {
        v *= suf[1].toLowerCase() === 'k' ? 1e3 : 1e6;
        i += suf[0].length;
      }
      if (s[i] === '%') { t.push({ type: 'num', v: v / 100, pct: true }); i++; }
      else t.push({ type: 'num', v });
      continue;
    }

    // "x" đứng riêng (2 x 3, 2x3) là phép nhân
    const next = s[i + 1] ?? ' ';
    if ((c === 'x' || c === 'X') && (isDigit(next) || !WORD_CHAR.test(next))) {
      t.push({ type: 'op', v: '*' });
      i++;
      continue;
    }

    if (WORD_START.test(c)) {
      let j = i + 1;
      while (j < s.length && WORD_CHAR.test(s[j])) j++;
      const word = s.slice(i, j);
      t.push({ type: 'word', v: word });
      i = j;
      if (LABEL_WORDS.has(word.toLowerCase())) {
        const m = LABEL_NUM.exec(s.slice(i));
        if (m) i += m[0].length; // số này thuộc về nhãn, bỏ qua khi tính
      }
      continue;
    }

    if (OPS[c]) { t.push({ type: 'op', v: OPS[c] }); i++; continue; }
    if (c === '(' || c === ')') { t.push({ type: c }); i++; continue; }
    if (c === '=') { t.push({ type: '=' }); i++; continue; }
    i++; // ký tự khác (đ, $, ...) bỏ qua
  }
  return t;
}

// Biến chữ thành giá trị (biến, kq) hoặc đánh dấu là chữ thường,
// rồi bỏ những dấu chỉ là trang trí: "Tiền điện: 300", "- Mua sữa 30k".
function clean(tokens, vars, prev) {
  const marked = tokens.map((tk) => {
    if (tk.type !== 'word') return tk;
    const key = tk.v.toLowerCase();
    if (vars.has(key)) return { type: 'num', v: vars.get(key) };
    if (PREV_WORDS.has(key) && prev != null) return { type: 'num', v: prev };
    return { type: 'text' };
  });

  const out = [];
  for (let k = 0; k < marked.length; k++) {
    const tk = marked[k];
    if (tk.type === 'text') continue;
    if (tk.type === 'op') {
      const left = marked[k - 1];
      const right = marked[k + 1];
      if (tk.v === ':' && (!left || left.type === 'text')) continue;
      if ((tk.v === '-' || tk.v === '+') && out.length === 0 && right && right.type === 'text') continue;
    }
    out.push(tk);
  }
  // Đang gõ dở "300 +" thì vẫn hiện 300
  while (out.length && out[out.length - 1].type === 'op') out.pop();
  return out;
}

function parse(tokens) {
  let p = 0;
  const peek = () => tokens[p];
  const isOp = (...ops) => peek() && peek().type === 'op' && ops.includes(peek().v);

  function expr() {
    let left = term();
    while (isOp('+', '-')) {
      const op = tokens[p++].v;
      const right = term();
      if (right.pct) left = { v: left.v * (1 + (op === '+' ? right.v : -right.v)) };
      else left = { v: op === '+' ? left.v + right.v : left.v - right.v };
    }
    return left;
  }
  function term() {
    let left = unary();
    while (isOp('*', '/', ':')) {
      const op = tokens[p++].v;
      const right = unary();
      left = { v: op === '*' ? left.v * right.v : left.v / right.v };
    }
    return left;
  }
  function unary() {
    if (isOp('-', '+')) {
      const op = tokens[p++].v;
      const r = unary();
      return { v: op === '-' ? -r.v : r.v, pct: r.pct };
    }
    return power();
  }
  function power() {
    const base = primary();
    if (isOp('^')) { p++; const e = unary(); return { v: Math.pow(base.v, e.v) }; }
    return base;
  }
  function primary() {
    const t = tokens[p];
    if (!t) throw new Error('end');
    if (t.type === 'num') { p++; return { v: t.v, pct: !!t.pct }; }
    if (t.type === '(') {
      p++;
      const r = expr();
      if (peek() && peek().type === ')') p++; // thiếu ")" ở cuối thì tự đóng
      return { v: r.v };
    }
    throw new Error('unexpected');
  }

  const r = expr();
  if (p !== tokens.length) throw new Error('trailing');
  return r.v;
}

// Thử tính cả dòng; nếu không được (vd. "Ngày 5 tiền điện 300 + 50")
// thì bỏ dần token ở đầu cho tới khi tính được.
function evalTokens(tokens) {
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type !== 'num' && t.type !== '(' && !(t.type === 'op' && (t.v === '-' || t.v === '+'))) continue;
    try { return parse(tokens.slice(i)); } catch { /* thử vị trí sau */ }
  }
  return null;
}

function evalLine(line, fmt, vars, prev) {
  const tokens = tokenize(line, fmt);
  const eq = tokens.findIndex((t) => t.type === '=');
  if (eq === -1) return evalTokens(clean(tokens, vars, prev));
  const right = evalTokens(clean(tokens.slice(eq + 1).filter((t) => t.type !== '='), vars, prev));
  if (right !== null) return right;
  return evalTokens(clean(tokens.slice(0, eq), vars, prev));
}

/**
 * Tính toàn bộ ghi chú.
 * @returns {{ lines: Array<{value: number|null, kind: 'value'|'total'|null}>, grand: number }}
 */
export function evaluate(text, formatKey = 'vn') {
  const fmt = FORMATS[formatKey] || FORMATS.vn;
  const vars = new Map();
  const lines = [];
  let prev = null;
  let grand = 0;

  for (const line of text.split('\n')) {
    if (COMMENT.test(line) || line.trim() === '') {
      lines.push({ value: null, kind: line.trim() === '' ? 'blank' : null });
      continue;
    }

    if (TOTAL_LINE.test(line)) {
      let sum = 0;
      for (let k = lines.length - 1; k >= 0; k--) {
        const l = lines[k];
        if (l.kind === 'blank' || l.kind === 'total') break;
        if (l.kind === 'value') sum += l.value;
      }
      lines.push({ value: sum, kind: 'total' });
      prev = sum;
      continue;
    }

    let value = evalLine(line, fmt, vars, prev);
    if (value !== null && !Number.isFinite(value)) value = NaN;
    else if (value !== null) value = Number(value.toPrecision(15));
    if (value === null) { lines.push({ value: null, kind: null }); continue; }

    const m = ASSIGN.exec(line);
    if (m && !Number.isNaN(value)) vars.set(m[1].toLowerCase(), value);

    if (Number.isNaN(value)) { lines.push({ value: NaN, kind: 'error' }); continue; }
    lines.push({ value, kind: 'value' });
    prev = value;
    grand += value;
  }
  return { lines, grand };
}

const formatters = {};
export function formatNumber(v, formatKey = 'vn') {
  if (!Number.isFinite(v)) return '—';
  if (Math.abs(v) < 1e-10) v = 0;
  const fmt = FORMATS[formatKey] || FORMATS.vn;
  formatters[formatKey] ??= new Intl.NumberFormat(fmt.locale, { maximumFractionDigits: 10 });
  return formatters[formatKey].format(v);
}
