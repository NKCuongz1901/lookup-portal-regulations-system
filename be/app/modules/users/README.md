# Import sinh viên và kích hoạt tài khoản

Admin mở **Người dùng → Sinh viên → Import sinh viên**, tải mẫu CSV hoặc dùng
Excel `.xlsx` có đúng ba cột `student_code`, `full_name`, `email`. Mỗi file tối đa
500 dòng và 5 MB. Mã sinh viên lấy từ nguồn nhà trường, không tự sinh. Nên lưu mã
dưới dạng Text trong Excel để giữ số 0 đầu. Công thức trong ô không được chấp nhận.

Xem trước không ghi dữ liệu. Khi import, backend kiểm tra lại file và các định danh
trong DB. Dòng lỗi/trùng được bỏ qua, các tài khoản cũ không bị thay đổi. Tài khoản
mới chỉ có vai trò STUDENT, `activation_pending=true`, `is_active=false`; không có
mật khẩu dùng chung. API tạo người dùng thủ công không còn nhận vai trò STUDENT.

## Cấu hình

Chạy migration `alembic upgrade head`, cài `requirements.txt`, rồi cấu hình trong
`be/.env` (không đưa mật khẩu SMTP lên Git):

```dotenv
PORTAL_PUBLIC_URL=https://your-portal.example.edu.vn
EMAIL_BACKEND=smtp
EMAIL_FROM=DAU <noreply@example.edu.vn>
SMTP_HOST=smtp.example.edu.vn
SMTP_PORT=587
SMTP_SECURITY=starttls
SMTP_USERNAME=your-smtp-user
SMTP_PASSWORD=your-smtp-password
ACTIVATION_EXPIRE_HOURS=48
```

`SMTP_SECURITY=ssl` dành cho SMTP TLS trực tiếp, thường dùng cổng 465. Chứng chỉ TLS
luôn được kiểm tra. `PORTAL_PUBLIC_URL` là URL FE chính thức, không lấy từ request.
Nếu `EMAIL_BACKEND=disabled` (mặc định), xem trước vẫn chạy nhưng import sẽ báo 503
cho đến khi dịch vụ email được cấu hình.

Kiểm thử cục bộ có thể dùng `EMAIL_BACKEND=file`,
`PORTAL_PUBLIC_URL=http://localhost:3000` và
`EMAIL_FILE_DIRECTORY=.cache/activation-emails`. Email `.eml` chỉ lưu trên máy,
không gửi đến hộp thư; FE hiển thị rõ chế độ này. File có quyền 0600 và chứa liên
kết kích hoạt nhạy cảm: không commit/chia sẻ thư mục đó. Dùng `smtp` khi vận hành.

## Gửi và sử dụng lời mời

Gửi email chạy bằng FastAPI BackgroundTasks sau khi trả kết quả import. Trạng thái
gửi được lưu riêng: `pending`, `sent`, `failed`, hoặc `local`. Nếu tiến trình dừng
giữa chừng, tài khoản vẫn chờ kích hoạt và Admin có thể **Gửi lại kích hoạt**; chưa
có worker/outbox tự phục hồi. SMTP chấp nhận email (`sent`) không đảm bảo thư đã
vào Inbox. Admin làm mới danh sách để xem trạng thái mới nhất.

Liên kết có hạn dùng (mặc định 48 giờ), token ngẫu nhiên 256 bit và chỉ lưu SHA-256
trong DB. Token đặt ở URL fragment, không xuất hiện trong request URL/access log.
Backend kiểm tra token qua POST. Trang kích hoạt hiển thị họ tên/email/mã sinh viên
chỉ đọc và yêu cầu sinh viên đặt mật khẩu riêng. Kích hoạt không tự đăng nhập.
Token đã dùng/hết hạn không được chấp nhận. Gửi lại lời mời cách nhau ít nhất 60
giây và vô hiệu hóa liên kết cũ. Chỉ Admin được import và gửi lại lời mời.

## API

- `POST /api/v1/users/students/import/preview` — multipart `file`, Admin.
- `POST /api/v1/users/students/import` — multipart `file`, `sha256` từ bước xem trước, Admin.
- `POST /api/v1/users/{id}/activation/resend` — Admin; chỉ tài khoản chờ kích hoạt.
- `POST /api/v1/auth/activation/inspect` — JSON `{token}`, thông tin gắn với lời mời.
- `POST /api/v1/auth/activation` — JSON `{token,password}`, kích hoạt một lần.

FE: `/kich-hoat#token=...`, `/tai-khoan` và menu Người dùng. Sinh viên đăng nhập
theo email/mật khẩu; mã sinh viên chỉ là định danh từ nhà trường.
