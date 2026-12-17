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

### Máy chủ gia hạn đăng nhập

Mã truy cập của Google chỉ có hạn 1 giờ. `server/worker.js` là một Cloudflare Worker nhỏ giúp app tự xin mã mới,
để người dùng chỉ đăng nhập một lần. Worker không lưu gì: khoá gia hạn được mã hoá và nằm trên máy người dùng.
Ghi chú vẫn đi thẳng lên Google Drive.

```
cd server
npx wrangler@4 login
npx wrangler@4 deploy
npx wrangler@4 secret put GOOGLE_CLIENT_SECRET
```

- `GOOGLE_CLIENT_SECRET` lấy ở Google Cloud → **Google Auth Platform → Clients** → đúng client của Sổ Tính.
  Đây là mã bí mật: không ghi vào code, không commit. Đổi mã này thì mọi người phải đăng nhập lại một lần.
- Dán địa chỉ Worker (`https://so-tinh-auth.<tên>.workers.dev`) vào `AUTH_SERVER` trong `config.js`.
  Để trống thì app quay về cách cũ: hết 1 giờ phải chạm đăng nhập lại.
- App trên Google phải ở trạng thái **In production**. Ở trạng thái **Testing**, khoá gia hạn chỉ sống 7 ngày.

## Ghi chú sửa chung (kiểu Google Sheet)

Menu ⋮ → **Chia sẻ ghi chú** → **Sửa chung**: nhập Gmail người nhận, chọn Chỉ đọc hoặc Chỉnh sửa.
App tạo 1 file `SoTinh-chung-<tên>.json` trong Drive của chủ ghi chú và chia sẻ file đó cho Gmail người nhận.
Người nhận mở link `#c=...`, đăng nhập Google đúng Gmail được mời, bấm **Select** trong khung Google Drive một lần.
Từ đó mỗi máy kiểm tra file 4 giây một lần; hai người cùng sửa thì gộp theo từng dòng (`merge3.js`),
sửa trùng một dòng thì giữ cả hai dòng để không mất chữ của ai.

Cần thêm trong cùng project Google Cloud (vì quyền `drive.file` chỉ mở được file người khác chia sẻ khi
người nhận tự chọn file trong khung Google Picker):

1. **APIs & Services → Library** → bật **Google Picker API**.
2. **Credentials → Create credentials → API key**. Bấm vào key vừa tạo:
   - Application restrictions: **Websites**, thêm `https://leloc2007.github.io/*` và `https://docs.google.com/*`.
   - API restrictions: **Restrict key** → chọn **Google Picker API**.
3. Dán key vào `GOOGLE_API_KEY` trong `config.js` (sửa ngay trên GitHub rồi Commit là web tự cập nhật).
4. **Google Auth Platform → Audience**: nếu app đang ở chế độ **Testing**, người nhận phải có trong **Test users**;
   bấm **Publish app** để ai có Gmail cũng đăng nhập được (quyền `drive.file` không cần Google duyệt).

Khi đăng nhập Google hết hiệu lực (hoặc mỗi giờ nếu không dùng máy chủ gia hạn) thì dải "👥 Ghi chú chung đang tạm dừng" hiện nút **Kết nối**.
