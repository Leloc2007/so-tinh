// Sao lưu / khôi phục ghi chú bằng file .json.
// File được đưa qua bảng chia sẻ của điện thoại, nên người dùng lưu được lên
// Google Drive, iCloud Drive (Lưu vào Tệp), gửi Zalo/email cho chính mình...

const APP = 'so-tinh';
const FORMAT_VERSION = 1;

/** Tạo nội dung file sao lưu từ dữ liệu app. */
/** Ghi chú trống: không có chữ nào và không đặt tên. Không lưu, không sao lưu, không đồng bộ. */
export const isEmptyNote = (n) => !n.text.trim() && !(n.name && n.name.trim());

export function makeBackup(state, now = Date.now()) {
  return {
    app: APP,
    version: FORMAT_VERSION,
    exportedAt: now,
    notes: state.notes.filter((n) => !isEmptyNote(n)).map(({ id, text, name, updated, ro, live }) => {
      const o = { id, text, name, updated };
      if (ro) o.ro = true;
      if (live?.fileId) o.live = { fileId: live.fileId, role: live.role }; // ghi chú sửa chung (live.js)
      return o;
    }),
    deleted: (state.deleted || []).map(({ id, at }) => ({ id, at })),
  };
}

const noteKey = (n) => `${n.id}\u0000${n.updated}\u0000${n.name || ''}\u0000${n.text}`;
/** Hai bộ dữ liệu có cùng ghi chú và cùng danh sách đã xoá không. */
export function sameContent(a, b) {
  const ka = a.notes.map(noteKey).sort().join('\u0001') + '|' + (a.deleted || []).map((d) => d.id + ':' + d.at).sort().join(',');
  const kb = b.notes.map(noteKey).sort().join('\u0001') + '|' + (b.deleted || []).map((d) => d.id + ':' + d.at).sort().join(',');
  return ka === kb;
}

/**
 * Đồng bộ 2 chiều giữa máy này (state) và bản trên mây (remote).
 * - Ghi chú có ở một bên: thêm vào bên kia
 * - Ghi chú có ở cả hai: giữ bản sửa gần đây hơn
 * - Ghi chú đã xoá (ghi trong `deleted`) sau lần sửa cuối: xoá ở cả hai bên,
 *   để ghi chú đã xoá trên máy này không bị máy khác đồng bộ ngược lại
 * Sửa trực tiếp `state`; trả về true nếu ghi chú trên máy này thay đổi.
 */
export function mergeSync(state, remote) {
  const before = makeBackup(state);

  const deleted = new Map();
  for (const d of [...(state.deleted || []), ...(remote.deleted || [])]) {
    if (d && typeof d.id === 'string') deleted.set(d.id, Math.max(deleted.get(d.id) || 0, d.at || 0));
  }

  const notes = new Map();
  for (const n of [...state.notes, ...(remote.notes || [])]) {
    if (!n || typeof n.id !== 'string' || typeof n.text !== 'string') continue;
    const cur = notes.get(n.id);
    if (!cur || (n.updated || 0) > (cur.updated || 0)) notes.set(n.id, n);
  }

  const merged = [];
  for (const n of notes.values()) {
    const delAt = deleted.get(n.id);
    if (delAt && delAt >= (n.updated || 0)) continue; // đã xoá sau lần sửa cuối
    if (isEmptyNote(n) && n.id !== state.currentId) continue; // ghi chú trống thì bỏ (trừ ghi chú đang mở)
    const out = { id: n.id, text: n.text, updated: n.updated || 0 };
    if (n.name) out.name = n.name;
    if (n.ro) out.ro = true; // ghi chú chỉ đọc (nhận từ người khác)
    // giữ vị trí cuộn / con trỏ của máy này
    const local = state.notes.find((x) => x.id === n.id);
    // Ghi chú sửa chung: giữ mã file; bản chung lần trước (base) chỉ giữ khi chữ trên máy này không đổi,
    // để bản cũ từ máy khác của mình không bị coi là "vừa sửa" rồi ghi đè lên người khác
    const lv = n.live?.fileId ? n.live : local?.live?.fileId ? local.live : null;
    if (lv) {
      out.live = { fileId: lv.fileId, role: lv.role };
      if (local?.live?.fileId === lv.fileId && local.text === out.text) {
        for (const k of ['base', 'baseName', 'ver', 'at']) if (k in local.live) out.live[k] = local.live[k];
      }
    }
    if (local && 'scroll' in local) out.scroll = local.scroll;
    if (local && 'caret' in local) out.caret = local.caret;
    merged.push(out);
  }
  // Giữ thứ tự cũ cho ghi chú đã có, ghi chú mới thêm vào cuối
  const order = new Map(state.notes.map((n, i) => [n.id, i]));
  merged.sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9));

  // Danh sách đã xoá chỉ cần nhớ 90 ngày
  const cutoff = Date.now() - 90 * 864e5;
  state.deleted = [...deleted].filter(([, at]) => at > cutoff).map(([id, at]) => ({ id, at }));
  state.notes = merged;
  return !sameContent(before, makeBackup(state));
}

/** Tên file, vd. SoTinh-saoluu-2026-12-10.json */
export function backupFileName(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const d = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
  return `SoTinh-saoluu-${d}.json`;
}

/** Đọc file sao lưu; báo lỗi nếu không phải file của Sổ Tính. */
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('not-json');
  }
  if (!data || data.app !== APP || !Array.isArray(data.notes)) throw new Error('not-backup');
  const notes = data.notes.filter((n) => n && typeof n.id === 'string' && typeof n.text === 'string');
  return { exportedAt: data.exportedAt || 0, notes, share: data.share === true };
}

/**
 * Gộp ghi chú từ bản sao lưu vào dữ liệu hiện có, không làm mất ghi chú nào:
 * - ghi chú chưa có trên máy: thêm vào
 * - ghi chú đã có: giữ bản sửa gần đây hơn
 * - ghi chú trên máy không có trong bản sao lưu: giữ nguyên
 */
export function mergeBackup(state, backup) {
  let added = 0, updated = 0, same = 0;
  const byId = new Map(state.notes.map((n) => [n.id, n]));
  for (const b of backup.notes) {
    const local = byId.get(b.id);
    if (!local) {
      const n = { id: b.id, text: b.text, updated: b.updated || Date.now() };
      if (b.name) n.name = b.name;
      if (b.ro) n.ro = true;
      if (b.live?.fileId) n.live = { fileId: b.live.fileId, role: b.live.role };
      state.notes.push(n);
      byId.set(n.id, n);
      added++;
    } else if ((b.updated || 0) > (local.updated || 0) && (b.text !== local.text || b.name !== local.name)) {
      local.text = b.text;
      if (b.name) local.name = b.name; else delete local.name;
      local.updated = b.updated;
      if (local.live) { delete local.live.base; delete local.live.ver; } // để lần đồng bộ chung sau lấy bản trên Drive
      updated++;
    } else {
      same++;
    }
  }
  return { added, updated, same };
}
