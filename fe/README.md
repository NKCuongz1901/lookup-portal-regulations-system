This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

python3.11 -m venv .venv
source .venv/bin/activate
uvicorn app.main:app --reload

#start celery
celery -A app.core.celery_app.celery_app worker -l info --pool=solo

## Quản lý và tra cứu biểu mẫu

BE cần migration `e3f72a1c940b`. FE sử dụng cấu hình `BACKEND_API_URL` hiện có,
không cần thêm package hay biến môi trường cho tính năng biểu mẫu.

- Admin/staff: menu **Biểu mẫu** (`/forms`) và **Nhóm thủ tục** (`/procedure-groups`).
- Biểu mẫu có tìm kiếm, lọc, phân trang, tạo/sửa thông tin; drawer chi tiết gồm
  thông tin, phiên bản, quy chế liên quan, lịch sử trước/sau thay đổi.
- Upload PDF/DOCX tối đa 20 MB, có ghi chú và tiến độ. Upload vào biểu mẫu đã
  công bố đưa biểu mẫu về nháp; cán bộ cần công bố lại. Có tải file hiện hành
  và file của phiên bản cũ, công bố/ẩn/lưu trữ/xóa với xác nhận.
- Chọn nhiều quy chế qua bảng có tìm kiếm, lọc trạng thái và phân trang;
  giữ lựa chọn khi chuyển trang. Quy chế chưa công bố không hiện với sinh viên.
- Nhóm thủ tục hỗ trợ tạo/sửa, kích hoạt/ngừng sử dụng và xóa nhóm chưa được dùng.
  Nhóm có liên kết trả lỗi 409 và hướng dẫn ngừng sử dụng. Biểu mẫu đã xóa vẫn
  giữ file/lịch sử; thông báo xóa có nút xem lịch sử.
- Sinh viên: **Biểu mẫu** (`/bieu-mau`) yêu cầu đăng nhập. Tìm mã/tên/mô tả,
  lọc nhóm thủ tục, đơn vị, năm học, đối tượng, thẻ; xem hướng dẫn, quy chế liên quan,
  cảnh báo hiệu lực/văn bản thay thế và tải file hiện hành.
- **Tra cứu văn bản → Chi tiết → Biểu mẫu liên quan** gọi API liên kết ngược.
  Bộ lọc, trang và biểu mẫu đang mở lưu trên URL, được giữ lại sau đăng nhập.

BFF quản trị mở các API `/forms`, `/procedure-groups` theo từng HTTP method.
Multipart chỉ cho `file` và `change_note` (tối đa 2.000 ký tự) ở upload biểu mẫu;
upload văn bản vẫn chỉ nhận `file`. Cookie quản trị và sinh viên tách biệt.
BFF sinh viên chỉ cho GET `/portal/forms`, `/filters`, `/{id}`, `/{id}/download-url`
và `/portal/documents/{id}/forms`, không mở quản lý hay lịch sử phiên bản.
Download dùng URL HTTPS do BE cấp, không gửi JWT sang R2. URL đã cấp còn hiệu lực
đến hết TTL của BE. Upload timeout yêu cầu kiểm tra lại phiên bản trước khi thử lại.

Kiểm thử (Node 22+):

```bash
npm run test:forms
npm run typecheck
npm run lint
NEXT_DIST_DIR=.next-forms npm run build
bash tests/run-forms-smoke.sh
# Trong terminal khác, khi test server đã sẵn sàng:
npm run test:forms-flow
node --test tests/auth.test.mjs tests/document-create.test.mjs
```

Smoke environment chạy FE ở `http://localhost:3100`, API ở `127.0.0.1:8001`
và PostgreSQL tạm (cần PostgreSQL 16, có thể cấu hình `SMOKE_PG_BIN`). Tài khoản
chỉ dùng trong môi trường này: `test-admin@example.com`, `test-staff@example.com`,
`test-student@example.com`; mật khẩu `Regula-test-only-2026!`. Dừng bằng Ctrl-C
để rollback schema và tắt các tiến trình thử nghiệm. R2 được mock: không ghi
bucket thật; URL tải trong fixture chỉ để kiểm tra luồng cấp URL.

