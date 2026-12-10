# Sổ Tính

Ghi chú kèm máy tính, chạy trên Android, iOS và máy tính (PWA). Mỗi dòng là một phép tính, kết quả hiện bên phải.

## Cách dùng

| Gõ | Kết quả |
|---|---|
| `12 + 30` | 42 |
| `150.000 x 3` hoặc `150k × 3` | 450.000 |
| `1.000.000 : 4` | 250.000 |
| `Tiền nhà 3tr` | 3.000.000 |
| `Giảm giá: 500k - 10%` | 450.000 |
| `a = 25.000` rồi `a * 4` | 100.000 |
| `kq + 1` | kết quả dòng trước + 1 |
| `Tổng` | cộng các dòng ngay phía trên, đến dòng trống gần nhất |
| `# ghi chú` | không tính |

Chạm vào kết quả để chép. Nút `123` đổi sang bàn phím số.

## Cài lên điện thoại

- **Android (Chrome):** mở link → menu ⋮ → *Thêm vào màn hình chính* / *Cài đặt ứng dụng*.
- **iPhone (Safari):** mở link → nút Chia sẻ → *Thêm vào MH chính*.

## Cập nhật tự động

Push lên nhánh `main` → GitHub Actions chạy test → đưa lên GitHub Pages (khoảng 1 phút).
Người dùng mở lại app sẽ thấy thông báo **"Có phiên bản mới → Cập nhật"**.
Dữ liệu ghi chú lưu trên máy người dùng nên không mất khi cập nhật.

## Phát triển

```
npm test        # chạy test bộ tính
npm run dev     # chạy thử ở http://localhost:5173
npm run icons   # vẽ lại icon
```

Không cần build: HTML/CSS/JS thuần. Bộ tính nằm trong `calc.js`, giao diện trong `app.js`.

## Đồng bộ Google Drive

Tính năng tự đồng bộ cần một **OAuth Client ID** của Google. Khi `config.js` để trống, app ẩn phần này.

1. Vào https://console.cloud.google.com/ → tạo project mới (ví dụ `So Tinh`).
2. **APIs & Services → Library** → bật **Google Drive API**.
3. **APIs & Services → OAuth consent screen** (Google Auth Platform):
   - User type: **External**, tên app `Sổ Tính`, email hỗ trợ = email của bạn.
   - Data access / Scopes: thêm `.../auth/drive.file`.
   - Audience: khi đang thử, thêm email người dùng thử vào **Test users**; khi muốn ai cũng dùng được thì bấm **Publish app**.
4. **Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - Authorized JavaScript origins: `https://leloc2007.github.io` (thêm `http://localhost:5173` nếu chạy thử trên máy).
5. Copy **Client ID** (dạng `xxxx.apps.googleusercontent.com`) dán vào `config.js`.

Quyền `drive.file` chỉ cho app đọc/ghi file do chính app tạo (`SoTinh-dongbo.json`), không thấy file khác trong Drive.
