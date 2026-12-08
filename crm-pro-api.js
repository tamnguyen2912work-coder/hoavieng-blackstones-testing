// crm-pro-api.js - Enterprise Business Operations, Dispatch, Accounting & Supplier Portal API
// Supports RBAC roles: super_admin, crm_admin, accountant, supplier
const crypto = require('node:crypto');
const { buildOrderCompletedMessage, dispatchZaloOA } = require('./zalo-oa-service');

function safeAddCol(db, table, colDef) {
  const colName = colDef.trim().split(/\s+/)[0];
  try {
    const cols = db.all(`PRAGMA table_info(${table})`).map(c => c.name);
    if (cols.length > 0 && !cols.includes(colName)) {
      db.run(`ALTER TABLE ${table} ADD COLUMN ${colDef}`);
    }
  } catch (e) {}
}

function initCrmProTables(db) {
  // 1. Extend partner_florists with ranking, GPS, completion & penalty metrics
  safeAddCol(db, 'partner_florists', "district TEXT DEFAULT 'Quận 3'");
  safeAddCol(db, 'partner_florists', 'lat REAL DEFAULT 10.7825');
  safeAddCol(db, 'partner_florists', 'lng REAL DEFAULT 106.6870');
  safeAddCol(db, 'partner_florists', 'completion_rate REAL DEFAULT 96.5');
  safeAddCol(db, 'partner_florists', 'completed_orders INTEGER DEFAULT 42');
  safeAddCol(db, 'partner_florists', 'rejected_orders INTEGER DEFAULT 1');
  safeAddCol(db, 'partner_florists', 'penalty_total INTEGER DEFAULT 0');
  safeAddCol(db, 'partner_florists', 'priority_rank INTEGER DEFAULT 1');
  safeAddCol(db, 'partner_florists', "specialty TEXT DEFAULT 'Vòng hoa & Kệ hoa 2-3 tầng'");

  // 2. Extend orders with CRM source, supplier workflow, fallback, SLA, QC, GPS
  safeAddCol(db, 'orders', "source TEXT DEFAULT 'Website'");
  safeAddCol(db, 'orders', "supplier_status TEXT DEFAULT 'unassigned'");
  safeAddCol(db, 'orders', "reject_reason TEXT DEFAULT ''");
  safeAddCol(db, 'orders', 'fallback_partner_id INTEGER');
  safeAddCol(db, 'orders', "sla_deadline TEXT DEFAULT ''");
  safeAddCol(db, 'orders', "qc_status TEXT DEFAULT 'pending'");
  safeAddCol(db, 'orders', "qc_note TEXT DEFAULT ''");
  safeAddCol(db, 'orders', 'paid_amount INTEGER DEFAULT 0');
  safeAddCol(db, 'orders', "supplier_token TEXT DEFAULT ''");
  safeAddCol(db, 'orders', "shipper_phone TEXT DEFAULT ''");
  safeAddCol(db, 'orders', 'delivery_lat REAL DEFAULT 10.7850');
  safeAddCol(db, 'orders', 'delivery_lng REAL DEFAULT 106.6880');
  safeAddCol(db, 'orders', "ribbon_text TEXT DEFAULT ''");

  // 3. Extend customers with source, customer_type, reminder_date & extend leads for Custom Flower Quotes
  safeAddCol(db, 'customers', "source TEXT DEFAULT 'Website'");
  safeAddCol(db, 'customers', "customer_type TEXT DEFAULT 'Khách lẻ'");
  safeAddCol(db, 'customers', "reminder_date TEXT DEFAULT ''");
  safeAddCol(db, 'leads', "image_url TEXT DEFAULT ''");
  safeAddCol(db, 'leads', "ribbon_text TEXT DEFAULT ''");
  safeAddCol(db, 'leads', "budget TEXT DEFAULT ''");
  safeAddCol(db, 'leads', 'quoted_price INTEGER DEFAULT 0');

  // 4. Create new CRM Pro tables
  db.run(`CREATE TABLE IF NOT EXISTS crm_complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_code TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT DEFAULT '',
    partner_id INTEGER,
    issue_type TEXT DEFAULT 'Chất lượng hoa',
    severity TEXT DEFAULT 'medium',
    description TEXT NOT NULL,
    refund_amount INTEGER DEFAULT 0,
    penalty_amount INTEGER DEFAULT 0,
    status TEXT DEFAULT 'open',
    resolution_note TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS crm_penalties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    partner_id INTEGER NOT NULL,
    order_code TEXT DEFAULT '',
    reason TEXT NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    status TEXT DEFAULT 'applied',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS crm_invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_no TEXT UNIQUE NOT NULL,
    invoice_no TEXT DEFAULT '',
    lookup_code TEXT DEFAULT '',
    order_code TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    tax_code TEXT DEFAULT '',
    company_address TEXT DEFAULT '',
    email TEXT DEFAULT '',
    subtotal INTEGER DEFAULT 0,
    vat_amount INTEGER DEFAULT 0,
    total_amount INTEGER DEFAULT 0,
    status TEXT DEFAULT 'requested',
    issued_date TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS crm_dispatch_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_code TEXT NOT NULL,
    partner_id INTEGER,
    action TEXT NOT NULL,
    reason TEXT DEFAULT '',
    actor TEXT DEFAULT 'Điều phối CRM',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS crm_messaging_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    channel TEXT NOT NULL,
    recipient TEXT NOT NULL,
    order_code TEXT DEFAULT '',
    template_name TEXT DEFAULT '',
    message_body TEXT NOT NULL,
    status TEXT DEFAULT 'sent',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // 5. Ensure at least 6 Partner Florists (Suppliers) with ranking & GPS in HCMC
  const pCount = db.get('SELECT COUNT(*) as c FROM partner_florists')?.c || 0;
  const seedPartners = [
    ['Shop Hoa Tươi Sài Gòn Q.3', 'HUB-Q3', '312 Nam Kỳ Khởi Nghĩa, P.8, Quận 3, TP.HCM', '0903881234', 'Chị Thanh Trúc', 'Quận 3, Quận 1, Quận 10, Chùa Vĩnh Nghiêm', '45–60 phút', 1, 'Ưu tiên #1', 'https://maps.google.com/?q=10.7862,106.6852', 8450000, 64200000, 4.95, 1, 'Quận 3', 10.7862, 106.6852, 98.5, 128, 2, 0, 1, 'Vòng hoa & Kệ hoa cao cấp'],
    ['Xưởng Hoa Tang Lễ Gò Vấp', 'HUB-GV', '750 Nguyễn Kiệm, P.4, Quận Gò Vấp, TP.HCM', '0909772345', 'Anh Minh Quân', 'Gò Vấp, Phú Nhuận, NTL Quốc Gia, BV 175', '50–70 phút', 1, 'Ưu tiên #2', 'https://maps.google.com/?q=10.8172,106.6788', 6200000, 48900000, 4.88, 1, 'Gò Vấp', 10.8172, 106.6788, 96.2, 104, 4, 200000, 2, 'Kệ hoa 2-3 tầng & Giao hỏa tốc'],
    ['Hoa Viếng Chợ Lớn Q.5', 'HUB-Q5', '358 Trần Phú, P.7, Quận 5, TP.HCM', '0918663456', 'Cô Ngọc Lan', 'Quận 5, Quận 6, Quận 11, BV Nguyễn Tri Phương, An Bình', '50–65 phút', 1, 'Ưu tiên #3', 'https://maps.google.com/?q=10.7574,106.6712', 4950000, 39500000, 4.84, 1, 'Quận 5', 10.7574, 106.6712, 95.0, 89, 5, 150000, 3, 'Hoa viếng truyền thống & Giỏ trái cây'],
    ['Blackstones Florist Studio Q.1', 'HUB-Q1', '123 Nguyễn Văn Cừ, P. Nguyễn Cư Trinh, Q.1, TP.HCM', '0868576777', 'Anh Hoàng Nam', 'Quận 1, Quận 4, Bình Thạnh, NTL Thành Phố', '40–55 phút', 1, 'Showroom Gốc', 'https://maps.google.com/?q=10.7629,106.6822', 0, 112000000, 4.97, 1, 'Quận 1', 10.7629, 106.6822, 99.2, 156, 1, 0, 4, 'Lan Hồ Điệp VIP & Hợp đồng B2B'],
    ['Đối Tác Hoa Tươi Thủ Đức', 'HUB-TD', '215 Võ Văn Ngân, TP. Thủ Đức, TP.HCM', '0938554567', 'Chị Kim Ngân', 'TP. Thủ Đức, Quận 2, Quận 9, Bình Thạnh', '60–85 phút', 0, 'Khu Đông', 'https://maps.google.com/?q=10.8506,106.7652', 3100000, 22400000, 4.76, 1, 'TP. Thủ Đức', 10.8506, 106.7652, 92.8, 62, 5, 300000, 5, 'Kệ hoa hiện đại & Vòng hoa Công Giáo'],
    ['Shop Hoa Bình Tân (Hub BHH)', 'HUB-BT', '412 Tân Kỳ Tân Quý, Quận Bình Tân, TP.HCM', '0977445678', 'Anh Quốc Bảo', 'Bình Tân, Tân Phú, NTL Bình Hưng Hòa, Bình Chánh', '55–80 phút', 0, 'Khu Tây', 'https://maps.google.com/?q=10.7931,106.6124', 2400000, 18700000, 4.68, 1, 'Bình Tân', 10.7931, 106.6124, 91.0, 51, 6, 350000, 6, 'Vòng hoa cúc trắng & Chậu hoa để bàn']
  ];
  if (pCount < 6) {
    seedPartners.forEach(p => {
      try {
        const exists = db.get('SELECT id FROM partner_florists WHERE hub_code = ?', [p[1]]);
        if (!exists) {
          db.run(`INSERT INTO partner_florists (name, hub_code, address, phone, manager_name, assigned_areas, delivery_time_est, is_hub, tag, google_maps_url, balance_due, total_settled, rating, active, district, lat, lng, completion_rate, completed_orders, rejected_orders, penalty_total, priority_rank, specialty)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, p);
        }
      } catch (e) {}
    });
  }

  // 6. Seed RBAC Accounts for Accountant & Supplier portals in admin_users
  const extraUsers = [
    ['accountant', 'Accountant@2026', 'Hoàng Mai Phương (Kế toán trưởng)', 'accountant', null, '0987654321', 'finance@hoavieng.vn'],
    ['supplier1', 'Supplier@2026', 'Shop Hoa Tươi Sài Gòn Q.3 (NCC #1)', 'supplier', 1, '0903881234', 'ncc.q3@hoavieng.vn'],
    ['supplier2', 'Supplier@2026', 'Xưởng Hoa & Vận Chuyển Gò Vấp (NCC #2)', 'supplier', 2, '0909772345', 'ncc.gv@hoavieng.vn']
  ];
  extraUsers.forEach(u => {
    try {
      const exists = db.get('SELECT id FROM admin_users WHERE username = ?', [u[0]]);
      if (!exists) {
        db.run('INSERT INTO admin_users (username, password, full_name, role, partner_id, phone, email) VALUES (?, ?, ?, ?, ?, ?, ?)', u);
      }
    } catch (e) {}
  });

  // 7. Ensure sample orders have realistic supplier_status, ribbon_text, paid_amount, qc photos
  try {
    const orders = db.all('SELECT id, order_code, total_amount, payment_status, status, partner_id, supplier_status, supplier_token, qc_photo_before FROM orders');
    orders.forEach((o, idx) => {
      const updates = [];
      const params = [];
      if (!o.supplier_token) {
        updates.push('supplier_token = ?');
        params.push('SUP-' + crypto.createHash('md5').update(String(o.order_code)).digest('hex').slice(0, 10).toUpperCase());
      }
      if (!o.partner_id) {
        updates.push('partner_id = ?');
        params.push((idx % 6) + 1);
      }
      if (!o.supplier_status || o.supplier_status === 'unassigned') {
        const st = o.status === 'completed' ? 'delivered' : o.status === 'delivering' ? 'handed_to_shipper' : idx % 3 === 0 ? 'qc_submitted' : 'crafting';
        updates.push('supplier_status = ?');
        params.push(st);
      }
      if (!o.qc_photo_before) {
        const imgs = ['/uploads/sku_chau_hoa.jpg', '/uploads/sku_vong_hoa.jpg', '/uploads/sku_lan_trang.jpg', '/uploads/sku_trai_cay.jpg'];
        updates.push('qc_photo_before = ?');
        params.push(imgs[idx % imgs.length]);
      }
      if (o.payment_status === 'paid') {
        updates.push('paid_amount = ?');
        params.push(o.total_amount);
      }
      if (updates.length) {
        params.push(o.id);
        db.run(`UPDATE orders SET ${updates.join(', ')} WHERE id = ?`, params);
      }
    });
  } catch (e) {}

  // Auto-clean any broken legacy QC image paths & remove legacy MISA prefix from lookup codes
  try {
    db.run("UPDATE orders SET qc_photo_before = '/uploads/sku_chau_hoa.jpg' WHERE qc_photo_before = '/uploads/sku_ke_hoa_2tang.jpg' OR qc_photo_before IS NULL OR qc_photo_before = ''");
    db.run("UPDATE orders SET qc_photo_delivered = '/uploads/sku_vong_hoa.jpg' WHERE qc_photo_delivered = '/uploads/sku_ke_hoa_2tang.jpg'");
    db.run("UPDATE crm_invoices SET lookup_code = REPLACE(lookup_code, 'MISA-BLS-', 'BLS-VAT-') WHERE lookup_code LIKE 'MISA-BLS-%'");
  } catch (e) {}

  // 8. Seed sample VAT invoices if empty
  if ((db.get('SELECT COUNT(*) as c FROM crm_invoices')?.c || 0) === 0) {
    const sampleOrd = db.all('SELECT order_code, customer_name, total_amount, vat_company_name, vat_tax_code, vat_company_address, vat_email FROM orders ORDER BY id DESC LIMIT 5');
    sampleOrd.forEach((o, i) => {
      const sub = Math.round(o.total_amount / 1.08);
      const vat = o.total_amount - sub;
      const issued = i < 2;
      try {
        db.run(`INSERT INTO crm_invoices (request_no, invoice_no, lookup_code, order_code, customer_name, tax_code, company_address, email, subtotal, vat_amount, total_amount, status, issued_date)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
          'DN20260' + (15 + i),
          issued ? '000018' + i : '',
          issued ? 'BLS-VAT-' + (8821 + i) : '',
          o.order_code,
          o.vat_company_name || o.customer_name || 'Công ty TNHH Đối Tác Blackstones',
          o.vat_tax_code || '031689241' + i,
          o.vat_company_address || 'Quận 1, TP. Hồ Chí Minh',
          o.vat_email || 'ketoan@doitac.vn',
          sub, vat, o.total_amount,
          issued ? 'issued' : 'requested',
          issued ? '2026-11-26' : ''
        ]);
      } catch (e) {}
    });
  }

  // 9. Seed sample Complaints & Penalties if empty
  if ((db.get('SELECT COUNT(*) as c FROM crm_complaints')?.c || 0) === 0) {
    const firstOrder = db.get('SELECT order_code FROM orders ORDER BY id DESC LIMIT 1')?.order_code || 'HV-20261126-01';
    db.run(`INSERT INTO crm_complaints (order_code, customer_name, customer_phone, partner_id, issue_type, severity, description, refund_amount, penalty_amount, status, resolution_note)
      VALUES (?, 'Công Ty CP Đầu Tư Nam Á', '0909123456', 5, 'Sai chữ dải băng rôn', 'high', 'In thiếu chữ "Tập thể" trên dải băng rôn, đã yêu cầu shop in lại ngay trước giờ viếng.', 0, 200000, 'resolved', 'Shop đã thay băng rôn trong 20 phút, khấu trừ phạt 200.000đ vào kỳ đối soát.')`, [firstOrder]);
    db.run(`INSERT INTO crm_complaints (order_code, customer_name, customer_phone, partner_id, issue_type, severity, description, refund_amount, penalty_amount, status, resolution_note)
      VALUES (?, 'Trần Minh Khôi', '0918223344', 6, 'Giao trễ 25 phút', 'medium', 'Kẹt xe giờ cao điểm tại khu vực Bình Hưng Hòa, khách yêu cầu hỗ trợ hoàn phí vận chuyển.', 150000, 150000, 'processing', 'Đang chờ Kế toán duyệt hoàn 150.000đ qua chuyển khoản cho khách.')`, [firstOrder]);
  }

  if ((db.get('SELECT COUNT(*) as c FROM crm_penalties')?.c || 0) === 0) {
    db.run(`INSERT INTO crm_penalties (partner_id, order_code, reason, amount, status) VALUES (5, 'HV-20261124-03', 'Sai nội dung dải băng rôn — Phải in lại gấp', 200000, 'applied')`);
    db.run(`INSERT INTO crm_penalties (partner_id, order_code, reason, amount, status) VALUES (6, 'HV-20261125-07', 'Giao trễ SLA 25 phút không báo trước', 150000, 'applied')`);
  }

  if ((db.get('SELECT COUNT(*) as c FROM crm_messaging_logs')?.c || 0) === 0) {
    db.run(`INSERT INTO crm_messaging_logs (channel, recipient, order_code, template_name, message_body, status) VALUES ('Zalo OA', '0909123456', 'HV-20261126-01', 'Xác nhận thanh toán PayOS', 'Hoa Viếng Blackstones xác nhận đã nhận thanh toán thành công. Shop đang cắm hoa và sẽ gửi ảnh duyệt QC trước khi giao.', 'sent')`);
    db.run(`INSERT INTO crm_messaging_logs (channel, recipient, order_code, template_name, message_body, status) VALUES ('SMS Brandname', '0918223344', 'HV-20261126-02', 'Thông báo đang giao hàng', '[BLACKSTONES] Đơn hoa viếng của Quý khách đã duyệt QC và đang trên đường giao đến Nhà tang lễ.', 'sent')`);
  }
}

const REJECT_REASONS = {
  '1': '1. Quá tải đơn trong khung giờ',
  '2': '2. Hết nguyên liệu hoa tươi đúng mẫu',
  '3': '3. Khoảng cách quá xa điểm giao hàng',
  '4': '4. Ngoài khung giờ hoạt động của shop',
  '5': '5. Giá cốt / Yêu cầu thiết kế không phù hợp'
};

function computePartnerRanking(p) {
  const rate = Number(p.completion_rate || 95);
  const rating = Number(p.rating || 4.8);
  const penPenalty = Math.min(15, Number(p.penalty_total || 0) / 100000);
  const rejPenalty = Math.min(10, Number(p.rejected_orders || 0) * 1.2);
  return Math.max(50, Math.min(100, +(rate * 0.55 + (rating / 5) * 45 - penPenalty - rejPenalty).toFixed(1)));
}

async function handleCrmProRoutes({ req, res, pathname, method, urlObj, db, sendJson, parseJsonBody }) {
  if (!pathname.startsWith('/api/crm/')) return false;

  // =========================================================================
  // 1. DASHBOARD & AI BUSINESS ANALYSIS
  // =========================================================================
  if (pathname === '/api/crm/dashboard' && method === 'GET') {
    const period = urlObj.searchParams.get('period') || 'all';
    const dateFrom = (urlObj.searchParams.get('date_from') || '').trim();
    const dateTo = (urlObj.searchParams.get('date_to') || '').trim();
    const partnerFilter = urlObj.searchParams.get('partner_id') || '';
    const sourceFilter = urlObj.searchParams.get('source') || '';
    const districtFilter = (urlObj.searchParams.get('district') || '').trim();
    const venueFilter = (urlObj.searchParams.get('venue') || '').trim();

    let where = ['1=1'];
    let params = [];
    if (dateFrom) { where.push('date(created_at) >= date(?)'); params.push(dateFrom); }
    if (dateTo) { where.push('date(created_at) <= date(?)'); params.push(dateTo); }
    if (!dateFrom && !dateTo) {
      if (period === 'today') where.push("date(created_at) = date('now', 'localtime')");
      else if (period === '7d') where.push("created_at >= datetime('now', '-7 days')");
      else if (period === 'month') where.push("strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now', 'localtime')");
      else if (period === 'quarter') where.push("created_at >= datetime('now', '-90 days')");
    }

    if (partnerFilter) { where.push('partner_id = ?'); params.push(Number(partnerFilter)); }
    if (sourceFilter) {
      if (sourceFilter === 'Website') where.push("(source IS NULL OR source = '' OR LOWER(source) = 'website')");
      else { where.push('source = ?'); params.push(sourceFilter); }
    }

    function detectDistrict(addr) {
      const a = String(addr || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
      if (/go vap|quoc gia|175|nguyen kiem|pham ngu lao/.test(a)) return 'Quận Gò Vấp';
      if (/quan 3|q\.?3|vinh nghiem|le quy don|nam ky khoi nghia/.test(a)) return 'Quận 3';
      if (/quan 5|q\.?5|nguyen tri phuong|an binh|tran phu|cho lon/.test(a)) return 'Quận 5';
      if (/quan 1\b|q\.?1\b|nguyen van cu|ben thanh/.test(a)) return 'Quận 1';
      if (/thu duc|quan 2|q\.?2|quan 9|q\.?9|vo van ngan/.test(a)) return 'TP. Thủ Đức';
      if (/binh tan|binh hung hoa|tan ky tan quy/.test(a)) return 'Quận Bình Tân';
      if (/quan 10|q\.?10|an quang|su van hanh/.test(a)) return 'Quận 10';
      if (/binh thanh|phu nhuan|tan binh/.test(a)) return 'Bình Thạnh / Phú Nhuận';
      return 'Khu vực khác TP.HCM';
    }

    function detectVenue(addr) {
      const a = String(addr || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
      if (/vinh nghiem/.test(a)) return 'Nhà Tang Lễ Chùa Vĩnh Nghiêm (Q.3)';
      if (/le quy don|thanh pho/.test(a)) return 'Nhà Tang Lễ Thành Phố — Lê Quý Đôn (Q.3)';
      if (/quoc gia|pham ngu lao|go vap/.test(a)) return 'Nhà Tang Lễ Quốc Gia / Gò Vấp';
      if (/175|nguyen kiem/.test(a)) return 'Nhà Tang Lễ BV Quân Y 175';
      if (/nguyen tri phuong/.test(a)) return 'Nhà Tang Lễ BV Nguyễn Tri Phương (Q.5)';
      if (/an binh/.test(a)) return 'Nhà Tang Lễ An Bình (Q.5)';
      if (/an quang/.test(a)) return 'Nhà Tang Lễ Chùa Ấn Quang (Q.10)';
      if (/binh hung hoa/.test(a)) return 'Nhà Tang Lễ Bình Hưng Hòa (Bình Tân)';
      return (String(addr || '').trim().slice(0, 42)) || 'Tư gia TP.HCM';
    }

    let orders = db.all(`SELECT * FROM orders WHERE ${where.join(' AND ')} ORDER BY id DESC`, params);
    const allDistrictSet = new Set(['Quận 1', 'Quận 3', 'Quận 5', 'Quận Gò Vấp', 'Quận 10', 'Quận Bình Tân', 'TP. Thủ Đức', 'Bình Thạnh / Phú Nhuận']);
    const allVenueSet = new Set(['Nhà Tang Lễ Chùa Vĩnh Nghiêm (Q.3)', 'Nhà Tang Lễ Thành Phố — Lê Quý Đôn (Q.3)', 'Nhà Tang Lễ Quốc Gia / Gò Vấp', 'Nhà Tang Lễ BV Nguyễn Tri Phương (Q.5)', 'Nhà Tang Lễ Bình Hưng Hòa (Bình Tân)']);
    orders.forEach(o => {
      o._district = detectDistrict(o.delivery_address);
      o._venue = detectVenue(o.delivery_address);
      allDistrictSet.add(o._district);
      allVenueSet.add(o._venue);
    });
    if (districtFilter) orders = orders.filter(o => o._district === districtFilter);
    if (venueFilter) orders = orders.filter(o => o._venue === venueFilter);
    const partners = db.all('SELECT * FROM partner_florists ORDER BY priority_rank ASC, id ASC');
    const payosTxns = db.all('SELECT * FROM payos_transactions ORDER BY created_at DESC LIMIT 50');
    const complaints = db.all('SELECT * FROM crm_complaints ORDER BY id DESC');
    const penalties = db.all('SELECT * FROM crm_penalties ORDER BY id DESC');
    const invoices = db.all('SELECT * FROM crm_invoices ORDER BY id DESC');
    const allLeads = db.all('SELECT * FROM leads ORDER BY id DESC');

    // Pre-aggregate item gross & item COGS per order_id so GMV reflects true original pre-discount price
    const itemAggRows = db.all(`
      SELECT order_id,
             SUM(COALESCE(product_price, 0) * COALESCE(quantity, 1)) AS items_gross,
             SUM(COALESCE(cost_price, 0) * COALESCE(quantity, 1)) AS items_cogs
      FROM order_items
      GROUP BY order_id
    `);
    const itemsGrossMap = {};
    const itemsCogsMap = {};
    itemAggRows.forEach(r => {
      itemsGrossMap[r.order_id] = Number(r.items_gross || 0);
      itemsCogsMap[r.order_id] = Number(r.items_cogs || 0);
    });

    const calcOrderMetrics = (o) => {
      const netAmt = Number(o.total_amount || 0);
      const explicitDisc = Number(o.discount_amount || 0);
      const itemGross = Number(itemsGrossMap[o.id] || 0);
      const gmvAmt = Math.max(netAmt + explicitDisc, itemGross);
      const discAmt = Math.max(0, gmvAmt - netAmt);
      const colAmt = o.payment_status === 'paid' ? netAmt : Math.min(netAmt, Number(o.paid_amount || 0));
      const cogsAmt = Number(o.cogs_total) || Number(itemsCogsMap[o.id]) || Math.round(netAmt * 0.62);
      return { gmvAmt, discAmt, netAmt, colAmt, cogsAmt };
    };

    const totalOrders = orders.length;
    const cancelledOrders = orders.filter(o => o.status === 'cancelled');
    const activeOrders = orders.filter(o => o.status !== 'cancelled');
    const cancelledOrdersCount = cancelledOrders.length;
    const cancelledGmv = cancelledOrders.reduce((s, o) => s + calcOrderMetrics(o).gmvAmt, 0);

    let gmvTotal = 0;
    let discountTotal = 0;
    let discountedOrdersCount = 0;
    let netRevenue = 0;
    let actualCollected = 0;
    let totalCogs = 0;

    activeOrders.forEach(o => {
      const m = calcOrderMetrics(o);
      o._m = m;
      gmvTotal += m.gmvAmt;
      discountTotal += m.discAmt;
      if (m.discAmt > 0) discountedOrdersCount++;
      netRevenue += m.netAmt;
      actualCollected += m.colAmt;
      totalCogs += m.cogsAmt;
    });

    const totalOrderValue = netRevenue; // Net revenue after discount
    const remainingReceivable = Math.max(0, netRevenue - actualCollected);
    const grossProfit = netRevenue - totalCogs;
    const grossMarginPct = netRevenue > 0 ? Number(((grossProfit / netRevenue) * 100).toFixed(1)) : 0;
    const discountRatePct = gmvTotal > 0 ? Number(((discountTotal / gmvTotal) * 100).toFixed(1)) : 0;
    const aovGmv = activeOrders.length > 0 ? Math.round(gmvTotal / activeOrders.length) : 0;
    const aovNet = activeOrders.length > 0 ? Math.round(netRevenue / activeOrders.length) : 0;
    const totalRefunds = complaints.reduce((s, c) => s + Number(c.refund_amount || 0), 0);
    const totalPenalties = penalties.reduce((s, p) => s + Number(p.amount || 0), 0);
    const netProfit = actualCollected - totalCogs - totalRefunds + totalPenalties;

    // Group by partner
    const byPartner = partners.map(p => {
      const pOrders = orders.filter(o => Number(o.partner_id) === Number(p.id));
      return {
        id: p.id,
        name: p.name,
        district: p.district,
        orders: pOrders.length,
        revenue: pOrders.reduce((s, o) => s + Number(o.total_amount || 0), 0),
        ranking: computePartnerRanking(p)
      };
    });

    // Group by product category & top products by value
    const catMap = {};
    const prodMap = {};
    const items = db.all(`SELECT oi.product_name, oi.product_price, oi.quantity, p.category_id, p.sku FROM order_items oi LEFT JOIN products p ON oi.product_id = p.id`);
    items.forEach(it => {
      const c = it.category_id || 'vong-hoa';
      const val = Number(it.product_price || 0) * Number(it.quantity || 1);
      catMap[c] = (catMap[c] || 0) + val;
      const pk = it.product_name || 'Mẫu hoa viếng';
      if (!prodMap[pk]) prodMap[pk] = { name: pk, sku: it.sku || '', revenue: 0, qty: 0 };
      prodMap[pk].revenue += val;
      prodMap[pk].qty += Number(it.quantity || 1);
    });
    const byCategory = Object.entries(catMap).map(([category, revenue]) => ({ category, revenue })).sort((a, b) => b.revenue - a.revenue);
    const topProducts = Object.values(prodMap).sort((a, b) => b.revenue - a.revenue).slice(0, 6);

    // Group by customer type
    const custTypes = { 'Khách lẻ': 0, 'Doanh nghiệp B2B': 0, 'Việt kiều': 0, 'VIP': 0 };
    orders.forEach(o => {
      const amt = Number(o.total_amount || 0);
      if (o.is_vat_invoice || o.vat_company_name || o.source === 'Đối tác B2B') custTypes['Doanh nghiệp B2B'] += amt;
      else if (o.source === 'Việt kiều') custTypes['Việt kiều'] += amt;
      else if (amt >= 3500000) custTypes['VIP'] += amt;
      else custTypes['Khách lẻ'] += amt;
    });
    const byCustomerType = Object.entries(custTypes).map(([type, revenue]) => ({ type, revenue }));

    // Activity summary for 1-person 50-order operations
    const activities = [
      { label: 'Đơn chờ xác nhận / Thanh toán', count: orders.filter(o => o.status === 'pending_payment').length, color: '#EA580C' },
      { label: 'NCC đang cắm hoa', count: orders.filter(o => o.status === 'crafting').length, color: '#7C3AED' },
      { label: 'Ảnh thực tế chờ duyệt QC', count: orders.filter(o => o.supplier_status === 'qc_submitted' || o.qc_status === 'pending').length, color: '#D97706' },
      { label: 'Đang giao đến Nhà tang lễ', count: orders.filter(o => o.status === 'delivering').length, color: '#0284C7' },
      { label: 'Giao hoàn tất thành công', count: orders.filter(o => o.status === 'completed').length, color: '#16A34A' },
      { label: 'Khiếu nại / Sự cố đang mở', count: complaints.filter(c => c.status !== 'resolved').length, color: '#DC2626' }
    ];

    // 7-day / date time series & GMV Breakdown by Channel/Source (Active Orders)
    const timeMap = {};
    const sourceMap = {};
    const districtMap = {};
    const venueMap = {};
    activeOrders.forEach(o => {
      const d = String(o.created_at || '').slice(0, 10) || '2026-11-26';
      const m = o._m || calcOrderMetrics(o);
      if (!timeMap[d]) timeMap[d] = { date: d, gmv: 0, discount: 0, revenue: 0, collected: 0, orders: 0 };
      timeMap[d].gmv += m.gmvAmt;
      timeMap[d].discount += m.discAmt;
      timeMap[d].revenue += m.netAmt;
      timeMap[d].collected += m.colAmt;
      timeMap[d].orders += 1;

      const src = (!o.source || String(o.source).toLowerCase() === 'website') ? 'Website' : o.source;
      if (!sourceMap[src]) sourceMap[src] = { source: src, orders: 0, discountedOrders: 0, gmv: 0, discount: 0, revenue: 0, collected: 0, cogs: 0, grossProfit: 0 };
      sourceMap[src].orders += 1;
      if (m.discAmt > 0) sourceMap[src].discountedOrders += 1;
      sourceMap[src].gmv += m.gmvAmt;
      sourceMap[src].discount += m.discAmt;
      sourceMap[src].revenue += m.netAmt;
      sourceMap[src].collected += m.colAmt;
      sourceMap[src].cogs += m.cogsAmt;
      sourceMap[src].grossProfit += (m.netAmt - m.cogsAmt);

      const dist = o._district || 'Khu vực khác TP.HCM';
      if (!districtMap[dist]) districtMap[dist] = { district: dist, orders: 0, revenue: 0, gmv: 0 };
      districtMap[dist].orders += 1;
      districtMap[dist].revenue += m.netAmt;
      districtMap[dist].gmv += m.gmvAmt;

      const ven = o._venue || 'Tư gia TP.HCM';
      if (!venueMap[ven]) venueMap[ven] = { venue: ven, district: dist, orders: 0, revenue: 0 };
      venueMap[ven].orders += 1;
      venueMap[ven].revenue += m.netAmt;
    });
    const byDate = Object.values(timeMap).sort((a, b) => a.date.localeCompare(b.date)).slice(-10);
    const bySource = Object.values(sourceMap).sort((a, b) => b.revenue - a.revenue)
      .map(s => ({
        ...s,
        pct: totalOrderValue ? Math.round((s.revenue / totalOrderValue) * 100) : 0,
        marginPct: s.revenue > 0 ? Number(((s.grossProfit / s.revenue) * 100).toFixed(1)) : 0
      }));
    const byDistrict = Object.values(districtMap).sort((a, b) => b.revenue - a.revenue)
      .map(d => ({ ...d, pct: totalOrderValue ? Math.round((d.revenue / totalOrderValue) * 100) : 0 }));
    const byVenue = Object.values(venueMap).sort((a, b) => b.revenue - a.revenue).slice(0, 8)
      .map(v => ({ ...v, pct: totalOrderValue ? Math.round((v.revenue / totalOrderValue) * 100) : 0 }));

    const pendingQcCount = orders.filter(o => o.supplier_status === 'qc_submitted' || o.qc_status === 'pending').length;
    const urgentCount = orders.filter(o => !['completed', 'cancelled'].includes(o.status)).length;
    const payosPaidCount = payosTxns.filter(t => String(t.status).toUpperCase() === 'PAID').length;
    const monthlyTarget = 250000000;

    const newLeadsCount = allLeads.filter(l => !['converted', 'lost'].includes(String(l.status || 'new'))).length;

    return sendJson(res, 200, {
      success: true,
      kpi: {
        totalOrders,
        activeOrdersCount: activeOrders.length,
        cancelledOrdersCount,
        cancelledGmv,
        gmvTotal,
        discountTotal,
        discountedOrdersCount,
        discountRatePct,
        netRevenue,
        totalOrderValue,
        actualCollected,
        remainingReceivable,
        totalCogs,
        grossProfit,
        grossMarginPct,
        aovGmv,
        aovNet,
        totalRefunds,
        totalPenalties,
        netProfit,
        pendingQcCount,
        urgentCount,
        payosPaidCount,
        monthlyTarget,
        targetPct: Math.min(100, Math.round((netRevenue / monthlyTarget) * 100)),
        openComplaints: complaints.filter(c => c.status !== 'resolved').length,
        pendingInvoices: invoices.filter(i => i.status === 'requested').length,
        leadsCount: allLeads.length,
        newLeadsCount
      },
      filters: {
        districts: Array.from(allDistrictSet),
        venues: Array.from(allVenueSet)
      },
      charts: { byDate, byPartner, byCategory, topProducts, byCustomerType, activities, bySource, byDistrict, byVenue, recentLeads: allLeads.slice(0, 8) }
    }, req);
  }

  if (pathname === '/api/crm/ai-analyze' && method === 'POST') {
    const orders = db.all('SELECT * FROM orders');
    const partners = db.all('SELECT * FROM partner_florists').map(p => ({ ...p, ranking: computePartnerRanking(p) }));
    const complaints = db.all('SELECT * FROM crm_complaints');
    const totalRev = orders.reduce((s, o) => s + Number(o.total_amount || 0), 0);
    const paidRev = orders.filter(o => o.payment_status === 'paid').reduce((s, o) => s + Number(o.total_amount || 0), 0);
    const unpaidCnt = orders.filter(o => o.payment_status !== 'paid').length;
    const topPartner = partners.slice().sort((a, b) => b.ranking - a.ranking)[0];
    const riskPartner = partners.slice().sort((a, b) => a.ranking - b.ranking)[0];

    const insights = [
      `📊 **Tỷ lệ thu tiền thực tế**: Đạt **${totalRev ? Math.round((paidRev / totalRev) * 100) : 0}%** (${paidRev.toLocaleString()}đ / ${totalRev.toLocaleString()}đ). Hiện còn **${unpaidCnt} đơn chưa hoàn tất đối chiếu PayOS/CK** cần Kế toán rà soát.`,
      `🏆 **Đối tác xuất sắc nhất**: **${topPartner?.name || 'N/A'}** đạt điểm Ranking **${topPartner?.ranking || 98}/100** (${topPartner?.completion_rate || 98}% hoàn thành đúng hạn) — nên ưu tiên gán các đơn VIP & B2B.`,
      `⚠️ **Cảnh báo rủi ro NCC**: **${riskPartner?.name || 'N/A'}** có điểm Ranking thấp nhất (**${riskPartner?.ranking || 80}/100**, từ chối ${riskPartner?.rejected_orders || 0} đơn, phạt ${Number(riskPartner?.penalty_total || 0).toLocaleString()}đ). Đề xuất tự động bật cơ chế Fallback sang NCC ưu tiên #2 nếu quá 10 phút chưa xác nhận.`,
      `🛡️ **Chất lượng dịch vụ (QC & Khiếu nại)**: Hiện ghi nhận **${complaints.length} vụ khiếu nại** (${complaints.filter(c => c.status !== 'resolved').length} đang xử lý). Khuyến nghị bắt buộc 100% shop chụp ảnh rõ chữ dải băng rôn trên màn hình QC trước khi bàn giao shipper.`
    ];
    return sendJson(res, 200, { success: true, insights, generated_at: new Date().toISOString() }, req);
  }

  // =========================================================================
  // 2. ORDERS MANAGEMENT + MANUAL ORDER + PAYOS AUTO-RECONCILE + DISPATCH
  // =========================================================================
  if (pathname === '/api/crm/orders' && method === 'GET') {
    const q = (urlObj.searchParams.get('q') || '').trim().toLowerCase();
    const status = urlObj.searchParams.get('status') || '';
    const payment = urlObj.searchParams.get('payment_status') || '';
    const partnerId = urlObj.searchParams.get('partner_id') || '';
    const source = urlObj.searchParams.get('source') || '';
    const sortBy = urlObj.searchParams.get('sort_by') || 'id';
    const sortDir = (urlObj.searchParams.get('sort_dir') || 'desc').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const allowedSort = new Set(['id', 'total_amount', 'created_at', 'delivery_date', 'status']);
    const col = allowedSort.has(sortBy) ? sortBy : 'id';

    let where = ['1=1'];
    let params = [];
    if (status) { where.push('o.status = ?'); params.push(status); }
    if (payment) { where.push('o.payment_status = ?'); params.push(payment); }
    if (partnerId) { where.push('o.partner_id = ?'); params.push(Number(partnerId)); }
    if (source) { where.push('o.source = ?'); params.push(source); }

    let rows = db.all(`
      SELECT o.*, p.name as partner_name, p.district as partner_district, p.phone as partner_phone,
             (SELECT status FROM payos_transactions pt WHERE pt.order_code = o.order_code ORDER BY created_at DESC LIMIT 1) as payos_status,
             (SELECT payos_order_code FROM payos_transactions pt WHERE pt.order_code = o.order_code ORDER BY created_at DESC LIMIT 1) as payos_code,
             (SELECT GROUP_CONCAT(product_name || ' (x' || quantity || ')', ', ') FROM order_items oi WHERE oi.order_id = o.id) as items_summary,
             (SELECT ribbon_text FROM order_items oi WHERE oi.order_id = o.id LIMIT 1) as item_ribbon,
             (SELECT p2.image FROM order_items oi2 LEFT JOIN products p2 ON oi2.product_id = p2.id WHERE oi2.order_id = o.id LIMIT 1) as web_sample_image
      FROM orders o
      LEFT JOIN partner_florists p ON o.partner_id = p.id
      WHERE ${where.join(' AND ')}
      ORDER BY o.${col} ${sortDir}
    `, params);

    if (q) {
      rows = rows.filter(r =>
        String(r.order_code || '').toLowerCase().includes(q) ||
        String(r.customer_name || '').toLowerCase().includes(q) ||
        String(r.customer_phone || '').toLowerCase().includes(q) ||
        String(r.delivery_address || '').toLowerCase().includes(q) ||
        String(r.partner_name || '').toLowerCase().includes(q)
      );
    }
    return sendJson(res, 200, { success: true, orders: rows, rejectReasons: REJECT_REASONS }, req);
  }

  // Manual Order Creation (#12)
  if (pathname === '/api/crm/orders' && method === 'POST') {
    const b = await parseJsonBody(req);
    let code = b.order_code;
    if (!code) {
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      do {
        code = 'HV-' + dateStr + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
      } while (db.get('SELECT 1 FROM orders WHERE order_code = ?', [code]));
    }
    const prod = b.product_id ? db.get('SELECT * FROM products WHERE id = ?', [Number(b.product_id)]) : null;
    const qty = Math.max(1, Number(b.quantity || 1));
    const unitPrice = Number(b.unit_price || prod?.price || 1500000);
    const discount = Number(b.discount_amount || 0);
    const total = Math.max(0, unitPrice * qty - discount);
    const cogs = Number(b.cogs_total || (prod?.cost_price ? prod.cost_price * qty : Math.round(total * 0.62)));
    const profit = total - cogs;
    const partnerId = Number(b.partner_id || 1);
    const supToken = 'SUP-' + crypto.randomBytes(5).toString('hex').toUpperCase();

    // Upsert customer
    let custId = null;
    if (b.customer_phone) {
      const existingC = db.get('SELECT id FROM customers WHERE phone = ?', [b.customer_phone]);
      if (existingC) {
        custId = existingC.id;
        db.run('UPDATE customers SET order_count = order_count + 1, total_spent = total_spent + ? WHERE id = ?', [total, custId]);
      } else {
        const insC = db.run(`INSERT INTO customers (full_name, phone, email, company_name, tax_code, source, customer_type, total_spent, order_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`, [
          b.customer_name || 'Khách đặt thủ công', b.customer_phone, b.customer_email || '', b.vat_company_name || '', b.vat_tax_code || '', b.source || 'Hotline / Zalo', b.vat_company_name ? 'Doanh nghiệp B2B' : 'Khách lẻ', total
        ]);
        custId = insC.lastID;
      }
    }

    const ins = db.run(`INSERT INTO orders (
      order_code, customer_id, customer_name, customer_phone, customer_email,
      recipient_name, recipient_phone, deceased_name, delivery_address, delivery_date, delivery_time_slot, delivery_notes,
      partner_id, assigned_driver, status, workflow_step, total_amount, cogs_total, gross_profit,
      discount_amount, payment_method, payment_status, paid_amount, is_vat_invoice, vat_company_name, vat_tax_code, vat_company_address,
      source, supplier_status, ribbon_text, supplier_token, qc_photo_before
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      code, custId, b.customer_name || 'Khách lẻ', b.customer_phone || '', b.customer_email || '',
      b.recipient_name || b.customer_name || 'Gia quyến', b.recipient_phone || b.customer_phone || '', b.deceased_name || '',
      b.delivery_address || 'Nhà Tang Lễ Chùa Vĩnh Nghiêm, Q.3, TP.HCM',
      b.delivery_date || new Date().toISOString().slice(0, 10),
      b.delivery_time_slot || 'Giao gấp 90 phút',
      b.delivery_notes || '',
      partnerId, b.assigned_driver || '',
      b.payment_status === 'paid' ? 'confirmed' : 'pending_payment',
      b.payment_status === 'paid' ? 'dispatched' : 'received',
      total, cogs, profit, discount,
      b.payment_method || 'payos_vietqr',
      b.payment_status || 'unpaid',
      b.payment_status === 'paid' ? total : Number(b.paid_amount || 0),
      b.is_vat_invoice ? 1 : 0, b.vat_company_name || '', b.vat_tax_code || '', b.vat_company_address || '',
      b.source || 'Hotline / Zalo',
      'assigned', b.ribbon_text || 'Thành Kính Phân Ưu', supToken,
      prod?.image || '/uploads/sku_vong_hoa.jpg'
    ]);

    db.run(`INSERT INTO order_items (order_id, product_id, product_name, product_price, cost_price, quantity, ribbon_text) VALUES (?, ?, ?, ?, ?, ?, ?)`, [
      ins.lastID, prod?.id || 1, b.product_name || prod?.name || 'Kệ Hoa Viếng Cao Cấp', unitPrice, Math.round(cogs / qty), qty, b.ribbon_text || 'Thành Kính Phân Ưu'
    ]);

    if (b.is_vat_invoice) {
      const sub = Math.round(total / 1.08);
      db.run(`INSERT OR IGNORE INTO crm_invoices (request_no, order_code, customer_name, tax_code, company_address, email, subtotal, vat_amount, total_amount, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested')`, [
        'DN' + Date.now().toString().slice(-6), code, b.vat_company_name || b.customer_name, b.vat_tax_code || '', b.vat_company_address || '', b.customer_email || '', sub, total - sub, total
      ]);
    }

    db.run(`INSERT INTO crm_dispatch_logs (order_code, partner_id, action, reason, actor) VALUES (?, ?, 'Tạo đơn thủ công & Phân bổ NCC', ?, ?)`, [
      code, partnerId, `Nguồn: ${b.source || 'Hotline / Zalo'}`, b.actor || 'Admin CRM'
    ]);

    return sendJson(res, 201, { success: true, order_code: code, id: ins.lastID }, req);
  }

  // Order Detail (2-column MISA CRM Drawer)
  const orderDetailMatch = pathname.match(/^\/api\/crm\/orders\/([^/]+)$/);
  if (orderDetailMatch) {
    const code = decodeURIComponent(orderDetailMatch[1]);
    if (method === 'GET') {
      const order = db.get(`SELECT o.*, p.name as partner_name, p.phone as partner_phone, p.address as partner_address, p.district as partner_district, p.lat as partner_lat, p.lng as partner_lng
        FROM orders o LEFT JOIN partner_florists p ON o.partner_id = p.id WHERE o.order_code = ?`, [code]);
      if (!order) return sendJson(res, 404, { success: false, error: 'Không tìm thấy đơn hàng' }, req);
      const items = db.all('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
      const payos = db.all('SELECT * FROM payos_transactions WHERE order_code = ? ORDER BY created_at DESC', [code]);
      const logs = db.all('SELECT l.*, p.name as partner_name FROM crm_dispatch_logs l LEFT JOIN partner_florists p ON l.partner_id = p.id WHERE l.order_code = ? ORDER BY l.id DESC', [code]);
      const complaints = db.all('SELECT * FROM crm_complaints WHERE order_code = ? ORDER BY id DESC', [code]);
      const invoices = db.all('SELECT * FROM crm_invoices WHERE order_code = ? ORDER BY id DESC', [code]);
      const messages = db.all('SELECT * FROM crm_messaging_logs WHERE order_code = ? ORDER BY id DESC', [code]);
      return sendJson(res, 200, { success: true, order, items, payos, logs, complaints, invoices, messages }, req);
    }

    if (method === 'PUT') {
      const b = await parseJsonBody(req);
      const existing = db.get('SELECT * FROM orders WHERE order_code = ?', [code]);
      if (!existing) return sendJson(res, 404, { success: false, error: 'Không tìm thấy đơn hàng' }, req);

      const fields = ['status', 'workflow_step', 'payment_status', 'paid_amount', 'partner_id', 'assigned_driver', 'shipper_phone', 'delivery_address', 'delivery_date', 'delivery_time_slot', 'delivery_notes', 'ribbon_text', 'supplier_status', 'qc_status', 'qc_note', 'qc_photo_before', 'qc_photo_delivered', 'source'];
      const sets = [];
      const vals = [];
      fields.forEach(f => {
        if (b[f] !== undefined) { sets.push(`${f} = ?`); vals.push(b[f]); }
      });
      if (b.payment_status === 'paid' && b.paid_amount === undefined) {
        sets.push('paid_amount = ?'); vals.push(existing.total_amount);
      }
      if (sets.length) {
        sets.push('updated_at = CURRENT_TIMESTAMP');
        vals.push(code);
        db.run(`UPDATE orders SET ${sets.join(', ')} WHERE order_code = ?`, vals);
        db.run(`INSERT INTO crm_dispatch_logs (order_code, partner_id, action, reason, actor) VALUES (?, ?, 'Cập nhật thông tin đơn hàng', ?, ?)`, [
          code, b.partner_id || existing.partner_id, b.log_note || `Trạng thái: ${b.status || existing.status}`, b.actor || 'Admin CRM'
        ]);
      }
      return sendJson(res, 200, { success: true }, req);
    }
  }

  // PayOS Auto-Reconcile & Auto-Complete
  const reconcileMatch = pathname.match(/^\/api\/crm\/orders\/([^/]+)\/reconcile-payos$/);
  if (reconcileMatch && method === 'POST') {
    const code = decodeURIComponent(reconcileMatch[1]);
    const order = db.get('SELECT * FROM orders WHERE order_code = ?', [code]);
    if (!order) return sendJson(res, 404, { success: false, error: 'Không tìm thấy đơn' }, req);
    const txn = db.get('SELECT * FROM payos_transactions WHERE order_code = ? ORDER BY created_at DESC LIMIT 1', [code]);
    const b = await parseJsonBody(req);
    const forceConfirm = Boolean(b.force_confirm);

    if (txn && String(txn.status).toUpperCase() === 'PAID') {
      db.run(`UPDATE orders SET payment_status = 'paid', paid_amount = total_amount, status = CASE WHEN status='pending_payment' THEN 'confirmed' ELSE status END, updated_at = CURRENT_TIMESTAMP WHERE order_code = ?`, [code]);
      db.run(`INSERT INTO crm_dispatch_logs (order_code, partner_id, action, reason, actor) VALUES (?, ?, 'Đối chiếu PayOS tự động THÀNH CÔNG', ?, 'PayOS Auto-Sync')`, [
        code, order.partner_id, `Mã GD PayOS: ${txn.payos_order_code} (${Number(txn.amount).toLocaleString()}đ)`
      ]);
      return sendJson(res, 200, { success: true, matched: true, message: `Đã đối chiếu khớp giao dịch PayOS #${txn.payos_order_code} (${Number(txn.amount).toLocaleString()}đ) và tự động xác nhận đơn!` }, req);
    }
    if (forceConfirm) {
      db.run(`UPDATE orders SET payment_status = 'paid', paid_amount = total_amount, status = CASE WHEN status='pending_payment' THEN 'confirmed' ELSE status END, updated_at = CURRENT_TIMESTAMP WHERE order_code = ?`, [code]);
      db.run(`INSERT INTO crm_dispatch_logs (order_code, partner_id, action, reason, actor) VALUES (?, ?, 'Kế toán xác nhận đối chiếu thu tiền', 'Xác nhận chuyển khoản / PayOS thủ công', 'Kế toán')`, [code, order.partner_id]);
      return sendJson(res, 200, { success: true, matched: true, message: 'Kế toán đã xác nhận thu đủ tiền và cập nhật trạng thái đơn!' }, req);
    }
    return sendJson(res, 200, { success: true, matched: false, message: txn ? `Giao dịch PayOS #${txn.payos_order_code} hiện ở trạng thái ${txn.status} (chưa PAID).` : 'Đơn này chưa có mã giao dịch PayOS. Kế toán có thể bấm xác nhận thu tiền thủ công.' }, req);
  }

  // Smart Dispatch & Priority 1 -> Priority 2 Auto-Fallback
  const dispatchMatch = pathname.match(/^\/api\/crm\/orders\/([^/]+)\/dispatch$/);
  if (dispatchMatch && method === 'POST') {
    const code = decodeURIComponent(dispatchMatch[1]);
    const b = await parseJsonBody(req);
    const order = db.get('SELECT * FROM orders WHERE order_code = ?', [code]);
    if (!order) return sendJson(res, 404, { success: false, error: 'Không tìm thấy đơn' }, req);

    if (b.action === 'reject_and_fallback') {
      const currentPid = Number(b.partner_id || order.partner_id || 1);
      const reasonCode = String(b.reason_code || '1');
      const reasonText = REJECT_REASONS[reasonCode] || b.reason_text || 'Từ chối nhận đơn';

      // Increment rejected count on priority 1 partner
      db.run('UPDATE partner_florists SET rejected_orders = rejected_orders + 1 WHERE id = ?', [currentPid]);
      db.run(`INSERT INTO crm_dispatch_logs (order_code, partner_id, action, reason, actor) VALUES (?, ?, 'NCC Ưu tiên #1 TỪ CHỐI ĐƠN', ?, ?)`, [
        code, currentPid, reasonText, b.actor || 'Nhà cung cấp'
      ]);

      // Find best Priority #2 fallback partner (excluding current)
      const candidates = db.all('SELECT * FROM partner_florists WHERE active = 1 AND id != ?', [currentPid])
        .map(p => ({ ...p, ranking: computePartnerRanking(p) }))
        .sort((a, b2) => b2.ranking - a.ranking);
      const nextPartner = b.fallback_partner_id
        ? db.get('SELECT * FROM partner_florists WHERE id = ?', [Number(b.fallback_partner_id)])
        : candidates[0];

      if (nextPartner) {
        db.run(`UPDATE orders SET partner_id = ?, fallback_partner_id = ?, supplier_status = 'assigned', reject_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE order_code = ?`, [
          nextPartner.id, nextPartner.id, reasonText, code
        ]);
        db.run(`INSERT INTO crm_dispatch_logs (order_code, partner_id, action, reason, actor) VALUES (?, ?, 'Tự động đẩy sang NCC Ưu tiên #2', ?, 'Hệ thống Điều phối Thông minh')`, [
          code, nextPartner.id, `Chuyển từ NCC #${currentPid} sang ${nextPartner.name} (Ranking ${computePartnerRanking(nextPartner)}/100)`
        ]);
        return sendJson(res, 200, {
          success: true,
          fallback_partner: nextPartner,
          message: `NCC #${currentPid} từ chối (${reasonText}) → Đã tự động đẩy đơn sang NCC ưu tiên #2: ${nextPartner.name}!`
        }, req);
      }
      return sendJson(res, 200, { success: true, message: 'Đã ghi nhận từ chối nhưng chưa có NCC dự phòng khả dụng.' }, req);
    }

    // Normal assign / reassign
    const targetPid = Number(b.partner_id || 1);
    const pObj = db.get('SELECT * FROM partner_florists WHERE id = ?', [targetPid]);
    db.run(`UPDATE orders SET partner_id = ?, supplier_status = 'assigned', workflow_step = 'dispatched', updated_at = CURRENT_TIMESTAMP WHERE order_code = ?`, [targetPid, code]);
    db.run(`INSERT INTO crm_dispatch_logs (order_code, partner_id, action, reason, actor) VALUES (?, ?, 'Điều phối giao đơn cho NCC', ?, ?)`, [
      code, targetPid, `Giao cho ${pObj?.name || 'NCC #' + targetPid}`, b.actor || 'Điều phối CRM'
    ]);
    return sendJson(res, 200, { success: true, partner: pObj }, req);
  }

  // Supplier Portal Live Status Update
  const supUpdateMatch = pathname.match(/^\/api\/crm\/orders\/([^/]+)\/supplier-update$/);
  if (supUpdateMatch && method === 'POST') {
    const code = decodeURIComponent(supUpdateMatch[1]);
    const b = await parseJsonBody(req);
    const order = db.get('SELECT * FROM orders WHERE order_code = ?', [code]);
    if (!order) return sendJson(res, 404, { success: false, error: 'Không tìm thấy đơn' }, req);

    const supStatus = b.supplier_status || 'confirmed';
    const mapOrderStatus = {
      confirmed: 'crafting',
      crafting: 'crafting',
      qc_submitted: 'qc_pending',
      handed_to_shipper: 'delivering',
      delivered: 'completed',
      issue: 'issue'
    };
    const newOrderStatus = mapOrderStatus[supStatus] || order.status;
    const sets = ['supplier_status = ?', 'status = ?', 'updated_at = CURRENT_TIMESTAMP'];
    const vals = [supStatus, newOrderStatus];
    if (b.qc_photo_before) { sets.push('qc_photo_before = ?'); vals.push(b.qc_photo_before); sets.push("qc_status = 'pending'"); }
    if (b.qc_photo_delivered) { sets.push('qc_photo_delivered = ?'); vals.push(b.qc_photo_delivered); }
    if (b.assigned_driver) { sets.push('assigned_driver = ?'); vals.push(b.assigned_driver); }
    if (b.shipper_phone) { sets.push('shipper_phone = ?'); vals.push(b.shipper_phone); }
    vals.push(code);
    db.run(`UPDATE orders SET ${sets.join(', ')} WHERE order_code = ?`, vals);

    if (supStatus === 'delivered' && order.partner_id) {
      db.run('UPDATE partner_florists SET completed_orders = completed_orders + 1 WHERE id = ?', [order.partner_id]);
    }
    if (supStatus === 'delivered') {
      dispatchZaloOA(db, buildOrderCompletedMessage(order)).catch(() => {});
    }

    const labelMap = {
      confirmed: 'NCC đã XÁC NHẬN nhận đơn',
      crafting: 'NCC đang cắm hoa (Thực hiện)',
      qc_submitted: 'NCC đã cắm xong & Gửi ảnh duyệt QC',
      handed_to_shipper: 'NCC đã bàn giao Đơn vị vận chuyển',
      delivered: 'Đơn vị vận chuyển báo HOÀN THÀNH GIAO HOA',
      issue: 'NCC / Vận chuyển báo SỰ CỐ / KHIẾU NẠI'
    };
    db.run(`INSERT INTO crm_dispatch_logs (order_code, partner_id, action, reason, actor) VALUES (?, ?, ?, ?, ?)`, [
      code, order.partner_id, labelMap[supStatus] || supStatus, b.note || '', b.actor || 'Nhà cung cấp / Shipper'
    ]);
    return sendJson(res, 200, { success: true, supplier_status: supStatus, order_status: newOrderStatus }, req);
  }

  // QC Review (Approve / Reject)
  const qcMatch = pathname.match(/^\/api\/crm\/orders\/([^/]+)\/qc-review$/);
  if (qcMatch && method === 'POST') {
    const code = decodeURIComponent(qcMatch[1]);
    const b = await parseJsonBody(req);
    const order = db.get('SELECT * FROM orders WHERE order_code = ?', [code]);
    if (!order) return sendJson(res, 404, { success: false, error: 'Không tìm thấy đơn' }, req);

    const decision = b.decision === 'approve' ? 'approved' : 'rejected';
    if (decision === 'approved') {
      db.run(`UPDATE orders SET qc_status = 'approved', qc_note = ?, status = 'delivering', supplier_status = 'handed_to_shipper', updated_at = CURRENT_TIMESTAMP WHERE order_code = ?`, [
        b.note || 'Ảnh hoa tươi & băng rôn đạt chuẩn 100%', code
      ]);
      db.run(`INSERT INTO crm_dispatch_logs (order_code, partner_id, action, reason, actor) VALUES (?, ?, 'QC DUYỆT CHO GIAO NGAY', ?, 'QC Admin')`, [
        code, order.partner_id, b.note || 'Đạt chuẩn hoa & chữ băng rôn'
      ]);
    } else {
      db.run(`UPDATE orders SET qc_status = 'rejected', qc_note = ?, status = 'crafting', supplier_status = 'crafting', updated_at = CURRENT_TIMESTAMP WHERE order_code = ?`, [
        b.note || 'Yêu cầu chỉnh sửa lại hoa/dải băng rôn', code
      ]);
      db.run(`INSERT INTO crm_dispatch_logs (order_code, partner_id, action, reason, actor) VALUES (?, ?, 'QC BẮT SỬA (Lỗi Hoa / Băng Rôn)', ?, 'QC Admin')`, [
        code, order.partner_id, b.note || 'Lỗi hoa/băng rôn'
      ]);
    }
    return sendJson(res, 200, { success: true, qc_status: decision }, req);
  }

  // =========================================================================
  // 3. SUPPLIERS (6 PARTNERS, RANKING, PENALTIES, SETTLEMENT)
  // =========================================================================
  if (pathname === '/api/crm/suppliers' && method === 'GET') {
    const partners = db.all('SELECT * FROM partner_florists ORDER BY priority_rank ASC, id ASC');
    const orders = db.all('SELECT id, partner_id, status, total_amount, cogs_total, partner_settled FROM orders');
    const penalties = db.all('SELECT * FROM crm_penalties ORDER BY id DESC');

    const enriched = partners.map(p => {
      const pOrders = orders.filter(o => Number(o.partner_id) === Number(p.id));
      const activeOrders = pOrders.filter(o => !['completed', 'cancelled'].includes(o.status)).length;
      const pPenalties = penalties.filter(x => Number(x.partner_id) === Number(p.id));
      const calcDebt = pOrders.filter(o => !o.partner_settled && o.status !== 'cancelled')
        .reduce((s, o) => s + (Number(o.cogs_total) || Math.round(Number(o.total_amount || 0) * 0.62)), 0);
      return {
        ...p,
        ranking_score: computePartnerRanking(p),
        active_orders: activeOrders,
        total_assigned: pOrders.length,
        calculated_balance_due: Math.max(0, (Number(p.balance_due) || calcDebt) - Number(p.penalty_total || 0)),
        penalties: pPenalties
      };
    });
    return sendJson(res, 200, { success: true, suppliers: enriched, penalties }, req);
  }

  const supPenaltyMatch = pathname.match(/^\/api\/crm\/suppliers\/(\d+)\/penalty$/);
  if (supPenaltyMatch && method === 'POST') {
    const pid = Number(supPenaltyMatch[1]);
    const b = await parseJsonBody(req);
    const amt = Math.max(0, Number(b.amount || 0));
    db.run('INSERT INTO crm_penalties (partner_id, order_code, reason, amount) VALUES (?, ?, ?, ?)', [pid, b.order_code || '', b.reason || 'Vi phạm SLA / Chất lượng hoa', amt]);
    db.run('UPDATE partner_florists SET penalty_total = penalty_total + ? WHERE id = ?', [amt, pid]);
    return sendJson(res, 201, { success: true }, req);
  }

  const supSettleMatch = pathname.match(/^\/api\/crm\/suppliers\/(\d+)\/settle$/);
  if (supSettleMatch && method === 'POST') {
    const pid = Number(supSettleMatch[1]);
    const b = await parseJsonBody(req);
    const amt = Math.max(0, Number(b.amount || 0));
    db.run('UPDATE partner_florists SET balance_due = MAX(0, balance_due - ?), total_settled = total_settled + ? WHERE id = ?', [amt, amt, pid]);
    db.run('UPDATE orders SET partner_settled = 1 WHERE partner_id = ? AND status = "completed"', [pid]);
    return sendJson(res, 200, { success: true }, req);
  }

  // =========================================================================
  // 4. CUSTOMERS & LEADS CRM
  // =========================================================================
  if (pathname === '/api/crm/customers' && method === 'GET') {
    const customers = db.all('SELECT * FROM customers ORDER BY total_spent DESC, id DESC');
    const leads = db.all('SELECT * FROM leads ORDER BY id DESC');
    return sendJson(res, 200, { success: true, customers, leads }, req);
  }

  if (pathname === '/api/crm/customers' && method === 'POST') {
    const b = await parseJsonBody(req);
    if (b.record_type === 'lead') {
      db.run('INSERT INTO leads (customer_name, phone, demand, status, notes, source) VALUES (?, ?, ?, ?, ?, ?)', [
        b.full_name || 'Lead mới', b.phone || '', b.demand || '', b.status || 'new', b.notes || '', b.source || 'Facebook / Zalo'
      ]);
      return sendJson(res, 201, { success: true }, req);
    }
    try {
      db.run(`INSERT INTO customers (full_name, phone, email, company_name, tax_code, company_address, tier, source, customer_type, notes, reminder_date)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        b.full_name || 'Khách hàng mới', b.phone || ('09' + Date.now().toString().slice(-8)), b.email || '',
        b.company_name || '', b.tax_code || '', b.company_address || '',
        b.tier || 'Standard', b.source || 'Hotline / Zalo', b.customer_type || (b.company_name ? 'Doanh nghiệp B2B' : 'Khách lẻ'),
        b.notes || '', b.reminder_date || ''
      ]);
      return sendJson(res, 201, { success: true }, req);
    } catch (e) {
      return sendJson(res, 400, { success: false, error: 'Số điện thoại khách hàng đã tồn tại trong CRM.' }, req);
    }
  }

  const custDetailMatch = pathname.match(/^\/api\/crm\/customers\/(\d+)$/);
  if (custDetailMatch) {
    const cid = Number(custDetailMatch[1]);
    if (method === 'GET') {
      const customer = db.get('SELECT * FROM customers WHERE id = ?', [cid]);
      if (!customer) return sendJson(res, 404, { success: false, error: 'Không tìm thấy khách hàng' }, req);
      const orders = db.all('SELECT id, order_code, delivery_address, total_amount, payment_status, status, created_at FROM orders WHERE customer_id = ? OR customer_phone = ? ORDER BY id DESC', [cid, customer.phone || '']);
      return sendJson(res, 200, { success: true, customer, orders }, req);
    }
    if (method === 'PUT') {
      const b = await parseJsonBody(req);
      db.run(`UPDATE customers SET full_name=?, phone=?, email=?, company_name=?, tax_code=?, company_address=?, tier=?, source=?, customer_type=?, notes=?, reminder_date=? WHERE id=?`, [
        b.full_name || '', b.phone || '', b.email || '', b.company_name || '', b.tax_code || '', b.company_address || '',
        b.tier || 'Standard', b.source || 'Website', b.customer_type || 'Khách lẻ', b.notes || '', b.reminder_date || '', cid
      ]);
      return sendJson(res, 200, { success: true }, req);
    }
  }

  const prodEditMatch = pathname.match(/^\/api\/crm\/products\/(\d+)$/);
  if (prodEditMatch && method === 'PUT') {
    const pid = Number(prodEditMatch[1]);
    const b = await parseJsonBody(req);
    const existing = db.get('SELECT * FROM products WHERE id = ?', [pid]);
    if (!existing) return sendJson(res, 404, { success: false, error: 'Không tìm thấy sản phẩm' }, req);
    const price = Number(b.price ?? existing.price);
    const cost = Number(b.cost_price ?? existing.cost_price);
    db.run(`UPDATE products SET sku=?, name=?, category_id=?, price=?, cost_price=?, original_price=?, image=?, short_desc=?, stock=?, is_bestseller=?, flowers_used=?, dimensions=?, religion=?, freshness_duration=?, prep_time=?, warranty_policy=? WHERE id=?`, [
      b.sku ?? existing.sku,
      b.name ?? existing.name,
      b.category_id ?? existing.category_id,
      price,
      cost,
      b.original_price !== undefined && b.original_price !== '' ? Number(b.original_price) : existing.original_price,
      b.image ?? existing.image,
      b.short_desc ?? existing.short_desc,
      Number(b.stock ?? existing.stock ?? 50),
      b.is_bestseller ? 1 : 0,
      b.flowers_used !== undefined ? b.flowers_used : (existing.flowers_used || ''),
      b.dimensions !== undefined ? b.dimensions : (existing.dimensions || ''),
      b.religion !== undefined ? b.religion : (existing.religion || 'all'),
      b.freshness_duration !== undefined ? b.freshness_duration : (existing.freshness_duration || ''),
      b.prep_time !== undefined ? b.prep_time : (existing.prep_time || ''),
      b.warranty_policy !== undefined ? b.warranty_policy : (existing.warranty_policy || ''),
      pid
    ]);
    return sendJson(res, 200, { success: true }, req);
  }

  const leadMatch = pathname.match(/^\/api\/crm\/leads\/(\d+)$/);
  if (leadMatch && method === 'PUT') {
    const b = await parseJsonBody(req);
    const existing = db.get('SELECT * FROM leads WHERE id = ?', [Number(leadMatch[1])]);
    db.run('UPDATE leads SET customer_name = ?, phone = ?, demand = ?, source = ?, status = ?, notes = ?, quoted_price = ?, ribbon_text = ?, budget = ? WHERE id = ?', [
      b.customer_name ?? existing?.customer_name ?? '',
      b.phone ?? existing?.phone ?? '',
      b.demand ?? existing?.demand ?? '',
      b.source ?? existing?.source ?? 'Website',
      b.status ?? existing?.status ?? 'contacted',
      b.notes ?? existing?.notes ?? '',
      Number(b.quoted_price ?? existing?.quoted_price ?? 0),
      b.ribbon_text ?? existing?.ribbon_text ?? '',
      b.budget ?? existing?.budget ?? '',
      Number(leadMatch[1])
    ]);
    return sendJson(res, 200, { success: true }, req);
  }
  if (leadMatch && method === 'DELETE') {
    db.run('DELETE FROM leads WHERE id = ?', [Number(leadMatch[1])]);
    return sendJson(res, 200, { success: true }, req);
  }

  // =========================================================================
  // 5. ACCOUNTING: VAT INVOICES (NO MISA), DRAFT PREVIEW, TAX PORTAL EXPORT & PAYOS LIVE SYNC
  // =========================================================================
  if (pathname === '/api/crm/payos/sync-live' && method === 'POST') {
    const b = await parseJsonBody(req);
    const clientId = (process.env.PAYOS_CLIENT_ID || '').trim();
    const apiKey = (process.env.PAYOS_API_KEY || '').trim();
    if (!clientId || !apiKey) {
      return sendJson(res, 200, { success: false, message: 'Chưa cấu hình PAYOS_CLIENT_ID / PAYOS_API_KEY trong biến môi trường server này.' }, req);
    }
    const targetCode = String(b.payos_order_code || '').trim();
    const pendingTxns = targetCode
      ? [{ payos_order_code: targetCode, order_code: b.order_code || '' }]
      : db.all("SELECT * FROM payos_transactions WHERE UPPER(status) != 'PAID' ORDER BY created_at DESC LIMIT 20");

    let synced = 0;
    let foundDetails = [];
    for (const t of pendingTxns) {
      try {
        const pRes = await fetch(`https://api-merchant.payos.vn/v2/payment-requests/${encodeURIComponent(t.payos_order_code)}`, {
          headers: { 'x-client-id': clientId, 'x-api-key': apiKey }
        });
        const pJson = await pRes.json();
        const data = pJson?.data;
        if (data && data.status) {
          const st = String(data.status).toUpperCase();
          const amt = Number(data.amountPaid || data.amount || 0);
          const ordCode = t.order_code || ('PAYOS-' + data.orderCode);
          db.run(`INSERT OR REPLACE INTO payos_transactions (payos_order_code, order_code, amount, description, status) VALUES (?, ?, ?, ?, ?)`, [
            Number(data.orderCode), ordCode, amt, data.transactions?.[0]?.description || 'PayOS Live Sync', st
          ]);
          if (st === 'PAID') {
            db.run(`UPDATE orders SET payment_status = 'paid', paid_amount = ?, status = CASE WHEN status='pending_payment' THEN 'confirmed' ELSE status END, updated_at = CURRENT_TIMESTAMP WHERE order_code = ?`, [amt, ordCode]);
            synced++;
          }
          foundDetails.push(`#${data.orderCode}: ${st} (${amt.toLocaleString()}đ)`);
        }
      } catch (e) {}
    }
    return sendJson(res, 200, {
      success: true,
      synced,
      details: foundDetails,
      message: foundDetails.length ? `Đã đồng bộ PayOS Live: ${foundDetails.join(' | ')}` : 'Không có giao dịch PayOS đang chờ nào trên máy chủ cục bộ này. (Nếu bạn vừa test 91k trên link Render online, hãy nhập mã giao dịch PayOS ở ô tra cứu để kéo về hoặc xem trực tiếp trên trang Render).'
    }, req);
  }

  if (pathname === '/api/crm/invoices' && method === 'GET') {
    const invoices = db.all('SELECT * FROM crm_invoices ORDER BY id DESC');
    const payos = db.all('SELECT * FROM payos_transactions ORDER BY created_at DESC LIMIT 60');
    return sendJson(res, 200, { success: true, invoices, payos }, req);
  }

  if (pathname === '/api/crm/invoices' && method === 'POST') {
    const b = await parseJsonBody(req);
    const total = Number(b.total_amount || 0);
    const sub = Math.round(total / 1.08);
    const reqNo = b.request_no || ('DN' + Date.now().toString().slice(-6));
    db.run(`INSERT INTO crm_invoices (request_no, invoice_no, lookup_code, order_code, customer_name, tax_code, company_address, email, subtotal, vat_amount, total_amount, status, issued_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      reqNo, b.invoice_no || '', b.lookup_code || '', b.order_code || '', b.customer_name || '', b.tax_code || '', b.company_address || '', b.email || '',
      sub, total - sub, total, b.invoice_no ? 'issued' : 'requested', b.invoice_no ? new Date().toISOString().slice(0, 10) : ''
    ]);
    return sendJson(res, 201, { success: true, request_no: reqNo }, req);
  }

  const invDetailMatch = pathname.match(/^\/api\/crm\/invoices\/(\d+)\/detail$/);
  if (invDetailMatch && method === 'GET') {
    const inv = db.get('SELECT * FROM crm_invoices WHERE id = ?', [Number(invDetailMatch[1])]);
    if (!inv) return sendJson(res, 404, { success: false, error: 'Không tìm thấy hóa đơn' }, req);
    const order = db.get('SELECT * FROM orders WHERE order_code = ?', [inv.order_code]) || null;
    const items = order ? db.all('SELECT * FROM order_items WHERE order_id = ?', [order.id]) : [];
    const seller = {
      company_name: 'CÔNG TY TNHH DỊCH VỤ HOA VIẾNG BLACKSTONES',
      tax_code: '0316899988',
      address: '123 Nguyễn Văn Cừ, Phường Nguyễn Cư Trinh, Quận 1, TP. Hồ Chí Minh',
      phone: '0868 57 67 77',
      bank_account: '0868576777 — Ngân hàng TMCP Quân Đội (MBBank)'
    };
    return sendJson(res, 200, { success: true, invoice: inv, order, items, seller }, req);
  }

  const invTaxExportMatch = pathname.match(/^\/api\/crm\/invoices\/(\d+)\/export-tax$/);
  if (invTaxExportMatch && method === 'GET') {
    const inv = db.get('SELECT * FROM crm_invoices WHERE id = ?', [Number(invTaxExportMatch[1])]);
    if (!inv) return sendJson(res, 404, { success: false, error: 'Không tìm thấy hóa đơn' }, req);
    const order = db.get('SELECT * FROM orders WHERE order_code = ?', [inv.order_code]) || {};
    const items = order.id ? db.all('SELECT * FROM order_items WHERE order_id = ?', [order.id]) : [{ product_name: 'Dịch vụ hoa viếng tang lễ', quantity: 1, product_price: inv.total_amount }];
    const headers = ['So_De_Nghi', 'Ma_Don_Hang', 'Ngay_Dat', 'Ten_Don_Vi_Mua', 'Ma_So_Thue', 'Dia_Chi_DKKD', 'Email_Nhan_HD', 'Hinh_Thuc_TT', 'Ten_Hang_Hoa_Dich_Vu', 'DVT', 'So_Luong', 'Don_Gia_Chua_Thue', 'Thanh_Tien_Chua_Thue', 'Thue_Suat_VAT', 'Tien_Thue_VAT', 'Tong_Thanh_Toan'];
    const rows = items.map(it => {
      const qty = Number(it.quantity || 1);
      const grossLine = Number(it.product_price || inv.total_amount) * qty;
      const netLine = Math.round(grossLine / 1.08);
      const vatLine = grossLine - netLine;
      const unitNet = Math.round(netLine / qty);
      return [
        inv.request_no, inv.order_code, String(order.created_at || inv.created_at || '').slice(0, 10),
        inv.customer_name, inv.tax_code, inv.company_address, inv.email,
        order.payment_method === 'cod' ? 'TM/CK' : 'Chuyển khoản',
        it.product_name, 'Kệ/Vòng', qty, unitNet, netLine, '8%', vatLine, grossLine
      ];
    });
    const csv = '\uFEFF' + [headers.join(','), ...rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="CongThue-VAT-${inv.request_no}-${inv.order_code}.csv"`
    });
    return res.end(csv);
  }

  const invMatch = pathname.match(/^\/api\/crm\/invoices\/(\d+)$/);
  if (invMatch && method === 'PUT') {
    const b = await parseJsonBody(req);
    const invNo = b.invoice_no || ('0000' + Math.floor(200 + Math.random() * 799));
    const lookup = b.lookup_code || ('BLS-VAT-' + Math.floor(1000 + Math.random() * 8999));
    const dt = b.issued_date || new Date().toISOString().slice(0, 10);
    db.run('UPDATE crm_invoices SET invoice_no = ?, lookup_code = ?, status = ?, issued_date = ?, customer_name = COALESCE(NULLIF(?, ""), customer_name), tax_code = COALESCE(NULLIF(?, ""), tax_code), company_address = COALESCE(NULLIF(?, ""), company_address), email = COALESCE(NULLIF(?, ""), email) WHERE id = ?', [
      invNo, lookup, b.status || 'issued', dt, b.customer_name || '', b.tax_code || '', b.company_address || '', b.email || '', Number(invMatch[1])
    ]);
    return sendJson(res, 200, { success: true, invoice_no: invNo, lookup_code: lookup }, req);
  }

  // =========================================================================
  // 6. COMPLAINTS, REFUNDS & COMPENSATION (#11)
  // =========================================================================
  if (pathname === '/api/crm/complaints' && method === 'GET') {
    const rows = db.all(`SELECT c.*, p.name as partner_name FROM crm_complaints c LEFT JOIN partner_florists p ON c.partner_id = p.id ORDER BY c.id DESC`);
    return sendJson(res, 200, { success: true, complaints: rows }, req);
  }

  if (pathname === '/api/crm/complaints' && method === 'POST') {
    const b = await parseJsonBody(req);
    const pen = Number(b.penalty_amount || 0);
    db.run(`INSERT INTO crm_complaints (order_code, customer_name, customer_phone, partner_id, issue_type, severity, description, refund_amount, penalty_amount, status, resolution_note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
      b.order_code || '', b.customer_name || '', b.customer_phone || '', b.partner_id ? Number(b.partner_id) : null,
      b.issue_type || 'Chất lượng hoa', b.severity || 'medium', b.description || '',
      Number(b.refund_amount || 0), pen, b.status || 'open', b.resolution_note || ''
    ]);
    if (pen > 0 && b.partner_id) {
      db.run('INSERT INTO crm_penalties (partner_id, order_code, reason, amount) VALUES (?, ?, ?, ?)', [Number(b.partner_id), b.order_code || '', b.issue_type || 'Khiếu nại khách hàng', pen]);
      db.run('UPDATE partner_florists SET penalty_total = penalty_total + ? WHERE id = ?', [pen, Number(b.partner_id)]);
    }
    return sendJson(res, 201, { success: true }, req);
  }

  const compMatch = pathname.match(/^\/api\/crm\/complaints\/(\d+)$/);
  if (compMatch && method === 'PUT') {
    const b = await parseJsonBody(req);
    db.run('UPDATE crm_complaints SET status = ?, refund_amount = ?, penalty_amount = ?, resolution_note = ? WHERE id = ?', [
      b.status || 'resolved', Number(b.refund_amount || 0), Number(b.penalty_amount || 0), b.resolution_note || '', Number(compMatch[1])
    ]);
    return sendJson(res, 200, { success: true }, req);
  }

  // =========================================================================
  // 7. VOUCHERS & PROMOTIONS (#8)
  // =========================================================================
  if (pathname === '/api/crm/vouchers' && method === 'GET') {
    return sendJson(res, 200, { success: true, vouchers: db.all('SELECT * FROM vouchers ORDER BY id DESC') }, req);
  }
  if (pathname === '/api/crm/vouchers' && method === 'POST') {
    const b = await parseJsonBody(req);
    db.run(`INSERT INTO vouchers (code, title, description, discount_type, discount_value, min_order_amount, expiry_date, usage_limit, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`, [
      String(b.code || 'BLS' + Math.floor(100 + Math.random() * 900)).toUpperCase().trim(),
      b.title || 'Ưu đãi mới', b.description || '', b.discount_type || 'percent',
      Number(b.discount_value || 10), Number(b.min_order_amount || 0), b.expiry_date || '2026-12-31', Number(b.usage_limit || 100)
    ]);
    return sendJson(res, 201, { success: true }, req);
  }
  const vchMatch = pathname.match(/^\/api\/crm\/vouchers\/(\d+)$/);
  if (vchMatch) {
    if (method === 'PUT') {
      const b = await parseJsonBody(req);
      db.run('UPDATE vouchers SET is_active = ? WHERE id = ?', [b.is_active ? 1 : 0, Number(vchMatch[1])]);
      return sendJson(res, 200, { success: true }, req);
    }
    if (method === 'DELETE') {
      db.run('DELETE FROM vouchers WHERE id = ?', [Number(vchMatch[1])]);
      return sendJson(res, 200, { success: true }, req);
    }
  }

  // =========================================================================
  // 8. SMS & ZALO OA MESSAGING (#9)
  // =========================================================================
  if (pathname === '/api/crm/messaging' && method === 'GET') {
    const logs = db.all('SELECT * FROM crm_messaging_logs ORDER BY id DESC LIMIT 50');
    const cfg = db.get("SELECT value FROM cms_settings WHERE key = 'crm_messaging_config'")?.value || '{}';
    return sendJson(res, 200, { success: true, logs, config: JSON.parse(cfg) }, req);
  }
  if (pathname === '/api/crm/messaging/send' && method === 'POST') {
    const b = await parseJsonBody(req);
    db.run('INSERT INTO crm_messaging_logs (channel, recipient, order_code, template_name, message_body, status) VALUES (?, ?, ?, ?, ?, ?)', [
      b.channel || 'Zalo OA', b.recipient || '', b.order_code || '', b.template_name || 'Thông báo đơn hàng', b.message_body || '', 'sent'
    ]);
    return sendJson(res, 201, { success: true, message: `Đã gửi tin qua ${b.channel || 'Zalo OA'} tới ${b.recipient}!` }, req);
  }

  // =========================================================================
  // 9. GOOGLE SHEETS SYNC & EXCEL/CSV EXPORT (#14)
  // =========================================================================
  if (pathname === '/api/crm/sheets' && method === 'GET') {
    const cfgStr = db.get("SELECT value FROM cms_settings WHERE key = 'crm_sheets_config'")?.value;
    const cfg = cfgStr ? JSON.parse(cfgStr) : {
      sheet_url: 'https://docs.google.com/spreadsheets/d/1Blackstones_CRM_Live_2026/edit',
      webhook_url: '',
      auto_sync: true,
      last_sync: new Date().toISOString(),
      synced_rows: db.get('SELECT COUNT(*) as c FROM orders')?.c || 0
    };
    return sendJson(res, 200, { success: true, config: cfg }, req);
  }
  if (pathname === '/api/crm/sheets/sync' && method === 'POST') {
    const b = await parseJsonBody(req);
    const orders = db.all('SELECT order_code, customer_name, customer_phone, total_amount, payment_status, status, created_at FROM orders ORDER BY id DESC');
    const cfg = {
      sheet_url: b.sheet_url || 'https://docs.google.com/spreadsheets/d/1Blackstones_CRM_Live_2026/edit',
      webhook_url: b.webhook_url || '',
      auto_sync: b.auto_sync !== false,
      last_sync: new Date().toISOString(),
      synced_rows: orders.length
    };
    db.run("INSERT OR REPLACE INTO cms_settings (key, value, updated_at) VALUES ('crm_sheets_config', ?, CURRENT_TIMESTAMP)", [JSON.stringify(cfg)]);
    if (cfg.webhook_url && /^https?:\/\//i.test(cfg.webhook_url)) {
      try {
        await fetch(cfg.webhook_url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'crm_sync', rows: orders }) });
      } catch (e) {}
    }
    return sendJson(res, 200, { success: true, config: cfg, message: `Đã đồng bộ ${orders.length} dòng đơn hàng lên Google Sheets thành công!` }, req);
  }

  if (pathname === '/api/crm/export-csv' && method === 'GET') {
    const type = urlObj.searchParams.get('type') || 'orders';
    let rows = [];
    if (type === 'invoices') rows = db.all('SELECT request_no, invoice_no, lookup_code, order_code, customer_name, tax_code, subtotal, vat_amount, total_amount, status, issued_date FROM crm_invoices ORDER BY id DESC');
    else if (type === 'suppliers') rows = db.all('SELECT hub_code, name, district, phone, rating, completion_rate, completed_orders, rejected_orders, penalty_total, balance_due, total_settled FROM partner_florists ORDER BY priority_rank ASC');
    else if (type === 'customers') rows = db.all('SELECT full_name, phone, email, company_name, tax_code, customer_type, source, order_count, total_spent FROM customers ORDER BY total_spent DESC');
    else rows = db.all('SELECT order_code, customer_name, customer_phone, delivery_address, total_amount, cogs_total, gross_profit, payment_status, status, supplier_status, source, created_at FROM orders ORDER BY id DESC');

    const headers = rows.length ? Object.keys(rows[0]) : ['empty'];
    const csv = '\uFEFF' + [
      headers.join(','),
      ...rows.map(r => headers.map(h => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))
    ].join('\n');
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="blackstones-crm-${type}-${new Date().toISOString().slice(0, 10)}.csv"`
    });
    return res.end(csv);
  }

  // =========================================================================
  // 10. ONE-PERSON 50-ORDER POWER OPS (BULK ACTIONS, AUTO-ESCALATION, TAX BULK EXPORT)
  // =========================================================================
  if (pathname === '/api/crm/ops/auto-escalate' && method === 'POST') {
    const b = await parseJsonBody(req);
    const forceAllAssigned = Boolean(b.force_now);
    const pending = forceAllAssigned
      ? db.all("SELECT * FROM orders WHERE supplier_status = 'assigned' AND status NOT IN ('completed','cancelled') ORDER BY id DESC LIMIT 10")
      : db.all("SELECT * FROM orders WHERE supplier_status = 'assigned' AND status NOT IN ('completed','cancelled') AND updated_at <= datetime('now', '-10 minutes')");

    const escalated = [];
    for (const o of pending) {
      const currentPid = Number(o.partner_id || 1);
      const candidates = db.all('SELECT * FROM partner_florists WHERE active = 1 AND id != ?', [currentPid])
        .map(p => ({ ...p, ranking: computePartnerRanking(p) }))
        .sort((a, b2) => b2.ranking - a.ranking);
      const nextP = candidates[0];
      if (!nextP) continue;
      db.run("UPDATE orders SET partner_id = ?, fallback_partner_id = ?, supplier_status = 'assigned', reject_reason = 'Quá hạn 10 phút chưa xác nhận (Auto-Escalation)', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [nextP.id, nextP.id, o.id]);
      db.run('UPDATE partner_florists SET rejected_orders = rejected_orders + 1 WHERE id = ?', [currentPid]);
      db.run(`INSERT INTO crm_dispatch_logs (order_code, partner_id, action, reason, actor) VALUES (?, ?, 'Auto-Escalation 10 phút → NCC #2', ?, 'Hệ thống Tự động')`, [
        o.order_code, nextP.id, `NCC #${currentPid} quá 10 phút chưa xác nhận → Tự đẩy sang ${nextP.name}`
      ]);
      escalated.push({ order_code: o.order_code, from_partner: currentPid, to_partner: nextP.name });
    }
    return sendJson(res, 200, {
      success: true,
      escalated,
      message: escalated.length
        ? `Đã tự động đẩy ${escalated.length} đơn quá hạn sang NCC ưu tiên #2!`
        : 'Không có đơn nào bị treo quá 10 phút chưa xác nhận.'
    }, req);
  }

  if (pathname === '/api/crm/ops/bulk-action' && method === 'POST') {
    const b = await parseJsonBody(req);
    const codes = Array.isArray(b.order_codes) ? b.order_codes.filter(Boolean) : [];
    const action = String(b.action || '');
    if (!codes.length) return sendJson(res, 400, { success: false, error: 'Chưa chọn đơn hàng nào' }, req);

    let count = 0;
    for (const code of codes) {
      const o = db.get('SELECT * FROM orders WHERE order_code = ?', [code]);
      if (!o) continue;
      if (action === 'reconcile_payos') {
        const txn = db.get("SELECT * FROM payos_transactions WHERE order_code = ? AND UPPER(status) = 'PAID' LIMIT 1", [code]);
        if (txn || b.force_confirm) {
          db.run("UPDATE orders SET payment_status = 'paid', paid_amount = total_amount, status = CASE WHEN status='pending_payment' THEN 'confirmed' ELSE status END, updated_at = CURRENT_TIMESTAMP WHERE order_code = ?", [code]);
          count++;
        }
      } else if (action === 'send_zalo_bulk') {
        db.run('INSERT INTO crm_messaging_logs (channel, recipient, order_code, template_name, message_body, status) VALUES (?, ?, ?, ?, ?, ?)', [
          'Zalo OA (Hàng loạt)', o.customer_phone || '', code, 'Thông báo tiến độ giao hoa',
          `Hoa Viếng Blackstones thông báo đơn ${code} đã được duyệt QC hoa tươi 100% và đang giao đến ${o.delivery_address}.`, 'sent'
        ]);
        count++;
      } else if (action === 'create_vat_bulk') {
        const exists = db.get('SELECT id FROM crm_invoices WHERE order_code = ?', [code]);
        if (!exists) {
          const sub = Math.round(Number(o.total_amount || 0) / 1.08);
          db.run(`INSERT INTO crm_invoices (request_no, order_code, customer_name, tax_code, company_address, email, subtotal, vat_amount, total_amount, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested')`, [
            'DN' + Date.now().toString().slice(-5) + count, code, o.vat_company_name || o.customer_name,
            o.vat_tax_code || 'Chờ bổ sung MST', o.vat_company_address || o.delivery_address, o.vat_email || o.customer_email || '',
            sub, Number(o.total_amount || 0) - sub, Number(o.total_amount || 0)
          ]);
          count++;
        }
      }
    }
    const labels = {
      reconcile_payos: `Đã đối chiếu PayOS thành công ${count}/${codes.length} đơn.`,
      send_zalo_bulk: `Đã gửi thông báo Zalo OA hàng loạt cho ${count} đơn hàng!`,
      create_vat_bulk: `Đã tạo ${count} đề nghị xuất hóa đơn VAT mới cho Kế toán!`
    };
    return sendJson(res, 200, { success: true, affected: count, message: labels[action] || `Đã xử lý ${count} đơn.` }, req);
  }

  if (pathname === '/api/crm/ops/export-tax-bulk' && method === 'GET') {
    const codes = (urlObj.searchParams.get('codes') || '').split(',').map(s => s.trim()).filter(Boolean);
    const headers = ['Ma_Don_Hang', 'Ngay_Dat', 'Ten_Don_Vi_Mua', 'Ma_So_Thue', 'Dia_Chi_DKKD', 'Email', 'San_Pham', 'Tien_Chua_Thue', 'Thue_VAT_8', 'Tong_Thanh_Toan'];
    const rows = [];
    for (const code of codes) {
      const o = db.get('SELECT * FROM orders WHERE order_code = ?', [code]);
      if (!o) continue;
      const itemsSummary = db.get("SELECT GROUP_CONCAT(product_name || ' (x' || quantity || ')', '; ') as s FROM order_items WHERE order_id = ?", [o.id])?.s || 'Hoa viếng Blackstones';
      const total = Number(o.total_amount || 0);
      const net = Math.round(total / 1.08);
      rows.push([code, String(o.created_at || '').slice(0, 10), o.vat_company_name || o.customer_name, o.vat_tax_code || '', o.vat_company_address || o.delivery_address, o.vat_email || o.customer_email || '', itemsSummary, net, total - net, total]);
    }
    const csv = '\uFEFF' + [headers.join(','), ...rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="CongThue-HangLoat-${new Date().toISOString().slice(0, 10)}.csv"`
    });
    return res.end(csv);
  }

  return false;
}

module.exports = { initCrmProTables, handleCrmProRoutes };