Các test trong `forms.test.mjs` chạy độc lập. `forms-flow.integration.mjs`,
`auth.test.mjs`, `document-create.test.mjs` cần môi trường smoke đang chạy;
không chạy chúng với database ứng dụng.

## Cổng public DAU

Trang chủ `/` là giao diện public của Đại học Kiến trúc Đà Nẵng, tham khảo bố cục
thư viện IUH (https://lib.iuh.edu.vn/), dùng Ant Design và CSS Modules. Không có
phần tin tức/sự kiện. Logo và ảnh Nhà trường nằm trong `public/images/dau/`;
nguồn được ghi trong `public/images/dau/SOURCES.md`.

Các route public: `/`, `/gioi-thieu`, `/danh-muc`, `/huong-dan`, `/lien-he`.
Danh mục hiện là nội dung giới thiệu các nhóm chủ đề, chưa phải danh sách văn bản
hay số liệu từ database. Các trang này không yêu cầu đăng nhập.

Đăng nhập sinh viên: `/dang-nhap`. BFF `/api/public/auth/login` gọi API BE hiện có
`POST /auth/login`, rồi `GET /auth/me`, qua `BACKEND_API_URL`
(mặc định `http://127.0.0.1:8000/api/v1`). Chỉ tài khoản đang hoạt động có role
STUDENT/STAFF/ADMIN được chấp nhận. Token ở cookie HttpOnly `dau_portal_session`,
không trả về JavaScript. Session/logout tương ứng ở `/api/public/auth/session`
và `/api/public/auth/logout`; không thay đổi cookie quản trị `regula_session`.

`/tra-cuu` yêu cầu đăng nhập, hỗ trợ tìm theo tên/mã và nội dung segment đã parse,
lọc loại, đơn vị ban hành, năm học, tags, phân trang, drawer chi tiết và tải file
hiện hành. Bộ lọc và
văn bản đang mở được lưu trên URL, giữ lại sau khi đăng nhập. Danh mục giới thiệu
ở các trang public vẫn là nội dung biên tập; bộ lọc tra cứu lấy từ dữ liệu đã xuất bản.
`/login` và các màn hình admin/staff giữ luồng riêng.

BFF chỉ đọc `/api/portal/documents` chuyển tiếp tới BE `/api/v1/portal/documents`:
GET danh sách, `/filters`, `/{id}`, `/{id}/download-url`. Mọi request phải có tài
khoản đang hoạt động với role STUDENT/STAFF/ADMIN. Chỉ trả văn bản `published`
chưa xóa; không trả storage key, người tạo, lịch sử file hay kết quả extraction.
Không hỗ trợ query chọn phiên bản cũ. Tìm kiếm theo mã/tên và nội dung
`document_segments` của phiên bản hiện hành (đã parse); mỗi kết quả có tối đa 2
snippet khớp. Chưa tìm toàn văn raw PDF ngoài segment, chưa hỏi đáp AI. API quản
trị vẫn giữ quyền ADMIN/STAFF.

Trong **Tra cứu → Chi tiết**, tab **Xem PDF** mở file hiện hành ngay trong drawer,
có chuyển trang, nhập số trang, zoom và vừa khung. Tab **Thông tin văn bản** giữ
metadata; nút **Tải file** luôn có sẵn. DOCX chỉ hỗ trợ tải xuống. Viewer dùng
chung React-PDF với màn hình review admin, được tải phía client.

GET `/api/portal/documents/{id}/versions/{versionId}/pdf` dùng riêng cookie portal,
xin URL qua BE `/portal/documents/{id}/download-url` rồi stream PDF từ R2 với
`private, no-store`. `versionId` chỉ kiểm tra phiên bản đang xem còn hiện hành;
không cho chọn lịch sử. Nếu văn bản thay đổi, FE yêu cầu tải lại thông tin. Route
kiểm tra quyền/công bố mỗi lần tải, giới hạn 20 MB, không chuyển JWT sang R2 và
không theo redirect. Không cần API BE, migration hoặc package mới.

Trong chi tiết văn bản admin, **Xuất bản** gọi `PATCH /documents/{id}/publish`,
yêu cầu file hiện hành ở R2; **Ẩn khỏi tra cứu** gọi `/hide`. Bản nháp không tự
xuất hiện ở cổng sinh viên. Upload file mới vào văn bản đã xuất bản đưa văn bản
về `draft`, cần kiểm tra và xuất bản lại. Ẩn/lưu trữ/xóa ngăn cấp URL tải mới;
URL R2 đã cấp còn hiệu lực đến hết TTL cấu hình. Không cần migration mới.

Chạy FE với Node 22.13+: `npm run dev`. Kiểm tra: `npm run test:portal-auth`,
`npm run test:portal-documents`, `npm run typecheck`, `npm run build`. Test portal auth dùng backend giả lập trong
test, không cần tài khoản thật và không sửa database.

Kiểm thử giao diện đăng nhập cô lập: sau khi build, chạy
`node tests/serve-portal-smoke.mjs` rồi mở `http://127.0.0.1:3101`.
Tài khoản giả lập: `student@example.test` / `portal-test-only`, chỉ hoạt động
trong server thử nghiệm này. Ctrl-C dừng cả FE và backend giả lập.
Smoke UI có 12 văn bản giả lập để thử tìm kiếm, phân trang và chi tiết. Văn bản 1
mở PDF tổng hợp 2 trang; văn bản 2 là DOCX; văn bản 3 trả lỗi storage để kiểm tra
thông báo/thử lại. Proxy PDF dùng mock R2 trong process thử nghiệm; không gọi
R2 thật. URL tải trực tiếp trong smoke là giả, không dùng để kiểm tra download.
API phân quyền/xuất bản được kiểm thử ở `be/tests/postgres/test_portal_documents.py`
trên schema PostgreSQL tạm, với thao tác ký URL R2 được giả lập.

## Hiệu lực và văn bản thay thế

Admin: **Văn bản → Chi tiết → Hiệu lực & thay thế**. Có thể chỉnh ngày hiệu lực,
tìm văn bản đã công bố để thay thế toàn bộ, xác nhận ngày áp dụng và gỡ quan hệ
nếu nhập sai. Lưu/gỡ dùng `PUT` / `DELETE /api/v1/documents/{id}/replacement`;
BE ghi lịch sử thao tác trong `document_replacement_events`.

BE trả `validity` trong danh sách/chi tiết cho cả admin và sinh viên. Trạng thái
được tính theo ngày Việt Nam: `replaced`, `expired`, `not_yet_effective`,
`effective`, `unknown`. Ngày kết thúc bao gồm hết ngày đó; không cần job cập nhật
trạng thái. Thiếu ngày bắt đầu thì chưa kết luận còn hiệu lực. Quan hệ thay thế
cũ chưa có ngày được giữ lại, chờ giáo vụ xác nhận.

Sinh viên thấy nhãn/cảnh báo ngay trong tra cứu và mở văn bản thay thế trong
drawer. Hết hiệu lực không tự ẩn văn bản đã công bố. Khi văn bản thay thế bị
ẩn/xóa, quan hệ vẫn có hiệu lực nhưng API sinh viên không trả mã, tên hay ID
của văn bản đó. Quan hệ sửa đổi/bổ sung không được tính là thay thế toàn bộ.

Cần migration BE `d2e84f6a9130` (`.venv/bin/alembic upgrade head` từ `be/`) và
khởi động lại API. Migration giữ nguyên ngày đã nhập; sẽ dừng nếu dữ liệu cũ có
nhiều quan hệ `replaced_by` cho cùng một văn bản để tránh tự chọn sai quan hệ.
Kiểm thử: `npm run test:document-replacement`, BE
`tests/test_document_validity.py` và `tests/postgres/test_document_replacement.py`
(integration test cần `TEST_DATABASE_URL` trỏ tới database thử nghiệm).

## Đối chiếu trích xuất văn bản

Vào **Văn bản → Chi tiết → Phiên bản → Đối chiếu trích xuất** trên một phiên bản
PDF. Route: `/documents/{documentId}/versions/{versionId}/review`.

- Hai cột: PDF gốc và các kết quả trích xuất; chọn bằng chứng để chuyển trang.
- Đánh dấu chính xác đoạn trích trong bản text lưu cùng evidence. Chưa tô vùng
  trên ảnh PDF vì dữ liệu extraction chưa có tọa độ chữ.
- Lọc loại thông tin/trạng thái, phân trang, chọn lịch sử run, tạo/retry run.
- Duyệt, sửa và duyệt, từ chối; xem người duyệt và lịch sử thay đổi.
- Xử lý xung đột revision và retry HTTP bằng idempotency key; không giả lập lưu
  kết quả ở local state. Giá trị gốc và evidence vẫn giữ nguyên.

Yêu cầu Node **22.13+**, `npm install`, backend đã chạy `alembic upgrade head`
đến revision `c9a42e7d0b13`, Redis/Celery hoạt động để tạo run mới. Các PDF không
vượt quá giới hạn upload hiện tại (20 MB). DOCX chưa hỗ trợ màn hình PDF này.

React-PDF 11 được tải phía client; worker, CMaps, fonts và WASM được phục vụ tại
chính FE, không dùng CDN. `postinstall`, `predev`, `prebuild` sao chép tài nguyên
PDF.js vào `public/pdfjs/` (gitignored). Triển khai cần giữ thư mục `public/`.
Tham khảo [hướng dẫn chính thức React-PDF](https://github.com/wojtekmaj/react-pdf/tree/v11.0.0).

Route `/api/documents/{documentId}/versions/{versionId}/pdf` kiểm tra session,
xin URL mới từ API download có phân quyền, rồi stream PDF qua FE với `no-store`.
Chỉ nhận URL HTTPS của R2 (`*.r2.cloudflarestorage.com`), không theo redirect và
không chuyển JWT đến storage. Không cần CORS R2 cho viewer. Việc tải file thông
thường vẫn dùng luồng download hiện có. Custom domain storage chưa hỗ trợ ở
proxy PDF này.

Kiểm tra:

```bash
npm run lint
npm run typecheck
npm run build
npm run test:extraction-review
npm run test:documents
```

`tests/run-extraction-smoke.sh` tạo PostgreSQL tạm, chạy toàn bộ test BE rồi mở
FE/API thử nghiệm (localhost:3100 / 127.0.0.1:8001). Cần PostgreSQL 16 và hai file
PDF/page text trong `be/.cache/extraction-smoke/`. Dùng tài khoản thử nghiệm được
khai báo trong `tests/serve_backend.py`; không dùng tài khoản thật. R2 được thay
bằng file PDF cache qua `tests/helpers/mock-r2.mjs`, chỉ trong process thử nghiệm
với `EXTRACTION_REVIEW_SMOKE=1`. Ctrl-C dừng server và rollback schema thử nghiệm.

Kiểm tra lượt này: 273 test BE pass trên PostgreSQL tạm; 20 test mới của FE pass,
98 test FE có sẵn pass; build và lint pass. Kiểm thử tương tác trình duyệt chưa
hoàn tất vì quyền truy cập môi trường localhost không được cấp. Migration chưa
được áp dụng vào database hiện tại của dự án.
