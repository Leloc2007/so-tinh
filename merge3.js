// Gộp 3 bản theo từng dòng (dùng cho ghi chú sửa chung).
// base   = bản chung lần trước cả hai cùng thấy
// mine   = bản trên máy này (có thể đã sửa)
// theirs = bản mới nhất trên Google Drive (người kia có thể đã sửa)
// Chỗ chỉ một bên sửa: lấy bên đó. Hai bên sửa cùng một chỗ khác nhau: giữ cả hai
// (dòng của người kia trước, dòng của mình sau) để không mất chữ của ai.

/** Ghép dòng của a với dòng của b (dãy con chung dài nhất). Trả về m: m[i] = vị trí trong b, -1 nếu không ghép. */
function lcsMatch(a, b) {
  const n = a.length, m = b.length;
  const match = new Array(n).fill(-1);
  // Bỏ phần đầu và phần cuối giống nhau cho nhanh
  let s = 0;
  while (s < n && s < m && a[s] === b[s]) { match[s] = s; s++; }
  let e = 0;
  while (e < n - s && e < m - s && a[n - 1 - e] === b[m - 1 - e]) { match[n - 1 - e] = m - 1 - e; e++; }
  const an = n - s - e, bm = m - s - e;
  if (!an || !bm) return match;
  if (an * bm > 4_000_000) return match; // quá dài: chỉ ghép đầu/cuối
  const w = bm + 1;
  const dp = new Uint32Array((an + 1) * w);
  for (let i = an - 1; i >= 0; i--) {
    for (let j = bm - 1; j >= 0; j--) {
      dp[i * w + j] = a[s + i] === b[s + j] ? dp[(i + 1) * w + j + 1] + 1 : Math.max(dp[(i + 1) * w + j], dp[i * w + j + 1]);
    }
  }
  let i = 0, j = 0;
  while (i < an && j < bm) {
    if (a[s + i] === b[s + j]) { match[s + i] = s + j; i++; j++; }
    else if (dp[(i + 1) * w + j] >= dp[i * w + j + 1]) i++;
    else j++;
  }
  return match;
}

const same = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);

/** Gộp 3 bản chữ, trả về bản đã gộp. */
export function merge3(base, mine, theirs) {
  if (mine === theirs) return mine;
  if (mine === base) return theirs;
  if (theirs === base) return mine;
  const B = base.split('\n'), M = mine.split('\n'), T = theirs.split('\n');
  const bm = lcsMatch(B, M), bt = lcsMatch(B, T);
  const out = [];
  let i = 0, j = 0, k = 0;
  for (;;) {
    while (i < B.length && bm[i] === j && bt[i] === k) { out.push(B[i]); i++; j++; k++; }
    if (i >= B.length && j >= M.length && k >= T.length) break;
    let i2 = i;
    while (i2 < B.length && (bm[i2] < j || bt[i2] < k)) i2++;
    const j2 = i2 < B.length ? bm[i2] : M.length;
    const k2 = i2 < B.length ? bt[i2] : T.length;
    const b = B.slice(i, i2), m = M.slice(j, j2), t = T.slice(k, k2);
    if (same(m, b)) out.push(...t);
    else if (same(t, b)) out.push(...m);
    else if (same(m, t)) out.push(...m);
    else out.push(...t, ...m);
    i = i2; j = j2; k = k2;
  }
  return out.join('\n');
}
