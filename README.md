# Hoa Viếng Blackstones

Nền tảng Thương mại Điện tử & Quản trị Vận hành CRM/ERP Tang lễ Chuẩn mực **Blackstones**.

- **Website chính thức (Production):** https://hoavieng.blackstones.vn
- **Trang quản trị CRM Admin:** https://hoavieng.blackstones.vn/admin.html
- **Trang quản trị nội dung (Web-Admin):** https://hoavieng.blackstones.vn/web-admin.html
- **Dự phòng Render:** https://hoa-vieng-blackstones.onrender.com

---

## Kiến trúc & Công nghệ

- **Runtime:** Node.js `>= 22.13.0` (chạy trên Render với Node `22.14.0`)
- **Zero-dependency Backend:** Không phụ thuộc package npm bên ngoài; sử dụng module chuẩn của Node.js (`http`, `fs`, `path`, `crypto`, `node:sqlite`).
- **Cơ sở dữ liệu:** SQLite (`flower_shop.db`) kết hợp **Independent Cloud Data Sync** (`cloud-data-sync.js`) tự động sao lưu & khôi phục dữ liệu giao dịch sang repository riêng tư (`hoa-vieng-blackstones-data`) mỗi khi khởi động hoặc phát sinh đơn hàng mới.
- **Đồng bộ Google Sheets Live:** Tích hợp webhook (`google-sheets-webhook.gs`) ghi nhận đơn hàng và khách hàng theo thời gian thực.

---

## Tính năng chính

1. **Storefront Hoa Viếng & Tang Lễ**
   - Danh mục 56+ sản phẩm chuẩn hóa (Kệ hoa hiện đại, Vòng hoa truyền thống, Lan Hồ Điệp, Hoa viếng Công Giáo/Phật Giáo, Giỏ trái cây viếng...).
   - **So sánh sản phẩm (tối đa 3 mẫu):** Thanh so sánh ghim đáy màn hình, tìm kiếm/chọn từ sản phẩm đã xem gần nhất và bảng đối chiếu thông số chi tiết.
   - **Hoa Theo Yêu Cầu (`/hoa-theo-yeu-cau.html`):** Cho phép khách hàng chọn kiểu dáng, phong cách, tone màu, loại hoa, nghi lễ và phác thảo mẫu vòng hoa trực tiếp bằng bộ dựng tham số (`public/js/ai-wreath-composer.js`), kèm tải ảnh mẫu & gửi yêu cầu báo giá.
2. **Tài khoản Khách hàng & Thanh toán**
   - Đăng ký / đăng nhập bằng Số điện thoại + mã PIN 6 số.
   - Hỗ trợ thanh toán **PayOS**, **VietQR Napas247**, **MoMo**, **ZaloPay** (deep link & mã QR).
3. **CRM Admin (`/admin.html`) & Web-Admin (`/web-admin.html`)**
   - Quản lý đơn hàng, khách hàng, sản phẩm, kho mẫu, yêu cầu báo giá & leads (`Yêu cầu Báo giá & Leads`).
   - Báo cáo doanh số chuẩn hóa: **GMV (Doanh số gốc) − Mã giảm giá = Doanh thu thuần (Thực tế)** cùng bảng phân rã theo kênh bán hàng.
   - Tích hợp Zalo OA (`zalo-oa-service.js`) và tài liệu hướng dẫn vận hành ngay trong CRM.

---

## Cấu trúc thư mục chính

```text
flower-shop/
├── server.js                  # Máy chủ HTTP chính & định tuyến API
├── database.js                # Khởi tạo & truy vấn SQLite (node:sqlite)
├── cloud-data-sync.js         # Đồng bộ & khôi phục dữ liệu giao dịch lên GitHub riêng tư
├── cms-api.js                 # API quản trị nội dung & đơn hàng
├── cms-suite-api.js           # API mở rộng cho CMS/Web-Admin
├── crm-pro-api.js             # API CRM, báo cáo GMV & quản lý Leads
├── vietqr.js                  # Tạo mã QR thanh toán VietQR Napas247
├── zalo-oa-service.js         # Tích hợp gửi thông báo Zalo OA
├── google-sheets-webhook.gs   # Google Apps Script đồng bộ Google Sheets
├── render.yaml                # Cấu hình dịch vụ Web trên Render
├── package.json               # Metadata & script khởi chạy (npm start)
├── flower_shop.db             # Cơ sở dữ liệu SQLite
└── public/                    # Giao diện tĩnh (HTML, CSS, JS, hình ảnh, uploads)
```

---

## Chạy cục bộ (Local Development)

Yêu cầu **Node.js >= 22.13.0**.

1. Tạo file `.env` dựa trên `.env.example` và điền các biến môi trường cần thiết (`PORT`, `SITE_URL`, `CLOUD_DATA_TOKEN`, `PAYOS_*`, ...).
2. Khởi chạy máy chủ:

```bash
npm start
```

Mặc định ứng dụng chạy tại `http://localhost:3000` (hoặc cổng cấu hình trong `PORT`).

---

## Triển khai & Vận hành (Production Handoff)

- **Hosting:** Render Web Service (`hoa-vieng-blackstones`), tự động build/deploy từ nhánh `main` của repository này (`tamnguyen2912work-coder/hoa-vieng-blackstones`).
- **Tên miền & DNS:** `hoavieng.blackstones.vn` trỏ bản ghi `CNAME` về `hoa-vieng-blackstones.onrender.com` (đã xác thực SSL HTTPS trên Render).
- **Biến môi trường quan trọng trên Render:**
  - `NODE_ENV=production`, `NODE_VERSION=22.14.0`
  - `SITE_URL=https://hoavieng.blackstones.vn`
  - `CLOUD_DATA_TOKEN`: Token truy cập repo dữ liệu riêng tư `tamnguyen2912work-coder/hoa-vieng-blackstones-data` để bảo toàn đơn hàng/khách hàng khi Render redeploy.
  - `PAYOS_*`: Thông tin tích hợp cổng thanh toán PayOS (lưu ý cập nhật Webhook URL trên `my.payos.vn` về `https://hoavieng.blackstones.vn/api/payos/webhook`).
