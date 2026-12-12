// Ngôn ngữ giao diện. Khoá là câu tiếng Việt gốc, giá trị là bản tiếng Anh.
// Chữ trong HTML được dịch tự động nếu khớp một khoá ở đây;
// trang Hướng dẫn và Cài đặt app có sẵn hai bản (data-lang="vi" / "en").

const EN = {
  // Thanh trên, menu
  'Danh sách ghi chú': 'Notes',
  'Đổi tên ghi chú': 'Rename note',
  'Chia sẻ ghi chú': 'Share note',
  'Người nhận được': 'Recipient can',
  '🔒 Chỉ đọc': '🔒 View only',
  '✏️ Chỉnh sửa': '✏️ Edit',
  'Ghi chú này chỉ đọc nên chỉ gửi đi được dạng chỉ đọc.': 'This note is view-only, so it can only be shared as view-only.',
  'Người nhận chỉ xem được. Muốn sửa thì họ phải tạo bản sao riêng.': 'They can only view it. To change it they make their own copy.',
  'Người nhận sửa được bản của họ. Bản gốc không bị ảnh hưởng.': 'They can edit their copy. The original is not affected.',
  '🔒 Chỉ đọc: chỉ xem, muốn sửa thì tạo bản sao': '🔒 View only: to change it, make a copy',
  '✏️ Được chỉnh sửa bản của mình': '✏️ You can edit your copy',
  'Ghi chú chỉ đọc. Bấm "Tạo bản sao để sửa" để sửa được.': 'View-only note. Tap "Make a copy to edit" to change it.',
  '{name} (bản sao)': '{name} (copy)',
  'Đã tạo bản sao, giờ sửa được rồi': 'Copy made, you can edit it now',
  'Chỉ đọc': 'View only',
  '· Ghi chú được chia sẻ': '· Shared note',
  'Tạo bản sao để sửa': 'Make a copy to edit',

  // Ghi chú sửa chung (Google Drive)
  'Sửa chung': 'Edit together',
  'Như Google Sheet: ai sửa thì bên kia cũng thấy. Người nhận cần tài khoản Google': 'Like Google Sheets: edits show up for both of you. They need a Google account',
  'Người nhận mở link, đăng nhập Google bằng đúng Gmail này là thấy ghi chú. Ghi chú được lưu thành một file trong Google Drive của bạn.': 'They open the link and sign in to Google with this address to see the note. The note is saved as a file in your Google Drive.',
  'Mời': 'Invite',
  '👥 Ghi chú chung đang tạm dừng': '👥 Shared note paused',
  'Kết nối': 'Connect',
  '👥 Không mở được ghi chú chung (đã bị xoá hoặc ngừng chia sẻ)': '👥 Can\'t open the shared note (deleted or no longer shared)',
  'Mở lại': 'Reopen',
  '👥 Chưa cập nhật được (mất mạng?), đang thử lại': '👥 Couldn\'t update (offline?), retrying',
  'bạn là chủ': 'you own it',
  'chỉ xem': 'view only',
  'được sửa': 'can edit',
  '👥 Ghi chú chung · {who}': '👥 Shared note · {who}',
  'Mời thêm': 'Invite',
  'Chọn ghi chú rồi bấm Select': 'Pick the note, then tap Select',
  'Chưa chọn ghi chú nên chưa mở được': 'No note picked, so it wasn\'t opened',
  'Gmail {email} chưa được mời vào ghi chú này': '{email} hasn\'t been invited to this note',
  'Không mở được khung chọn file của Google Drive (mất mạng?)': 'Couldn\'t open the Google Drive picker (offline?)',
  'Nhập Gmail của người được cùng sửa "{name}".': 'Enter the Gmail of the person who can edit "{name}" with you.',
  'Nhập Gmail của người được xem "{name}". Bạn sửa thì bên họ tự cập nhật.': 'Enter the Gmail of the person who can view "{name}". Your edits update on their side.',
  'Gmail chưa đúng, nhập lại giúp nhé': 'That email doesn\'t look right',
  'Đang chia sẻ qua Google Drive...': 'Sharing through Google Drive...',
  'Không chia sẻ được cho {email}. Địa chỉ này có tài khoản Google chưa?': 'Couldn\'t share with {email}. Does it have a Google account?',
  'Không chia sẻ được (mất mạng?). Thử lại sau nhé': 'Couldn\'t share (offline?). Try again later',
  'Mời bạn cùng sửa ghi chú "{name}" trong Sổ Tính. Mở link rồi đăng nhập Google bằng {email}:': 'Let\'s edit "{name}" together in Sổ Tính. Open the link and sign in to Google with {email}:',
  'Mời bạn xem ghi chú "{name}" trong Sổ Tính, tự cập nhật khi mình sửa. Mở link rồi đăng nhập Google bằng {email}:': 'Here is "{name}" in Sổ Tính, it updates when I edit it. Open the link and sign in to Google with {email}:',
  'Đã mời {email}': '{email} invited',
  'Để sau': 'Later',
  'Gửi link cho họ qua Zalo, Messenger... Họ mở link, đăng nhập Google bằng {email} là thấy ghi chú này.': 'Send them the link by chat. They open it and sign in to Google with {email} to see this note.',
  'Ghi chú chung này đã có trong máy': 'This shared note is already here',
  'Bạn được mời xem hoặc cùng sửa một ghi chú Sổ Tính lưu trên Google Drive. Đăng nhập Google bằng đúng Gmail được mời để mở.': 'You were invited to view or edit a Sổ Tính note saved in Google Drive. Sign in to Google with the invited address to open it.',
  'Anh/chị đang mở trong Zalo/Facebook: nên bấm ⋯ → Mở bằng trình duyệt rồi mở lại link.': 'You are inside Zalo/Facebook: tap ⋯ → Open in browser, then open the link again.',
  'Mở ghi chú chung': 'Open shared note',
  'Đăng nhập Google': 'Sign in to Google',
  'Không mở được ghi chú chung (mất mạng?)': 'Couldn\'t open the shared note (offline?)',
  'Đã mở ghi chú chung "{name}"': 'Opened shared note "{name}"',

  'Gửi link': 'Send link',
  'Người nhận bấm vào link là ghi chú được thêm vào Sổ Tính của họ': 'When they open the link, the note is added to their Sổ Tính',
  'Gửi file': 'Send file',
  'Hợp với ghi chú dài. Người nhận mở Sổ Tính → ⚙ → Khôi phục từ file': 'Good for long notes. They open Sổ Tính → ⚙ → Restore from file',
  'Gửi dạng chữ': 'Send as text',
  'Kèm kết quả từng dòng và tổng, ai cũng đọc được, không cần app': 'With each result and the total, readable by anyone, no app needed',
  'Ghi chú đang trống, chưa có gì để chia sẻ': 'This note is empty, nothing to share',
  'Đã tải file về máy (thư mục Download). Gửi file đó cho người nhận': 'File downloaded (Download folder). Send that file to them',
  'Ghi chú dài quá để gửi bằng link, chuyển sang gửi file': 'Note too long for a link, sending a file instead',
  'Gửi bạn ghi chú "{name}" trong Sổ Tính. Bấm link để thêm vào máy:': 'Here is the note "{name}" from Sổ Tính. Open the link to add it:',
  'Ghi chú này đã có trong máy': 'You already have this note',
  '"{name}" · {count} dòng': '"{name}" · {count} lines',
  'Anh/chị đang mở trong Zalo/Facebook: ghi chú chỉ lưu trong trình duyệt của Zalo/Facebook. Nên bấm ⋯ → Mở bằng trình duyệt rồi mở lại link.': 'You are inside Zalo/Facebook: the note would only be kept in their browser. Tap ⋯ → Open in browser, then open the link again.',
  'Nhận ghi chú được chia sẻ': 'Note shared with you',
  'Thêm vào Sổ Tính': 'Add to Sổ Tính',
  'Đã thêm ghi chú "{name}"': 'Added note "{name}"',
  'Trình duyệt này cũ quá, chưa mở được link chia sẻ': 'This browser is too old to open share links',
  'Link chia sẻ bị hỏng hoặc thiếu': 'The share link is broken or incomplete',

  'Ghi chú mới': 'New note',
  'Lưu': 'Save',
  'Cài đặt': 'Settings',
  'Thêm thao tác': 'More',
  'Chép cả ghi chú': 'Copy whole note',
  'Xoá hết các dòng': 'Clear all lines',
  'Hướng dẫn sử dụng': 'How to use',
  'Xoá ghi chú này': 'Delete this note',

  // Gợi ý cài app
  'Cài Sổ Tính như app': 'Install Sổ Tính as an app',
  'Mở nhanh, dùng cả khi mất mạng': 'Opens fast, works offline',
  'Ẩn gợi ý cài đặt': 'Hide install tip',

  // Trang tính
  'Ví dụ: 350000 Tiền điện': 'e.g. 350000 Electricity',
  'Nội dung ghi chú': 'Note content',
  'Chọn bàn phím': 'Choose keyboard',
  'Ẩn / hiện bàn phím': 'Show / hide keypad',
  'Chép tổng': 'Copy total',
  'Tổng:': 'Total:',

  // Bàn phím số
  'xoá dòng': 'clear',
  'Xoá lùi, giữ để xoá dòng': 'Backspace, hold to clear the line',
  'Xuống dòng, giữ để gõ dấu bằng': 'New line, hold for equals sign',
  'Nhân, giữ để mở ngoặc': 'Multiply, hold for (',
  'Chia, giữ để gõ phần trăm': 'Divide, hold for %',
  'Cộng, giữ để đóng ngoặc': 'Add, hold for )',
  'Trừ, giữ để gõ kq': 'Subtract, hold for ans',
  'Dấu thập phân, giữ để gõ k': 'Decimal point, hold for k',
  'Lùi con trỏ, giữ để về đầu dòng': 'Cursor left, hold for line start',
  'Tiến con trỏ, giữ để tới cuối dòng': 'Cursor right, hold for line end',

  // Ngăn kéo
  'Ghi chú': 'Notes',
  '+ Mới': '+ New',

  // Cài đặt
  'Kiểu số': 'Number format',
  '1.234.567,89 (Việt Nam)': '1.234.567,89 (Vietnamese)',
  '1,234,567.89 (Quốc tế)': '1,234,567.89 (International)',
  'Giao diện': 'Theme',
  'Theo máy': 'System',
  'Sáng': 'Light',
  'Tối': 'Dark',
  'Ngôn ngữ': 'Language',
  'Cài ứng dụng lên điện thoại / máy tính': 'Install the app on phone / computer',
  'Chép toàn bộ ghi chú này': 'Copy this whole note',
  'Phiên bản': 'Version',
  'Kiểm tra cập nhật': 'Check for updates',
  'Xong': 'Done',

  // Hộp thoại
  'Cài Sổ Tính': 'Install Sổ Tính',
  'Chép đường link': 'Copy link',
  'Đã hiểu': 'Got it',
  'Mở ghi chú ví dụ': 'Open sample note',
  'Đóng': 'Close',
  'Tên ghi chú': 'Note name',
  'Ví dụ: Phí tháng 12': 'e.g. December fees',
  'Để trống thì lấy dòng đầu tiên làm tên.': 'Leave empty to use the first line as the name.',
  'Huỷ': 'Cancel',

  // Thông báo trong app
  'Ghi chú trống': 'Empty note',
  'Đã chép': 'Copied',
  'nội dung': 'the text',
  'Đã lưu': 'Saved',
  '⚠ Trình duyệt trong Zalo/Facebook có thể xoá ghi chú khi đóng. Hãy mở bằng Chrome/Safari.':
    '⚠ The Zalo/Facebook browser may erase your notes when closed. Open in Chrome/Safari instead.',
  '⚠ Trình duyệt này không lưu được ghi chú (có thể đang ở chế độ ẩn danh).':
    '⚠ This browser cannot save notes (private mode?).',
  'Cách khắc phục': 'How to fix',

  // Đồng bộ Google Drive
  'Bật tự đồng bộ với Google Drive': 'Turn on Google Drive sync',
  'Đồng bộ ngay': 'Sync now',
  'Tắt đồng bộ': 'Turn off sync',
  '☁ Chạm để đồng bộ với Google Drive': '☁ Tap to sync with Google Drive',
  'Đồng bộ': 'Sync',
  'Chưa bật. Ghi chú sẽ tự lưu vào file SoTinh-dongbo.json trong Drive của bạn, dùng chung được giữa điện thoại và máy tính.':
    'Off. Notes will be saved to SoTinh-dongbo.json in your Drive and shared between your phone and computer.',
  'Đang đồng bộ...': 'Syncing...',
  'Đã đồng bộ lúc {time}': 'Synced at {time}',
  'Đang bật, chạm "Đồng bộ ngay" để tiếp tục': 'On, tap "Sync now" to continue',
  'Không đồng bộ được (mất mạng?). Ghi chú vẫn được lưu trên máy.': "Couldn't sync (offline?). Notes are still saved on this device.",
  'Đã bật đồng bộ Google Drive': 'Google Drive sync is on',
  'Chưa cấp quyền Google Drive': 'Google Drive access was not granted',
  'Trình duyệt chặn cửa sổ đăng nhập Google. Chạm lại lần nữa.': 'The browser blocked the Google sign-in window. Tap again.',
  'Tắt đồng bộ Google Drive trên máy này? Ghi chú trên máy và file trong Drive vẫn được giữ.':
    'Turn off Google Drive sync on this device? Notes here and the file in Drive are kept.',
  'Đã cập nhật ghi chú từ Google Drive': 'Notes updated from Google Drive',

  // Hộp thoại
  'Đồng ý': 'OK',
  'Đăng nhập Google của bạn': 'Sign in with your Google account',
  'Tiếp tục': 'Continue',
  'Ghi chú sẽ lưu vào Google Drive của chính bạn. Sổ Tính chỉ thấy file do nó tạo, không ai khác xem được ghi chú của bạn.':
    'Notes are saved to your own Google Drive. Sổ Tính only sees the file it creates; nobody else can read your notes.',
  'Tắt đồng bộ?': 'Turn off sync?',
  'Khôi phục ghi chú?': 'Restore notes?',
  'Khôi phục': 'Restore',
  'Dữ liệu có thể bị mất': 'Your data may be lost',
  'Đã hiểu': 'Got it',
  'Xoá ghi chú?': 'Delete note?',
  'Xoá': 'Delete',
  'Xoá hết các dòng?': 'Clear all lines?',
  'Xoá hết': 'Clear all',

  'Đã tải file về máy': 'File saved to this device',
  'Trình duyệt này chưa mở được bảng chia sẻ, nên file {name} đã được lưu vào thư mục Download.\n\nĐể đưa lên Drive: mở app Google Drive → nút + → Tải lên → chọn file này.\n\nMẹo: mở Sổ Tính bằng Chrome (Android) hoặc Safari (iPhone) thì bấm một lần là lưu thẳng lên Drive.':
    "This browser can't open the share sheet, so {name} was saved to your Downloads folder.\n\nTo put it on Drive: open the Google Drive app → + → Upload → pick this file.\n\nTip: open Sổ Tính in Chrome (Android) or Safari (iPhone) to save straight to Drive in one tap.",

  'Chính sách bảo mật': 'Privacy policy',

  'Bản': 'Version',
  // Sao lưu
  'Sao lưu lên mây': 'Cloud backup',
  'Sao lưu tất cả ghi chú': 'Back up all notes',
  'Trong bảng chia sẻ, chọn Google Drive, hoặc Lưu vào Tệp → iCloud Drive (iPhone).':
    'In the share sheet, choose Google Drive, or Save to Files → iCloud Drive (iPhone).',
  'Khôi phục từ file sao lưu': 'Restore from backup file',
  'Chưa sao lưu lần nào': 'Never backed up',
  'Sao lưu gần nhất: {date}': 'Last backup: {date}',
  'Đã hơn 7 ngày chưa sao lưu': 'Not backed up for over 7 days',
  'Đã lưu file sao lưu': 'Backup file saved',
  'File này không phải bản sao lưu của Sổ Tính': 'This is not a Sổ Tính backup file',
  'Khôi phục {count} ghi chú từ bản sao lưu ngày {date}?\n\nGhi chú đang có vẫn được giữ. Ghi chú trùng sẽ lấy bản sửa gần đây hơn.':
    'Restore {count} notes from the backup of {date}?\n\nYour current notes are kept. For duplicates, the most recently edited version wins.',
  'Đã khôi phục: thêm {added}, cập nhật {updated} ghi chú': 'Restored: {added} added, {updated} updated',
  'Bản sao lưu không có gì mới so với máy này': 'The backup has nothing newer than this device',
  'Trình duyệt này không giữ được dữ liệu (thường do chế độ ẩn danh). Hãy tắt ẩn danh, mở link bằng Chrome/Safari, và nên cài Sổ Tính lên màn hình chính.':
    'This browser does not keep data (usually private mode). Turn off private mode, open the link in Chrome/Safari, and install Sổ Tính on your home screen.',
  'Không lưu được: bộ nhớ trình duyệt đầy hoặc bị chặn': 'Could not save: browser storage is full or blocked',
  'Đã xoá dòng': 'Line cleared',
  'Sổ Tính đã được cài trên máy này': 'Sổ Tính is already installed here',
  'Đã cài Sổ Tính lên máy': 'Sổ Tính installed',
  'Có thể cài lại trong ⚙ Cài đặt': 'You can install later from ⚙ Settings',
  'Xoá ghi chú "{name}"? Không khôi phục được.': 'Delete note "{name}"? This cannot be undone.',
  'Xoá hết các dòng của ghi chú này?': 'Clear all lines of this note?',
  'Đã xoá hết. Bấm Ctrl+Z / lắc máy để hoàn tác nếu cần': 'Cleared. Press Ctrl+Z / shake to undo if needed',
  'Có phiên bản mới': 'New version available',
  'Cập nhật': 'Update',
  'Chưa hỗ trợ cập nhật ở đây': 'Updates are not supported here',
  'Bạn đang dùng bản mới nhất': 'You have the latest version',
  'Không kiểm tra được, thử lại khi có mạng': 'Could not check, try again when online',
  'lỗi': 'error',
  'Đã tải file sao lưu về máy (thư mục Download)': 'Backup file downloaded (Download folder)',
};

