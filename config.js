// Mã OAuth Client ID của Google (loại "Web application"), tạo trên Google Cloud Console.
// Mã này công khai được (không phải mật khẩu). Để trống thì ẩn tính năng đồng bộ Google Drive.
// Xem README mục "Đồng bộ Google Drive" để biết cách tạo.
export const GOOGLE_CLIENT_ID = '379924583681-840htqjrgmskp8mid76b893dubbtrh50.apps.googleusercontent.com';

// Mã API (API key) của cùng project Google Cloud, dùng cho khung chọn file Google Drive (Google Picker)
// khi mở ghi chú sửa chung. Mã này công khai được; nên giới hạn cho trang leloc2007.github.io.
// Xem README mục "Ghi chú sửa chung". Để trống thì app vẫn thử mở khung chọn file không cần mã.
export const GOOGLE_API_KEY = 'AIzaSyCqRl2fmy7cPioXLZ9qQ42ivHPBeDpch-Q';

// Địa chỉ máy chủ gia hạn đăng nhập Google (Cloudflare Worker, xem server/worker.js), không có dấu / ở cuối.
// Để trống thì app vẫn đồng bộ được nhưng mỗi giờ người dùng phải chạm đăng nhập lại.
export const AUTH_SERVER = 'https://so-tinh-auth.so-tinh.workers.dev';
