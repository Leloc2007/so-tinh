// Sao lưu / khôi phục ghi chú bằng file .json.
// File được đưa qua bảng chia sẻ của điện thoại, nên người dùng lưu được lên
// Google Drive, iCloud Drive (Lưu vào Tệp), gửi Zalo/email cho chính mình...

const APP = 'so-tinh';
const FORMAT_VERSION = 1;

/** Tạo nội dung file sao lưu từ dữ liệu app. */
export function makeBackup(state, now = Date.now()) {
  return {
    app: APP,
    version: FORMAT_VERSION,
    exportedAt: now,
    notes: state.notes.map(({ id, text, name, updated }) => ({ id, text, name, updated })),
  };
}

/** Tên file, vd. SoTinh-saoluu-2026-12-10.json */
export function backupFileName(now = new Date()) {
  const d = now.toISOString().slice(0, 10);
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
  return { exportedAt: data.exportedAt || 0, notes };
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
      state.notes.push(n);
      byId.set(n.id, n);
      added++;
    } else if ((b.updated || 0) > (local.updated || 0) && (b.text !== local.text || b.name !== local.name)) {
      local.text = b.text;
      if (b.name) local.name = b.name; else delete local.name;
      local.updated = b.updated;
      updated++;
    } else {
      same++;
    }
  }
  return { added, updated, same };
}