let lang = 'vi';
export const getLang = () => lang;

/** Dịch một câu trong code. {name} trong câu được thay bằng vars.name */
export function t(vi, vars) {
  let s = lang === 'en' ? (EN[vi] ?? vi) : vi;
  if (vars) for (const k in vars) s = s.replaceAll('{' + k + '}', vars[k]);
  return s;
}

// Những vùng chứa nội dung người dùng: không dịch
const SKIP = '#editor, #mirror, #results, #rows, #note-list, #note-title, #grand-value, #app-version, script, style, code, [data-lang]';

/** Đổi ngôn ngữ cho toàn bộ chữ cố định trên trang */
export function applyLang(next, root = document.body) {
  lang = next === 'en' ? 'en' : 'vi';
  document.documentElement.lang = lang;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    n.viText ??= n.nodeValue;
    const raw = n.viText;
    const key = raw.trim();
    if (!key || !(key in EN)) continue;
    n.nodeValue = lang === 'en' ? raw.replace(key, EN[key]) : raw;
  }
  for (const el of root.querySelectorAll('[aria-label], [placeholder]')) {
    for (const attr of ['aria-label', 'placeholder']) {
      if (!el.hasAttribute(attr)) continue;
      const store = 'vi' + attr.replace('-', '');
      el.dataset[store] ??= el.getAttribute(attr);
      const vi = el.dataset[store];
      el.setAttribute(attr, lang === 'en' ? (EN[vi] ?? vi) : vi);
    }
  }
}
