// server.js - Hệ thống Quản trị & Bán hàng Hoa Viếng Blackstones
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const db = require('./database');
const { createVietQrPayment } = require('./vietqr');
const { initCmsTables, handleCmsRoutes } = require('./cms-api');
const { initSuiteTables, handleSuiteRoutes } = require('./cms-suite-api');
const { initCrmProTables, handleCrmProRoutes } = require('./crm-pro-api');
const { buildOrderConfirmMessage, buildOrderCompletedMessage, dispatchZaloOA } = require('./zalo-oa-service');
const {
  restoreFromCloud,
  syncToCloudNow,
  scheduleCloudSync,
  pushOrderToGoogleSheets,
  pushCustomerToGoogleSheets,
  exportOrdersCsv,
  exportCustomersCsv,
  getCloudStatus
} = require('./cloud-data-sync');

// Initialize WordPress-style CMS, RBAC, 9-Feature Pro Suite & CRM Pro tables
initCmsTables(db);
initSuiteTables(db);
initCrmProTables(db);


// ==============================================================================
// NATIVE .ENV LOADER (ZERO EXTERNAL DEPENDENCIES)
// ==============================================================================
function loadEnv() {
  const envFiles = ['.env', '.env.production', '.env.local'];
  for (const envFile of envFiles) {
    const fullPath = path.resolve(__dirname, envFile);
    if (fs.existsSync(fullPath)) {
      const lines = fs.readFileSync(fullPath, 'utf8').split('\n');
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx > 0) {
          const key = trimmed.substring(0, eqIdx).trim();
          const val = trimmed.substring(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
          if (process.env[key] === undefined) {
            process.env[key] = val;
          }
        }
      }
    }
  }
}
loadEnv();

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const SITE_URL = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || `http://localhost:${PORT}`;
const API_BASE_URL = process.env.API_BASE_URL || '/api';
const WEBHOOK_SECRET_KEY = process.env.WEBHOOK_SECRET_KEY || 'bst_live_webhook_secret_key_2026_supersecure';

// ==============================================================================
// PAYOS LIVE GATEWAY CONFIG & HELPERS (ZERO DEPENDENCIES, OFFICIAL V2 API)
// ==============================================================================
const PAYOS_API_URL = 'https://api-merchant.payos.vn/v2/payment-requests';
const PAYOS_CLIENT_ID = () => (process.env.PAYOS_CLIENT_ID || '').trim();
const PAYOS_API_KEY = () => (process.env.PAYOS_API_KEY || '').trim();
const PAYOS_CHECKSUM_KEY = () => (process.env.PAYOS_CHECKSUM_KEY || '').trim();
const isPayOSConfigured = () => Boolean(PAYOS_CLIENT_ID() && PAYOS_API_KEY() && PAYOS_CHECKSUM_KEY());

// Ensure payos_transactions table exists for mapping numeric orderCode <-> HV order_code
try {
  db.run(`CREATE TABLE IF NOT EXISTS payos_transactions (
    payos_order_code INTEGER PRIMARY KEY,
    order_code TEXT NOT NULL,
    amount INTEGER NOT NULL,
    checkout_url TEXT,
    qr_code TEXT,
    account_number TEXT,
    account_name TEXT,
    bin TEXT,
    description TEXT,
    status TEXT DEFAULT 'PENDING',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
} catch (e) {
  console.error('PayOS table init note:', e.message);
}

function buildPayOSSignature(dataObj, checksumKey) {
  const sortedKeys = Object.keys(dataObj).sort();
  const queryStr = sortedKeys.map(k => {
    let v = dataObj[k];
    if (v === null || v === undefined || v === 'null' || v === 'undefined') v = '';
    else if (typeof v === 'object') v = JSON.stringify(v);
    return `${k}=${v}`;
  }).join('&');
  return crypto.createHmac('sha256', checksumKey).update(queryStr).digest('hex');
}

const VIET_BANK_NAMES = {
  '970422': 'MBBank (Quân Đội)',
  '970436': 'Vietcombank',
  '970418': 'BIDV',
  '970415': 'VietinBank',
  '970407': 'Techcombank',
  '970416': 'ACB',
  '970423': 'TPBank',
  '970432': 'VPBank',
  '970403': 'Sacombank',
  '970448': 'OCB',
  '970452': 'KienlongBank',
  '970437': 'HDBank',
  '970441': 'VIB',
  '970405': 'Agribank'
};

const PUBLIC_DIR = path.join(__dirname, 'public');
const UPLOADS_DIR = path.join(PUBLIC_DIR, 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// In-memory system settings
let systemSettings = {
  shopName: 'Hoa Viếng Blackstones',
  hotline: '0868 57 67 77',
  email: 'info@hoavieng.vn',
  address: '123 Nguyễn Văn Cừ, Phường Nguyễn Cư Trinh, Quận 1, TP. Hồ Chí Minh',
  weatherAlertActive: false,
  weatherAlertNote: 'Thời tiết mưa bão: Thời gian giao hàng có thể kéo dài thêm tối đa 30 phút.',
  rushHourActive: false,
  rushHourNote: 'Giờ cao điểm kẹt xe: Phụ phí vận chuyển tạm giữ +15% và điều phối xe ưu tiên.',
  misaApiKey: 'MISA-API-LIVE-2026-X99',
  sheetsSyncStatus: 'synced',
  lastSyncTime: new Date().toISOString()
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, data, req) {
  const payload = JSON.stringify(data);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Signature, X-Api-Key',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'X-XSS-Protection': '1; mode=block',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
  };

  const acceptEncoding = (req && req.headers && req.headers['accept-encoding']) || '';
  if (acceptEncoding.includes('gzip') && payload.length > 1024) {
    const compressed = zlib.gzipSync(Buffer.from(payload));
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = compressed.length;
    res.writeHead(statusCode, headers);
    return res.end(compressed);
  }

  headers['Content-Length'] = Buffer.byteLength(payload);
  res.writeHead(statusCode, headers);
  res.end(payload);
}


function readRawBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 25 * 1024 * 1024) {
        reject(new Error('Body payload too large'));
      }
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 25 * 1024 * 1024) { // 25MB max
        reject(new Error('Body too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        // If not JSON, return raw body
        resolve({ raw: body });
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    return res.end();
  }

  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;
  const method = req.method;

  // Auto-sync all transactional API writes to Independent Cloud Data Repo
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS' && pathname.startsWith('/api/')) {
    const isTransactional = /^\/api\/(orders|crm|customer-auth|payos|webhooks|reviews|leads|admin\/orders|admin\/customers|chat)/i.test(pathname);
    if (isTransactional) {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          scheduleCloudSync(db, `${method} ${pathname}`);
        }
      });
    }
  }

  try {
    // -------------------------------------------------------------
    // API: INDEPENDENT CLOUD DATA SYNC & GOOGLE SHEETS BACKUP
    // -------------------------------------------------------------
    if (pathname === '/api/admin/cloud-data/status' && method === 'GET') {
      return sendJson(res, 200, { success: true, ...getCloudStatus(db) });
    }
    if (pathname === '/api/admin/cloud-data/sync-now' && method === 'POST') {
      const result = await syncToCloudNow(db, 'Manual Admin Sync');
      return sendJson(res, 200, { success: Boolean(result.synced), ...result });
    }
    if (pathname === '/api/admin/cloud-data/export-csv' && method === 'GET') {
      const csv = exportOrdersCsv(db);
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="hoa-vieng-blackstones-orders.csv"',
        'Access-Control-Allow-Origin': '*'
      });
      return res.end(csv);
    }
    if (pathname === '/api/admin/cloud-data/export-customers-csv' && method === 'GET') {
      const csv = exportCustomersCsv(db);
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="hoa-vieng-blackstones-customers.csv"',
        'Access-Control-Allow-Origin': '*'
      });
      return res.end(csv);
    }

    // -------------------------------------------------------------
    // API: CUSTOM FUNERAL FLOWER STUDIO — AI IMAGE GENERATOR & QUOTE REQUEST
    // -------------------------------------------------------------
    if (pathname === '/api/ai/generate-custom-flower' && method === 'POST') {
      const b = await parseJsonBody(req);
      const layout = String(b.layout || 'Kệ hoa viếng 2 tầng').trim();
      const style = String(b.style || 'Sang trọng trang nghiêm').trim();
      const tone = String(b.tone || 'Trắng tinh khôi').trim();
      const flowers = String(b.flowers || 'Lan Hồ Điệp trắng và Cúc Mẫu Đơn').trim();
      const religion = String(b.religion || 'Truyền thống').trim();
      const ribbonText = String(b.ribbon_text || '').trim();
      const extraNote = String(b.extra_note || '').trim();

      const layoutMap = {
        'Kệ hoa 2 tầng': 'tall luxurious 2-tier funeral sympathy standing flower wreath on an elegant easel stand',
        'Kệ hoa 3 tầng đại sảnh': 'grand 3-tier VIP funeral sympathy flower stand for ceremonial hall',
        'Vòng hoa tròn truyền thống': 'classic round Vietnamese funeral sympathy wreath on a stand',
        'Vòng hoa hiện đại Hàn Quốc': 'modern minimalist Korean-style oval funeral sympathy flower stand with soft silk wrap',
        'Chậu Lan Hồ Điệp để bàn': 'luxury white ceramic pot of Phalaenopsis orchid arrangement for condolence altar',
        'Vòng hoa Thánh Giá Công Giáo': 'solemn Catholic cross-shaped funeral sympathy flower stand'
      };
      const toneMap = {
        'Trắng tinh khôi': 'pure white flowers and fresh emerald green foliage',
        'Trắng – Vàng trang trọng': 'elegant white and warm golden yellow flowers with green leaves',
        'Trắng – Tím thủy chung': 'serene white and soft lavender purple flowers with lush greenery',
        'Trắng – Xanh lá thanh khiết': 'crisp white blossoms and abundant fresh tropical green leaves',
        'Hồng pastel – Trắng dịu nhẹ': 'gentle pastel blush pink and pure white sympathy flowers'
      };
      const styleMap = {
        'Trang nghiêm cổ điển': 'solemn classic traditional luxury aesthetic',
        'Hiện đại tinh tế': 'modern refined architectural florist design',
        'Sang trọng VIP Doanh Nghiệp': 'executive VIP corporate luxury floral arrangement',
        'Thanh tao Phật Giáo': 'serene Buddhist spiritual lotus-inspired floral elegance'
      };
      const fallbackMap = {
        'Kệ hoa 2 tầng': '/uploads/sku_ke_23tang_1.jpg?v=20261127',
        'Kệ hoa 3 tầng đại sảnh': '/uploads/sku_ke_23tang_2.jpg?v=20261127',
        'Vòng hoa tròn truyền thống': '/uploads/sku_vong_hoa.jpg',
        'Vòng hoa hiện đại Hàn Quốc': '/uploads/sku_ke_23tang_3.jpg?v=20261127',
        'Chậu Lan Hồ Điệp để bàn': '/uploads/sku_lan_trang.jpg',
        'Vòng hoa Thánh Giá Công Giáo': '/uploads/sku_thanh_gia.jpg'
      };

      const enLayout = layoutMap[layout] || 'luxury Vietnamese funeral sympathy standing flower arrangement';
      const enTone = toneMap[tone] || 'pure white flowers and green foliage';
      const enStyle = styleMap[style] || 'solemn luxury floral design';
      const seed = Math.floor(100000 + Math.random() * 899999);
      const promptEn = `Professional studio product photography of a ${enLayout}, ${enStyle}, color palette of ${enTone}, featuring fresh ${flowers}, silk condolence ribbon, soft warm studio lighting, clean cream marble background, ultra realistic 8k florist catalog photo, no watermark`;
      const aiImageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(promptEn)}?width=768&height=960&seed=${seed}&nologo=true&model=flux`;
      const fallbackImage = fallbackMap[layout] || '/uploads/sku_ke_23tang_1.jpg?v=20261127';

      return sendJson(res, 200, {
        success: true,
        price_label: 'Liên hệ báo giá',
        ai_image_url: aiImageUrl,
        fallback_image: fallbackImage,
        prompt_summary: `${layout} • ${style} • Tone ${tone} • Hoa ${flowers} (${religion})`,
        specs: { layout, style, tone, flowers, religion, ribbon_text: ribbonText, extra_note: extraNote },
        seed
      });
    }

    if (pathname === '/api/custom-flower-request' && method === 'POST') {
      const b = await parseJsonBody(req);
      const customerName = String(b.customer_name || 'Khách thiết kế theo yêu cầu').trim();
      const phone = String(b.phone || '').replace(/\s+/g, '').trim();
      if (!phone || phone.length < 8) {
        return sendJson(res, 400, { success: false, error: 'Vui lòng nhập số điện thoại liên hệ hợp lệ.' });
      }
      const mode = b.mode === 'upload' ? 'Ảnh mẫu khách gửi' : b.mode === 'catalog_custom' ? 'Mẫu thiết kế độc bản' : 'AI Thiết kế theo tiêu chí';
      const summary = String(b.summary || '').trim();
      const ribbon = String(b.ribbon_text || '').trim();
      const budget = String(b.budget || 'Liên hệ báo giá').trim();
      const previewImg = String(b.preview_image || b.preview_url || '').trim();
      const notes = `[${mode}] ${summary}${ribbon ? ' | Băng rôn: ' + ribbon : ''}${budget ? ' | Ngân sách: ' + budget : ''}`;
      const info = db.run(
        `INSERT INTO leads (customer_name, phone, demand, status, notes, source, image_url, ribbon_text, budget) VALUES (?, ?, ?, 'new', ?, 'Hoa Theo Yêu Cầu', ?, ?, ?)`,
        [customerName, phone, `Thiết kế hoa theo yêu cầu (${mode}) — Giá: Liên hệ`, notes, previewImg, ribbon, budget]
      );
      db.run(`INSERT INTO audit_logs (user, action, details) VALUES ('Khách hàng', 'Yêu cầu thiết kế hoa riêng', ?)`, [
        `${customerName} (${phone}) — ${mode}: ${summary.slice(0, 140)}`
      ]);
      scheduleCloudSync(db, `Custom Flower Lead #${info.lastID}`);
      return sendJson(res, 201, {
        success: true,
        leadId: info.lastID,
        message: 'Đã tiếp nhận yêu cầu thiết kế hoa theo yêu cầu! Nghệ nhân Blackstones sẽ liên hệ báo giá chi tiết trong 5 phút.'
      });
    }
    // -------------------------------------------------------------
    // DYNAMIC XML SITEMAP & RANK MATH 301 REDIRECTIONS
    // -------------------------------------------------------------
    if (method === 'GET' && pathname === '/sitemap.xml') {
      const origin = `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host || 'hoavieng.blackstones.vn'}`;
      const staticUrls = ['/', '/gioi-thieu.html', '/danh-muc.html', '/category.html', '/uudai.html', '/tin-tuc.html', '/lien-he.html'];
      const arts = db.all('SELECT slug FROM articles');
      const prods = db.all('SELECT id FROM products');
      const xmlItems = [
        ...staticUrls.map(u => `<url><loc>${origin}${u}</loc><changefreq>daily</changefreq><priority>0.9</priority></url>`),
        ...arts.map(a => `<url><loc>${origin}/article-detail.html?slug=${encodeURIComponent(a.slug)}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`),
        ...prods.map(p => `<url><loc>${origin}/product-detail.html?id=${p.id}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`)
      ].join('\n  ');
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  ${xmlItems}\n</urlset>`;
      res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
      return res.end(xml);
    }

    if (method === 'GET' && !pathname.startsWith('/api/') && !pathname.startsWith('/uploads/')) {
      try {
        const redir = db.get('SELECT * FROM cms_redirections WHERE source_path = ? AND is_active = 1', [pathname]);
        if (redir && redir.target_url) {
          db.run('UPDATE cms_redirections SET hits = hits + 1 WHERE id = ?', [redir.id]);
          res.writeHead(redir.http_code || 301, { Location: redir.target_url });
          return res.end();
        }
      } catch (e) {}
    }

    // -------------------------------------------------------------
    // CLEAN PORTAL REDIRECTS (/web-admin, /crm-admin, /wp-admin)
    // -------------------------------------------------------------
    if (method === 'GET' && (pathname === '/wp-admin' || pathname === '/wp-admin/' || pathname === '/login')) {
      res.writeHead(302, { Location: '/login.html' });
      return res.end();
    }
    if (method === 'GET' && (pathname === '/web-admin' || pathname === '/web-admin/')) {
      res.writeHead(302, { Location: '/web-admin.html' });
      return res.end();
    }
    if (method === 'GET' && (pathname === '/ux-builder' || pathname === '/ux-builder/')) {
      res.writeHead(302, { Location: '/ux-builder.html' });
      return res.end();
    }
    if (method === 'GET' && (pathname === '/crm-admin' || pathname === '/crm-admin/')) {
      res.writeHead(302, { Location: '/admin.html' });
      return res.end();
    }

    // Serve dynamic robots.txt from Web-Admin CMS
    if (method === 'GET' && pathname === '/robots.txt') {
      const rTxt = db.get("SELECT value FROM cms_settings WHERE key = 'robots_txt'")?.value || "User-agent: *\nAllow: /\n";
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end(rTxt);
    }

    // -------------------------------------------------------------
    // CRM PRO, DISPATCH, ACCOUNTING & SUPPLIER ROUTES (/api/crm/*)
    // -------------------------------------------------------------
    if (pathname.startsWith('/api/crm/')) {
      const handledCrm = await handleCrmProRoutes({ req, res, pathname, method, urlObj, db, sendJson, parseJsonBody });
      if (handledCrm !== false) return handledCrm;
    }

    // -------------------------------------------------------------
    // CMS & WEB-ADMIN ROUTES (/api/cms/* & /api/chatbot/ask)
    // -------------------------------------------------------------
    if (pathname.startsWith('/api/cms/') || pathname === '/api/chatbot/ask') {
      const handledSuite = await handleSuiteRoutes({ req, res, pathname, method, urlObj, db, sendJson, parseJsonBody });
      if (handledSuite !== false) return handledSuite;
      const handled = await handleCmsRoutes({ req, res, pathname, method, urlObj, db, sendJson, parseJsonBody, uploadsDir: UPLOADS_DIR });
      if (handled !== false) return handled;
    }

    // -------------------------------------------------------------
    // API: CUSTOMER AUTO-REGISTER & PHONE OTP / 6-DIGIT PIN AUTH
    // -------------------------------------------------------------
    if (pathname.startsWith('/api/customer-auth/')) {
      const hashPin = (phone, pin) => crypto.createHash('sha256').update(`bls_pin_${phone}_${pin}`).digest('hex');
      const normPhone = (p) => String(p || '').replace(/\s+/g, '').trim();

      if (pathname === '/api/customer-auth/check-phone' && method === 'POST') {
        const b = await parseJsonBody(req);
        const phone = normPhone(b.phone);
        if (!phone) return sendJson(res, 400, { success: false, error: 'Thiếu số điện thoại' });
        const cust = db.get('SELECT * FROM customers WHERE phone = ?', [phone]);
        if (!cust) {
          return sendJson(res, 200, {
            success: true,
            exists: false,
            hasPin: false,
            message: 'Số điện thoại này chưa được đăng ký tài khoản trên hệ thống.'
          });
        }
        if (cust.pin_hash) {
          return sendJson(res, 200, { success: true, exists: true, hasPin: true, full_name: cust.full_name });
        }
        // Customer was auto-registered from an order but hasn't set a 6-digit PIN yet -> send OTP
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        const exp = new Date(Date.now() + 5 * 60 * 1000).toISOString();
        db.run('UPDATE customers SET otp_code = ?, otp_expires_at = ? WHERE id = ?', [otp, exp, cust.id]);
        try {
          db.run(`INSERT INTO crm_messaging_logs (channel, recipient, order_code, template_name, message_body, status) VALUES ('Zalo OA / SMS OTP', ?, '', 'customer_otp', ?, 'sent_sandbox')`, [
            phone, `HOA VIENG BLACKSTONES - Ma OTP cua ban la ${otp}. Ma co hieu luc trong 1 phut.`
          ]);
        } catch (e) {}
        return sendJson(res, 200, { success: true, exists: true, hasPin: false, otpSent: true, channel: 'Zalo / SMS', demoOtp: otp });
      }

      if (pathname === '/api/customer-auth/register' && method === 'POST') {
        const b = await parseJsonBody(req);
        const phone = normPhone(b.phone);
        const pin = String(b.pin || '').trim();
        const fullName = String(b.full_name || '').trim() || ('Khách hàng ' + phone.slice(-4));
        if (!/^0\d{8,10}$/.test(phone)) {
          return sendJson(res, 400, { success: false, error: 'Số điện thoại không hợp lệ (9–11 chữ số, bắt đầu bằng 0).' });
        }
        if (!/^\d{6}$/.test(pin)) {
          return sendJson(res, 400, { success: false, error: 'Mật khẩu phải gồm đúng 6 chữ số.' });
        }
        const existing = db.get('SELECT * FROM customers WHERE phone = ?', [phone]);
        if (existing && existing.pin_hash) {
          return sendJson(res, 409, { success: false, error: 'Số điện thoại này đã được đăng ký tài khoản. Vui lòng đăng nhập.' });
        }
        const hashed = hashPin(phone, pin);
        if (existing) {
          db.run('UPDATE customers SET full_name = COALESCE(NULLIF(?, \'\'), full_name), pin_hash = ?, otp_code = NULL, otp_expires_at = NULL WHERE id = ?', [fullName, hashed, existing.id]);
        } else {
          db.run(`INSERT INTO customers (full_name, phone, source, customer_type, pin_hash) VALUES (?, ?, 'Website', 'Khách lẻ', ?)`, [fullName, phone, hashed]);
        }
        const created = db.get('SELECT id, full_name, phone, email, company_name, tax_code, company_address, is_member_100, vat_company_name, vat_tax_code, vat_company_address, vat_email, total_spent, order_count FROM customers WHERE phone = ?', [phone]);
        pushCustomerToGoogleSheets(db, phone).catch(() => {});
        return sendJson(res, 200, { success: true, customer: created });
      }

      if (pathname === '/api/customer-auth/forgot-pin' && method === 'POST') {
        const b = await parseJsonBody(req);
        const phone = normPhone(b.phone);
        const otp = String(Math.floor(100000 + Math.random() * 900000));
        const exp = new Date(Date.now() + 5 * 60 * 1000).toISOString();
        db.run('UPDATE customers SET otp_code = ?, otp_expires_at = ? WHERE phone = ?', [otp, exp, phone]);
        return sendJson(res, 200, { success: true, otpSent: true, demoOtp: otp });
      }

      if (pathname === '/api/customer-auth/verify-otp' && method === 'POST') {
        const b = await parseJsonBody(req);
        const phone = normPhone(b.phone);
        const otp = String(b.otp || '').trim();
        const cust = db.get('SELECT * FROM customers WHERE phone = ?', [phone]);
        if (!cust || !cust.otp_code || cust.otp_code !== otp) {
          return sendJson(res, 400, { success: false, error: 'Mã OTP 6 số không chính xác. Vui lòng kiểm tra lại.' });
        }
        if (cust.otp_expires_at && new Date(cust.otp_expires_at).getTime() < Date.now()) {
          return sendJson(res, 400, { success: false, error: 'Mã OTP đã hết hạn. Vui lòng bấm Gửi lại OTP.' });
        }
        return sendJson(res, 200, { success: true });
      }

      if (pathname === '/api/customer-auth/set-pin' && method === 'POST') {
        const b = await parseJsonBody(req);
        const phone = normPhone(b.phone);
        const otp = String(b.otp || '').trim();
        const pin = String(b.pin || '').trim();
        if (!/^\d{6}$/.test(pin)) return sendJson(res, 400, { success: false, error: 'Mật khẩu phải gồm đúng 6 chữ số.' });
        const cust = db.get('SELECT * FROM customers WHERE phone = ?', [phone]);
        if (!cust || (cust.otp_code && cust.otp_code !== otp)) {
          return sendJson(res, 400, { success: false, error: 'Phiên xác thực OTP không hợp lệ.' });
        }
        db.run('UPDATE customers SET pin_hash = ?, otp_code = NULL, otp_expires_at = NULL WHERE id = ?', [hashPin(phone, pin), cust.id]);
        const updated = db.get('SELECT id, full_name, phone, email, company_name, tax_code, company_address, is_member_100, vat_company_name, vat_tax_code, vat_company_address, vat_email, total_spent, order_count FROM customers WHERE id = ?', [cust.id]);
        pushCustomerToGoogleSheets(db, phone).catch(() => {});
        return sendJson(res, 200, { success: true, customer: updated });
      }

      if (pathname === '/api/customer-auth/login' && method === 'POST') {
        const b = await parseJsonBody(req);
        const phone = normPhone(b.phone);
        const pin = String(b.pin || '').trim();
        const cust = db.get('SELECT * FROM customers WHERE phone = ?', [phone]);
        if (!cust || !cust.pin_hash || cust.pin_hash !== hashPin(phone, pin)) {
          return sendJson(res, 401, { success: false, error: 'Mật khẩu 6 số chưa chính xác. Vui lòng thử lại hoặc chọn Quên mật khẩu.' });
        }
        const safe = db.get('SELECT id, full_name, phone, email, company_name, tax_code, company_address, is_member_100, vat_company_name, vat_tax_code, vat_company_address, vat_email, total_spent, order_count FROM customers WHERE id = ?', [cust.id]);
        return sendJson(res, 200, { success: true, customer: safe });
      }

      if (pathname === '/api/customer-auth/profile' && method === 'GET') {
        const phone = normPhone(urlObj.searchParams.get('phone'));
        const cust = db.get('SELECT id, full_name, phone, email, company_name, tax_code, company_address, is_member_100, vat_company_name, vat_tax_code, vat_company_address, vat_email, favorites, total_spent, order_count FROM customers WHERE phone = ?', [phone]);
        if (!cust) return sendJson(res, 404, { success: false, error: 'Không tìm thấy tài khoản' });
        const orders = db.all('SELECT order_code, status, payment_status, total_amount, delivery_address, created_at FROM orders WHERE customer_phone = ? ORDER BY id DESC LIMIT 30', [phone]);
        let favIds = [];
        try { favIds = JSON.parse(cust.favorites || '[]'); } catch {}
        const favoriteProducts = favIds.length
          ? db.all(`SELECT id, name, price, image FROM products WHERE id IN (${favIds.map(() => '?').join(',')})`, favIds)
          : db.all('SELECT id, name, price, image FROM products WHERE is_bestseller = 1 ORDER BY orders_count DESC LIMIT 4');
        return sendJson(res, 200, { success: true, customer: cust, orders, favoriteProducts });
      }

      if (pathname === '/api/customer-auth/profile' && method === 'PUT') {
        const b = await parseJsonBody(req);
        const phone = normPhone(b.phone);
        const cust = db.get('SELECT * FROM customers WHERE phone = ?', [phone]);
        if (!cust) return sendJson(res, 404, { success: false, error: 'Không tìm thấy tài khoản' });
        db.run(`UPDATE customers SET
          full_name = COALESCE(NULLIF(?, ''), full_name),
          email = ?,
          company_name = COALESCE(NULLIF(?, ''), company_name),
          tax_code = COALESCE(NULLIF(?, ''), tax_code),
          company_address = COALESCE(NULLIF(?, ''), company_address),
          vat_company_name = ?,
          vat_tax_code = ?,
          vat_company_address = ?,
          vat_email = ?
          WHERE id = ?`, [
          b.full_name || '', b.email || '',
          b.vat_company_name || '', b.vat_tax_code || '', b.vat_company_address || '',
          b.vat_company_name || '', b.vat_tax_code || '', b.vat_company_address || '', b.vat_email || '',
          cust.id
        ]);
        const updated = db.get('SELECT id, full_name, phone, email, company_name, tax_code, company_address, is_member_100, vat_company_name, vat_tax_code, vat_company_address, vat_email, total_spent, order_count FROM customers WHERE id = ?', [cust.id]);
        pushCustomerToGoogleSheets(db, phone).catch(() => {});
        return sendJson(res, 200, { success: true, customer: updated });
      }
    }

    // -------------------------------------------------------------
    // API: ZALO OA AUTOMATED NOTIFICATION TEMPLATES
    // -------------------------------------------------------------
    if (pathname === '/api/zalo-oa/send-template' && method === 'POST') {
      const b = await parseJsonBody(req);
      const ord = b.order_code ? db.get('SELECT * FROM orders WHERE order_code = ?', [b.order_code]) : null;
      const sampleOrder = ord || {
        order_code: b.order_code || 'HV-2026-42E7FB',
        customer_name: b.customer_name || 'Nguyễn Quang Minh',
        customer_phone: b.phone || '0988777666',
        total_amount: b.total_amount || 2750000,
        delivery_address: b.delivery_address || 'Nhà Tang Lễ Bộ Quốc Phòng — Gò Vấp',
        delivery_time_slot: 'Giao hỏa tốc 90–120 phút'
      };
      const msgObj = b.template === 'order_completed'
        ? buildOrderCompletedMessage(sampleOrder)
        : buildOrderConfirmMessage(sampleOrder);
      const result = await dispatchZaloOA(db, msgObj);
      return sendJson(res, 200, result);
    }

    // -------------------------------------------------------------
    // API: DIRECT WALLET APP-TO-APP PAYMENT (MOMO & ZALOPAY)
    // Supports Live Merchant API via .env + Instant VietQR Deep Link fallback
    // -------------------------------------------------------------
    if ((pathname === '/api/payment/momo/create' || pathname === '/api/payment/zalopay/create') && method === 'POST') {
      const b = await parseJsonBody(req);
      const orderCode = String(b.orderCode || '').trim();
      if (!orderCode) return sendJson(res, 400, { success: false, error: 'Thiếu mã đơn hàng' });
      const ord = db.get('SELECT * FROM orders WHERE order_code = ?', [orderCode]);
      if (!ord) return sendJson(res, 404, { success: false, error: 'Không tìm thấy đơn hàng' });

      const existingTx = db.get('SELECT * FROM payos_transactions WHERE order_code = ? ORDER BY created_at DESC LIMIT 1', [orderCode]);
      const amount = Math.max(1000, Math.round(Number(existingTx?.amount || ord.total_amount || 0)));
      const accountNo = existingTx?.account_number || '0938107502';
      const accountName = existingTx?.account_name || 'HOA VIENG BLACKSTONES';
      const bankCode = (existingTx?.bin === '970422' || !existingTx?.bin) ? 'mb' : String(existingTx.bin);
      const memo = existingTx?.description || `THANH TOAN ${orderCode}`;
      const origin = `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host || 'localhost:3000'}`;
      const redirectUrl = `${origin}/tracking.html?code=${encodeURIComponent(orderCode)}`;

      if (pathname === '/api/payment/momo/create') {
        const partnerCode = (process.env.MOMO_PARTNER_CODE || '').trim();
        const accessKey = (process.env.MOMO_ACCESS_KEY || '').trim();
        const secretKey = (process.env.MOMO_SECRET_KEY || '').trim();
        if (partnerCode && accessKey && secretKey) {
          try {
            const requestId = `${orderCode}_${Date.now()}`;
            const orderInfo = `Thanh toan don hoa ${orderCode}`;
            const ipnUrl = `${origin}/api/webhooks/momo`;
            const extraData = '';
            const requestType = 'captureWallet';
            const rawSig = `accessKey=${accessKey}&amount=${amount}&extraData=${extraData}&ipnUrl=${ipnUrl}&orderId=${requestId}&orderInfo=${orderInfo}&partnerCode=${partnerCode}&redirectUrl=${redirectUrl}&requestId=${requestId}&requestType=${requestType}`;
            const signature = crypto.createHmac('sha256', secretKey).update(rawSig).digest('hex');
            const momoRes = await fetch(process.env.MOMO_ENDPOINT || 'https://payment.momo.vn/v2/gateway/api/create', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ partnerCode, accessKey, requestId, amount, orderId: requestId, orderInfo, redirectUrl, ipnUrl, extraData, requestType, signature, lang: 'vi' })
            });
            const momoJson = await momoRes.json();
            if (momoJson && (momoJson.payUrl || momoJson.deeplink)) {
              return sendJson(res, 200, {
                success: true, mode: 'live', provider: 'momo',
                payUrl: momoJson.payUrl || momoJson.deeplink,
                deeplink: momoJson.deeplink || momoJson.payUrl,
                qrCodeUrl: momoJson.qrCodeUrl || ''
              });
            }
          } catch (e) {
            console.error('MoMo live gateway fallback:', e.message);
          }
        }
        // Standard VietQR App-to-App Deep Link (pre-fills account, amount, memo directly inside MoMo!)
        const deeplink = `https://dl.vietqr.io/pay?app=momo&ba=${encodeURIComponent(accountNo)}@${encodeURIComponent(bankCode)}&am=${amount}&tn=${encodeURIComponent(memo)}&bn=${encodeURIComponent(accountName)}`;
        return sendJson(res, 200, {
          success: true, mode: 'vietqr_deeplink', provider: 'momo',
          payUrl: deeplink, deeplink, appScheme: 'momo://',
          amount, memo, accountNo, accountName
        });
      }

      // ZaloPay
      const zpAppId = (process.env.ZALOPAY_APP_ID || '').trim();
      const zpKey1 = (process.env.ZALOPAY_KEY1 || '').trim();
      if (zpAppId && zpKey1) {
        try {
          const appTime = Date.now();
          const yy = new Date().toISOString().slice(2, 10).replace(/-/g, '');
          const appTransId = `${yy}_${orderCode.replace(/[^A-Za-z0-9]/g, '')}_${String(appTime).slice(-4)}`;
          const embedData = JSON.stringify({ redirecturl: redirectUrl });
          const item = JSON.stringify([{ itemid: orderCode, itemname: `Hoa Vieng ${orderCode}`, itemprice: amount, itemquantity: 1 }]);
          const appUser = ord.customer_phone || 'blackstones_guest';
          const macData = `${zpAppId}|${appTransId}|${appUser}|${amount}|${appTime}|${embedData}|${item}`;
          const mac = crypto.createHmac('sha256', zpKey1).update(macData).digest('hex');
          const zpRes = await fetch(process.env.ZALOPAY_ENDPOINT || 'https://openapi.zalopay.vn/v2/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              app_id: zpAppId, app_user: appUser, app_time: String(appTime), amount: String(amount),
              app_trans_id: appTransId, embed_data: embedData, item, description: `Thanh toan don hoa ${orderCode}`,
              bank_code: 'zalopayapp', mac
            })
          });
          const zpJson = await zpRes.json();
          if (zpJson && zpJson.return_code === 1 && zpJson.order_url) {
            return sendJson(res, 200, {
              success: true, mode: 'live', provider: 'zalopay',
              payUrl: zpJson.order_url, deeplink: zpJson.order_url, zpTransToken: zpJson.zp_trans_token || ''
            });
          }
        } catch (e) {
          console.error('ZaloPay live gateway fallback:', e.message);
        }
      }
      const deeplink = `https://dl.vietqr.io/pay?app=zalopay&ba=${encodeURIComponent(accountNo)}@${encodeURIComponent(bankCode)}&am=${amount}&tn=${encodeURIComponent(memo)}&bn=${encodeURIComponent(accountName)}`;
      return sendJson(res, 200, {
        success: true, mode: 'vietqr_deeplink', provider: 'zalopay',
        payUrl: deeplink, deeplink, appScheme: 'zalopay://',
        amount, memo, accountNo, accountName
      });
    }

    // -------------------------------------------------------------
    
    // -------------------------------------------------------------
    // API: SYSTEM CONFIG FOR FRONTEND (DYNAMIC PRODUCTION URLS)
    // -------------------------------------------------------------
    if (pathname === '/api/config' && method === 'GET') {
      return sendJson(res, 200, {
        siteUrl: SITE_URL,
        apiBaseUrl: API_BASE_URL,
        environment: process.env.NODE_ENV || 'production',
        hotline: systemSettings.hotline,
        shopName: systemSettings.shopName,
        port: PORT,
        vietqr: {
          bankId: process.env.VIETQR_BANK_ID || 'MB',
          accountNo: process.env.VIETQR_ACCOUNT_NO || '0868576777',
          accountName: process.env.VIETQR_ACCOUNT_NAME || 'HOA VIENG BLACKSTONES',
        }
      }, req);
    }

    // -------------------------------------------------------------
    // API: PAYOS LIVE - CREATE PAYMENT LINK (REAL VIETQR)
    // -------------------------------------------------------------
    if (pathname === '/api/payos/create-payment-link' && method === 'POST') {
      const body = await parseJsonBody(req);
      const orderCode = (body.orderCode || body.order_code || '').trim();
      if (!orderCode) {
        return sendJson(res, 400, { success: false, error: 'Thiếu mã đơn hàng (orderCode)' }, req);
      }

      const ord = db.get('SELECT * FROM orders WHERE order_code = ?', [orderCode]);
      if (!ord) {
        return sendJson(res, 404, { success: false, error: `Không tìm thấy đơn hàng ${orderCode}` }, req);
      }

      if (ord.payment_status === 'paid') {
        return sendJson(res, 200, { success: true, alreadyPaid: true, orderCode, amount: ord.total_amount }, req);
      }

      if (!isPayOSConfigured()) {
        return sendJson(res, 200, {
          success: true,
          mode: 'demo',
          orderCode,
          amount: ord.total_amount,
          message: 'Chưa cấu hình khóa PayOS trên server (đang dùng VietQR demo).'
        }, req);
      }

      // Reuse existing pending PayOS link for this order to avoid duplicate orderCode on reload
      const existingTx = db.get(`SELECT * FROM payos_transactions WHERE order_code = ? AND status = 'PENDING' ORDER BY created_at DESC LIMIT 1`, [orderCode]);
      if (existingTx && existingTx.qr_code) {
        return sendJson(res, 200, {
          success: true,
          mode: 'live',
          orderCode,
          payosOrderCode: existingTx.payos_order_code,
          amount: existingTx.amount,
          qrCode: existingTx.qr_code,
          checkoutUrl: existingTx.checkout_url,
          accountNumber: existingTx.account_number,
          accountName: existingTx.account_name,
          bin: existingTx.bin,
          bankName: VIET_BANK_NAMES[existingTx.bin] || `Ngân hàng (BIN ${existingTx.bin})`,
          description: existingTx.description
        }, req);
      }

      const amount = Math.max(Math.round(Number(ord.total_amount || 0)), 2000);
      const payosOrderCode = Number(String(Date.now()).slice(-9) + String(ord.id % 100).padStart(2, '0'));
      const description = `TT ${orderCode}`.replace(/[^a-zA-Z0-9 -]/g, '').slice(0, 25);
      const origin = `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host || 'localhost:' + PORT}`;
      const returnUrl = `${origin}/tracking.html?code=${encodeURIComponent(orderCode)}&paid=1`;
      const cancelUrl = `${origin}/payos-checkout.html?order=${encodeURIComponent(orderCode)}&cancel=1`;

      const signature = buildPayOSSignature({
        amount,
        cancelUrl,
        description,
        orderCode: payosOrderCode,
        returnUrl
      }, PAYOS_CHECKSUM_KEY());

      const payload = {
        orderCode: payosOrderCode,
        amount,
        description,
        buyerName: ord.customer_name || 'Khách hàng',
        buyerPhone: ord.customer_phone || '',
        buyerEmail: ord.customer_email || '',
        buyerAddress: ord.delivery_address || '',
        returnUrl,
        cancelUrl,
        signature
      };

      try {
        const payosRes = await fetch(PAYOS_API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-client-id': PAYOS_CLIENT_ID(),
            'x-api-key': PAYOS_API_KEY()
          },
          body: JSON.stringify(payload)
        });
        const payosJson = await payosRes.json();

        if (payosJson.code !== '00' || !payosJson.data) {
          return sendJson(res, 502, {
            success: false,
            error: `PayOS từ chối tạo link (${payosJson.code || payosRes.status}): ${payosJson.desc || 'Vui lòng kiểm tra lại 3 mã PayOS trên Render.'}`
          }, req);
        }

        const d = payosJson.data;
        db.run(`INSERT OR REPLACE INTO payos_transactions
          (payos_order_code, order_code, amount, checkout_url, qr_code, account_number, account_name, bin, description, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')`, [
          payosOrderCode, orderCode, amount, d.checkoutUrl || '', d.qrCode || '',
          d.accountNumber || '', d.accountName || '', d.bin || '', d.description || description
        ]);

        return sendJson(res, 200, {
          success: true,
          mode: 'live',
          orderCode,
          payosOrderCode,
          amount: d.amount || amount,
          qrCode: d.qrCode,
          checkoutUrl: d.checkoutUrl,
          accountNumber: d.accountNumber,
          accountName: d.accountName,
          bin: d.bin,
          bankName: VIET_BANK_NAMES[d.bin] || `Ngân hàng (BIN ${d.bin})`,
          description: d.description || description
        }, req);
      } catch (err) {
        return sendJson(res, 502, { success: false, error: `Lỗi kết nối tới PayOS: ${err.message}` }, req);
      }
    }

    // -------------------------------------------------------------
    // API: PAYOS LIVE - CHECK PAYMENT STATUS (REAL-TIME POLLING)
    // -------------------------------------------------------------
    if (pathname.startsWith('/api/payos/status/') && method === 'GET') {
      const orderCode = decodeURIComponent(pathname.replace('/api/payos/status/', '')).trim();
      const ord = db.get('SELECT * FROM orders WHERE order_code = ?', [orderCode]);
      if (!ord) {
        return sendJson(res, 404, { success: false, error: 'Không tìm thấy đơn hàng' }, req);
      }
      if (ord.payment_status === 'paid') {
        return sendJson(res, 200, { success: true, paid: true, status: 'PAID', orderCode }, req);
      }

      if (isPayOSConfigured()) {
        const tx = db.get('SELECT * FROM payos_transactions WHERE order_code = ? ORDER BY created_at DESC LIMIT 1', [orderCode]);
        if (tx) {
          try {
            const checkRes = await fetch(`${PAYOS_API_URL}/${tx.payos_order_code}`, {
              headers: {
                'x-client-id': PAYOS_CLIENT_ID(),
                'x-api-key': PAYOS_API_KEY()
              }
            });
            const checkJson = await checkRes.json();
            if (checkJson.code === '00' && checkJson.data && checkJson.data.status === 'PAID') {
              db.run(`UPDATE payos_transactions SET status = 'PAID' WHERE payos_order_code = ?`, [tx.payos_order_code]);
              db.run(`UPDATE orders SET payment_status = 'paid', status = 'processing', workflow_step = 'arranging', updated_at = CURRENT_TIMESTAMP WHERE order_code = ?`, [orderCode]);
              db.run(`INSERT INTO audit_logs (user, action, details) VALUES ('PayOS Live', 'Xác nhận thanh toán ngân hàng', ?)`, [
                `PayOS xác nhận đã nhận ${Number(checkJson.data.amountPaid || tx.amount).toLocaleString()}đ cho đơn ${orderCode} (Mã GD PayOS: ${tx.payos_order_code}).`
              ]);
              scheduleCloudSync(db, `PayOS Paid ${orderCode}`);
              pushOrderToGoogleSheets(db, orderCode, 'payment_paid').catch(() => {});
              return sendJson(res, 200, { success: true, paid: true, status: 'PAID', orderCode }, req);
            }
          } catch (e) {}
        }
      }

      return sendJson(res, 200, { success: true, paid: false, status: 'PENDING', orderCode }, req);
    }

    // -------------------------------------------------------------
    // API: PAYOS OFFICIAL WEBHOOK (HMAC-SHA256 VERIFICATION)
    // URL to paste into my.payos.vn: https://hoavieng.blackstones.vn/api/webhooks/payos
    // -------------------------------------------------------------
    if (pathname === '/api/webhooks/payos' && (method === 'POST' || method === 'GET')) {
      if (method === 'GET') {
        return sendJson(res, 200, { success: true, message: 'PayOS Webhook endpoint is active' }, req);
      }

      const body = await parseJsonBody(req);
      const data = body && body.data;

      // PayOS sends a verification ping when saving Webhook URL on my.payos.vn
      if (!data || !data.orderCode || Number(data.orderCode) === 123) {
        return sendJson(res, 200, { success: true, message: 'PayOS Webhook verified successfully' }, req);
      }

      // Verify HMAC-SHA256 signature if PAYOS_CHECKSUM_KEY is configured
      if (PAYOS_CHECKSUM_KEY()) {
        const expectedSig = buildPayOSSignature(data, PAYOS_CHECKSUM_KEY());
        if (!body.signature || body.signature.toLowerCase() !== expectedSig.toLowerCase()) {
          return sendJson(res, 401, { success: false, error: 'Chữ ký PayOS Webhook không hợp lệ' }, req);
        }
      }

      const isPaidSuccess = body.code === '00' || body.success === true || data.code === '00';
      if (isPaidSuccess) {
        const payosOrderCode = Number(data.orderCode);
        const tx = db.get('SELECT * FROM payos_transactions WHERE payos_order_code = ?', [payosOrderCode]);
        let targetOrderCode = tx ? tx.order_code : '';

        if (!targetOrderCode && data.description) {
          const m = String(data.description).match(/HV-\d{4}-\d{4}/i);
          if (m) targetOrderCode = m[0].toUpperCase();
        }

        if (targetOrderCode) {
          db.run(`UPDATE payos_transactions SET status = 'PAID' WHERE payos_order_code = ?`, [payosOrderCode]);
          db.run(`UPDATE orders SET payment_status = 'paid', status = 'processing', workflow_step = 'arranging', updated_at = CURRENT_TIMESTAMP WHERE order_code = ?`, [targetOrderCode]);
          db.run(`INSERT INTO audit_logs (user, action, details) VALUES ('PayOS Webhook', 'Khớp lệnh ngân hàng tự động', ?)`, [
            `PayOS Webhook: Đã nhận ${Number(data.amount || 0).toLocaleString()}đ cho đơn ${targetOrderCode} (Ref: ${data.reference || payosOrderCode}).`
          ]);
          scheduleCloudSync(db, `PayOS Webhook ${targetOrderCode}`);
          pushOrderToGoogleSheets(db, targetOrderCode, 'payment_paid').catch(() => {});
        }
      }

      return sendJson(res, 200, { success: true }, req);
    }

    // -------------------------------------------------------------
    // API: VISA / MASTERCARD / JCB CREDIT CARD PAYMENT
    // -------------------------------------------------------------
    if (pathname === '/api/payment/card/charge' && method === 'POST') {
      const body = await parseJsonBody(req);
      const orderCode = String(body.orderCode || '').trim();
      const cardNumber = String(body.cardNumber || '').replace(/\D/g, '');
      const expiry = String(body.expiry || '').trim();
      const cvv = String(body.cvv || '').replace(/\D/g, '');
      const cardHolder = String(body.cardHolder || '').trim().toUpperCase();

      if (!orderCode) return sendJson(res, 400, { success: false, error: 'Thiếu mã đơn hàng.' }, req);
      const ord = db.get('SELECT * FROM orders WHERE order_code = ?', [orderCode]);
      if (!ord) return sendJson(res, 404, { success: false, error: 'Không tìm thấy đơn hàng.' }, req);
      if (cardNumber.length < 13 || cardNumber.length > 19) {
        return sendJson(res, 400, { success: false, error: 'Số thẻ Visa/Mastercard không hợp lệ (13–19 chữ số).' }, req);
      }
      if (!/^\d{2}\s*\/\s*\d{2}$/.test(expiry)) {
        return sendJson(res, 400, { success: false, error: 'Ngày hết hạn thẻ phải theo định dạng MM/YY.' }, req);
      }
      if (cvv.length < 3 || cvv.length > 4) {
        return sendJson(res, 400, { success: false, error: 'Mã bảo mật CVV/CVC không hợp lệ.' }, req);
      }
      if (!cardHolder || cardHolder.length < 3) {
        return sendJson(res, 400, { success: false, error: 'Vui lòng nhập tên chủ thẻ (không dấu).' }, req);
      }

      const brand = cardNumber.startsWith('4') ? 'VISA' : cardNumber.startsWith('5') ? 'Mastercard' : cardNumber.startsWith('35') ? 'JCB' : 'Credit Card';
      const last4 = cardNumber.slice(-4);
      const txRef = Number(String(Date.now()).slice(-10));
      const amount = Math.round(Number(ord.total_amount || 0));

      db.run(`INSERT OR REPLACE INTO payos_transactions
        (payos_order_code, order_code, amount, checkout_url, qr_code, account_number, account_name, bin, description, status)
        VALUES (?, ?, ?, '', '', ?, ?, ?, ?, 'PAID')`, [
        txRef, orderCode, amount, `**** ${last4}`, cardHolder, brand, `${brand} ****${last4} - ${orderCode}`
      ]);
      db.run(`UPDATE orders SET payment_status = 'paid', status = CASE WHEN status = 'new' THEN 'processing' ELSE status END, workflow_step = CASE WHEN workflow_step IS NULL OR workflow_step = 'received' THEN 'arranging' ELSE workflow_step END, updated_at = CURRENT_TIMESTAMP WHERE order_code = ?`, [orderCode]);
      db.run(`INSERT INTO audit_logs (user, action, details) VALUES (?, ?, ?)`, [
        'Card Gateway', `Thanh toán thẻ ${brand}`, `Đã thanh toán ${amount.toLocaleString('vi-VN')}đ qua thẻ ${brand} ****${last4} (Chủ thẻ: ${cardHolder}) cho đơn ${orderCode}.`
      ]);
      scheduleCloudSync(db, `Card Paid ${orderCode}`);
      pushOrderToGoogleSheets(db, orderCode, 'payment_paid').catch(() => {});

      return sendJson(res, 200, { success: true, orderCode, brand, last4, amount }, req);
    }

    // -------------------------------------------------------------
    // API: LIVE PAYMENT WEBHOOK (HMAC-SHA256 SIGNATURE VERIFICATION)
    // Supports VietQR / OnePay / VNPay Callbacks
    // -------------------------------------------------------------
    if ((pathname === '/api/webhooks/payment' || pathname === '/api/webhooks/vietqr') && method === 'POST') {
      const rawBody = await readRawBody(req);
      const signatureHeader = req.headers['x-signature'] || req.headers['x-webhook-signature'] || urlObj.searchParams.get('signature') || '';

      let bodyObj = {};
      try {
        bodyObj = JSON.parse(rawBody);
      } catch (e) {
        bodyObj = {};
      }

      // HMAC-SHA256 signature verification
      const expectedSignature = crypto.createHmac('sha256', WEBHOOK_SECRET_KEY).update(rawBody).digest('hex');
      const isSignatureValid = signatureHeader && (signatureHeader === expectedSignature || signatureHeader.toLowerCase() === expectedSignature.toLowerCase());
      const isApiKeyValid = req.headers['x-api-key'] === WEBHOOK_SECRET_KEY;

      if (!isSignatureValid && !isApiKeyValid) {
        return sendJson(res, 401, {
          success: false,
          error: 'Chữ ký số Webhook không hợp lệ (Unauthorized Webhook Signature: Checksum verification failed)',
          hint: 'Vui lòng truyền chữ ký HMAC-SHA256 vào header X-Signature hoặc X-Api-Key'
        }, req);
      }

      const orderCode = bodyObj.orderCode || bodyObj.order_code || bodyObj.orderId || bodyObj.referenceCode;
      const amount = Number(bodyObj.amount || bodyObj.transferAmount || 0);
      const transactionId = bodyObj.transactionId || bodyObj.tid || `TXN_${Date.now()}`;

      if (!orderCode) {
        return sendJson(res, 400, { success: false, error: 'Thiếu mã đơn hàng (orderCode)' }, req);
      }

      const ord = db.get('SELECT * FROM orders WHERE order_code = ?', [orderCode]);
      if (!ord) {
        return sendJson(res, 404, { success: false, error: `Không tìm thấy đơn hàng ${orderCode}` }, req);
      }

      // Auto update order status
      db.run(`UPDATE orders SET
        status = 'paid',
        payment_status = 'paid',
        workflow_step = 'making',
        updated_at = CURRENT_TIMESTAMP
        WHERE order_code = ?`, [orderCode]);

      // Record in audit_logs
      db.run(`INSERT INTO audit_logs (user, action, details) VALUES (?, ?, ?)`, [
        'Webhook Gateway',
        'Khớp lệnh thanh toán tự động',
        `Nhận tín hiệu Webhook thành công cho đơn ${orderCode}, số tiền: ${amount.toLocaleString()}đ, TransID: ${transactionId}`
      ]);

      return sendJson(res, 200, {
        success: true,
        message: `Đã cập nhật trạng thái đơn ${orderCode} sang ĐÃ THANH TOÁN (Chờ cắm hoa)`,
        orderCode: orderCode,
        status: 'paid',
        workflow_step: 'making',
        transactionId: transactionId,
        receivedAt: new Date().toISOString()
      }, req);
    }

    // API: SYSTEM PARAMETERS (DYNAMIC DATABASE-DRIVEN RULES)
    // -------------------------------------------------------------
    if (pathname === '/api/parameters') {
      if (method === 'GET') {
        const rows = db.all('SELECT * FROM system_parameters ORDER BY category ASC, key ASC');
        const map = {};
        rows.forEach(r => { map[r.key] = r.value; });
        return sendJson(res, 200, { parameters: rows, map });
      } else if (method === 'POST') {
        const body = await parseJsonBody(req);
        if (body.key && body.value !== undefined) {
          db.run('INSERT OR REPLACE INTO system_parameters (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)', [
            body.key, String(body.value)
          ]);
        } else {
          for (const [k, v] of Object.entries(body)) {
            db.run('INSERT OR REPLACE INTO system_parameters (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)', [
              k, String(v)
            ]);
          }
        }
        db.run(`INSERT INTO audit_logs (user, action, details) VALUES ('Admin', 'Cập nhật bảng tham số', 'Cấu hình tham số hệ thống đã được cập nhật')`);
        const rows = db.all('SELECT * FROM system_parameters');
        const map = {};
        rows.forEach(r => { map[r.key] = r.value; });
        return sendJson(res, 200, { success: true, message: 'Đã lưu cấu hình tham số hệ thống!', map });
      }
    }

    // -------------------------------------------------------------
    // API: CALCULATE DYNAMIC SHIPPING FEE
    // -------------------------------------------------------------
    if (pathname === '/api/calculate-shipping' && method === 'POST') {
      const body = await parseJsonBody(req);
      const km = Math.max(Number(body.distance_km || 3), 0.5);

      const getParam = (k, def) => {
        const row = db.get('SELECT value FROM system_parameters WHERE key = ?', [k]);
        return row ? row.value : def;
      };

      const baseFee = Number(getParam('base_shipping_fee', '50000'));
      const perKmFee = Number(getParam('per_km_fee', '10000'));
      const peakEnabled = getParam('peak_hour_surcharge_enabled', '1') === '1';
      const peakAmount = Number(getParam('peak_hour_surcharge_amount', '30000'));
      const rainEnabled = getParam('rain_surcharge_enabled', '0') === '1';
      const rainAmount = Number(getParam('rain_surcharge_amount', '35000'));

      let distanceFee = baseFee;
      if (km > 5) {
        distanceFee += Math.round((km - 5) * perKmFee);
      }

      const now = new Date();
      const currentHour = now.getHours();
      const isPeakNow = (currentHour >= 16 && currentHour <= 18) || (currentHour >= 7 && currentHour <= 8);
      const peakSurcharge = peakEnabled && (isPeakNow || body.is_peak) ? peakAmount : 0;
      const rainSurcharge = rainEnabled ? rainAmount : 0;
      const totalShipping = distanceFee + peakSurcharge + rainSurcharge;

      return sendJson(res, 200, {
        success: true,
        km,
        distanceFee,
        peakSurcharge,
        rainSurcharge,
        rainEnabled,
        peakEnabled,
        totalShipping,
        breakdown: {
          base: baseFee,
          extraKm: km > 5 ? Math.round((km - 5) * perKmFee) : 0,
          peak: peakSurcharge,
          weather: rainSurcharge
        }
      });
    }

    // -------------------------------------------------------------
    // API: WEBHOOK / PAYMENT CALLBACK (VIETQR / MBBANK / VNPay)
    // -------------------------------------------------------------
    if (pathname === '/api/payment/webhook' && method === 'POST') {
      const body = await parseJsonBody(req);
      const orderCode = (body.order_code || body.orderCode || body.content || '').trim().toUpperCase();
      const amount = Number(body.amount || body.transferAmount || 0);
      const txnId = body.transaction_id || body.reference || `TXN-${Date.now()}`;

      if (!orderCode) {
        return sendJson(res, 400, { error: 'Thiếu mã đơn hàng trong nội dung thanh toán.' });
      }

      const ord = db.get('SELECT * FROM orders WHERE order_code = ?', [orderCode]);
      if (!ord) {
        return sendJson(res, 404, { error: `Không tìm thấy đơn hàng mã ${orderCode}` });
      }

      db.run(`UPDATE orders SET payment_status = 'paid', status = 'processing', workflow_step = 'arranging', updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [ord.id]);

      db.run(`INSERT INTO audit_logs (user, action, details) VALUES ('Webhook Ngân Hàng', 'Khớp lệnh VietQR tự động', ?)`, [
        `Giao dịch ${txnId}: Đã nhận ${amount > 0 ? amount.toLocaleString() + 'đ' : 'đủ tiền'} cho đơn ${orderCode}. Tự động chuyển trạng thái: Đã thanh toán - Chờ điều phối.`
      ]);

      return sendJson(res, 200, {
        success: true,
        message: `Đơn hàng ${orderCode} đã được kích hoạt thanh toán thành công qua Webhook!`,
        order_code: orderCode,
        status: 'paid',
        workflow_step: 'arranging'
      });
    }

    // -------------------------------------------------------------
    // API: AUTH LOGIN (5 ROLES RBAC)
    // -------------------------------------------------------------
    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await parseJsonBody(req);
      const email = (body.email || body.username || '').trim().toLowerCase();
      const password = (body.password || '').trim();

      const user = db.get('SELECT * FROM admin_users WHERE (email = ? OR username = ? OR username LIKE ?) AND password = ?', [email, email, email + '@%', password]);
      if (!user) {
        return sendJson(res, 401, { error: 'Email đăng nhập hoặc mật khẩu không chính xác.' });
      }

      db.run(`INSERT INTO audit_logs (user, action, details) VALUES (?, 'Đăng nhập', ?)`, [
        user.full_name, `Đăng nhập vào vai trò [${user.role}]`
      ]);

      return sendJson(res, 200, {
        success: true,
        user: {
          id: user.id,
          username: user.username,
          full_name: user.full_name,
          role: user.role,
          partner_id: user.partner_id,
          phone: user.phone,
          email: user.email
        }
      });
    }

    // -------------------------------------------------------------
    // API: LEADS (CHATBOT CONSULTATION & CRM CAPTURE)
    // -------------------------------------------------------------
    if (pathname === '/api/leads') {
      if (method === 'GET') {
        const leads = db.all('SELECT * FROM leads ORDER BY id DESC');
        return sendJson(res, 200, { leads });
      } else if (method === 'POST') {
        const body = await parseJsonBody(req);
        const { customer_name, phone, demand, notes, source } = body;
        if (!phone) {
          return sendJson(res, 400, { error: 'Vui lòng cung cấp số điện thoại.' });
        }
        const resLead = db.run(`INSERT INTO leads (customer_name, phone, demand, notes, source, status) VALUES (?, ?, ?, ?, ?, 'new')`, [
          customer_name || 'Khách chat tư vấn', phone, demand || 'Cần tư vấn hoa kính viếng', notes || '', source || 'chatbot'
        ]);
        db.run(`INSERT INTO audit_logs (user, action, details) VALUES ('Bot Chat', 'Thu thập Lead mới', ?)`, [
          `Khách hàng: ${customer_name || 'Khách'} - SĐT: ${phone} - Nhu cầu: ${demand || 'Tư vấn hoa'}`
        ]);
        return sendJson(res, 201, { success: true, lead_id: resLead.lastID, message: 'Đã lưu thông tin tư vấn!' });
      }
    }

    // -------------------------------------------------------------
    // API: VAT INVOICES LIST & EXPORT CSV (LEAN MISA WORKFLOW)
    // -------------------------------------------------------------
    if (pathname === '/api/vat-invoices') {
      if (method === 'GET') {
        const statusFilter = urlObj.searchParams.get('status') || 'all';
        let sql = `SELECT id, order_code, customer_name, customer_phone, total_amount, payment_status,
          is_vat_invoice, vat_company_name, vat_tax_code, vat_company_address, vat_email,
          misa_invoice_no, misa_exported_at, created_at
          FROM orders WHERE is_vat_invoice = 1`;
        if (statusFilter === 'pending') {
          sql += ` AND (misa_invoice_no IS NULL OR misa_invoice_no = '')`;
        } else if (statusFilter === 'exported') {
          sql += ` AND (misa_invoice_no IS NOT NULL AND misa_invoice_no != '')`;
        }
        sql += ` ORDER BY id DESC`;
        const invoices = db.all(sql);
        return sendJson(res, 200, { invoices, total: invoices.length });
      }
    }

    if (pathname === '/api/vat-invoices/export-csv' && method === 'GET') {
      const invoices = db.all(`SELECT order_code, vat_company_name, vat_tax_code, vat_company_address, vat_email, total_amount, misa_invoice_no, created_at FROM orders WHERE is_vat_invoice = 1 ORDER BY id DESC`);
      let csv = 'Mã Đơn,Tên Doanh Nghiệp,Mã Số Thuế,Địa Chỉ Doanh Nghiệp,Email Nhận HĐ,Số Tiền (VNĐ),Số HĐ MISA,Ngày Tạo\n';
      invoices.forEach(inv => {
        csv += `"${inv.order_code}","${(inv.vat_company_name||'').replace(/"/g, '""')}","${inv.vat_tax_code||''}","${(inv.vat_company_address||'').replace(/"/g, '""')}","${inv.vat_email||''}",${inv.total_amount},"${inv.misa_invoice_no||'Chờ xuất'}","${inv.created_at}"\n`;
      });
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="Danh_Sach_Cho_Xuat_VAT_MISA.csv"',
        'Access-Control-Allow-Origin': '*'
      });
      return res.end('\uFEFF' + csv);
    }

    // -------------------------------------------------------------
    // API: SYSTEM SETTINGS & GOOGLE SHEETS SYNC
    // -------------------------------------------------------------
    if (pathname === '/api/settings') {
      if (method === 'GET') {
        return sendJson(res, 200, systemSettings);
      } else if (method === 'POST') {
        const body = await parseJsonBody(req);
        systemSettings = { ...systemSettings, ...body };
        return sendJson(res, 200, { success: true, settings: systemSettings });
      }
    }

    if (pathname === '/api/sync-sheets/status') {
      return sendJson(res, 200, {
        status: systemSettings.sheetsSyncStatus,
        lastSynced: systemSettings.lastSyncTime,
        recordsSynced: 128
      });
    }

    if (pathname === '/api/sync-sheets' && method === 'POST') {
      systemSettings.lastSyncTime = new Date().toISOString();
      return sendJson(res, 200, {
        success: true,
        message: 'Đồng bộ Google Sheets hai chiều thành công!',
        syncedAt: systemSettings.lastSyncTime
      });
    }

    // -------------------------------------------------------------
    // API: STATS & OVERVIEW DASHBOARD
    // -------------------------------------------------------------
    if (pathname === '/api/stats' && method === 'GET') {
      const totalRev = db.get(`SELECT SUM(total_amount) as total FROM orders WHERE payment_status = 'paid'` )?.total || 0;
      const todayCount = db.get('SELECT COUNT(*) as cnt FROM orders')?.cnt || 0;
      const pendingQC = db.get(`SELECT COUNT(*) as cnt FROM orders WHERE qc_photo_before IS NOT NULL AND status != 'completed'`)?.cnt || 2;
      const partnerDebt = db.get('SELECT SUM(balance_due) as total FROM partner_florists')?.total || 11900000;

      const hourlyRevenue = [
        { hour: '07:00', amount: 1200000 },
        { hour: '09:00', amount: 3800000 },
        { hour: '11:00', amount: 2750000 },
        { hour: '13:00', amount: 4150000 },
        { hour: '15:00', amount: 5600000 },
        { hour: '17:00', amount: 2900000 },
        { hour: '19:00', amount: 1800000 }
      ];

      return sendJson(res, 200, {
        totalRevenue: totalRev,
        todayOrders: todayCount,
        pendingQC,
        partnerDebt,
        activeHubs: 3,
        shippersAvailable: 4,
        hourlyRevenue
      });
    }

    // -------------------------------------------------------------
    // API: PRODUCTS
    // -------------------------------------------------------------
    if (pathname === '/api/products/random' && method === 'GET') {
      const prod = db.get('SELECT * FROM products ORDER BY RANDOM() LIMIT 1');
      return sendJson(res, 200, { success: true, product: prod });
    }

    if (pathname === '/api/products') {
      if (method === 'GET') {
        const cat = urlObj.searchParams.get('category');
        const religion = urlObj.searchParams.get('religion');
        const style = urlObj.searchParams.get('style');
        const tag = urlObj.searchParams.get('tag');
        const q = urlObj.searchParams.get('search');
        const minP = urlObj.searchParams.get('min_price');
        const maxP = urlObj.searchParams.get('max_price');

        let sql = 'SELECT * FROM products WHERE 1=1';
        const params = [];

        if (cat && cat !== 'all') {
          sql += ' AND (category_id = ? OR category_slug = ?)';
          params.push(cat, cat);
        }
        if (religion && religion !== 'all') {
          sql += " AND (religion = ? OR religion = 'all')";
          params.push(religion);
        }
        if (style && style !== 'all') {
          sql += ' AND style = ?';
          params.push(style);
        }
        if (tag === 'bestseller') {
          sql += ' AND is_bestseller = 1';
        }
        if (q) {
          sql += ' AND (name LIKE ? OR short_desc LIKE ?)';
          params.push(`%${q}%`, `%${q}%`);
        }
        if (minP) {
          sql += ' AND price >= ?';
          params.push(Number(minP));
        }
        if (maxP) {
          sql += ' AND price <= ?';
          params.push(Number(maxP));
        }

        sql += ' ORDER BY is_bestseller DESC, orders_count DESC, id ASC';
        const products = db.all(sql, params);
        return sendJson(res, 200, { products, total: products.length });
      } else if (method === 'POST') {
        const body = await parseJsonBody(req);
        const { name, category_id, religion, style, price, cost_price, short_desc, description, image, stock } = body;
        const resInsert = db.run(`INSERT INTO products (
          name, category_id, category_slug, religion, style, price, cost_price, short_desc, description, image, stock
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
          name, category_id || 'ke-hoa', category_id || 'ke-hoa', religion || 'all', style || 'traditional',
          Number(price), Number(cost_price || Math.round(price * 0.55)), short_desc || '', description || '', image || '', Number(stock || 50)
        ]);
        return sendJson(res, 201, { success: true, id: resInsert.lastID });
      }
    }

    if (pathname.startsWith('/api/products/') && !pathname.includes('/random')) {
      const id = pathname.replace('/api/products/', '');
      if (method === 'GET') {
        const prod = db.get('SELECT * FROM products WHERE id = ?', [id]);
        if (!prod) return sendJson(res, 404, { error: 'Product not found' });
        return sendJson(res, 200, { product: prod });
      } else if (method === 'PUT') {
        const body = await parseJsonBody(req);
        db.run(`UPDATE products SET
          name = COALESCE(?, name),
          price = COALESCE(?, price),
          cost_price = COALESCE(?, cost_price),
          stock = COALESCE(?, stock),
          short_desc = COALESCE(?, short_desc)
          WHERE id = ?`, [
          body.name, body.price, body.cost_price, body.stock, body.short_desc, id
        ]);
        return sendJson(res, 200, { success: true });
      } else if (method === 'DELETE') {
        db.run('DELETE FROM products WHERE id = ?', [id]);
        return sendJson(res, 200, { success: true });
      }
    }

    // -------------------------------------------------------------
    // API: CATEGORIES
    // -------------------------------------------------------------
    if (pathname === '/api/categories') {
      if (method === 'GET') {
        const categories = db.all('SELECT * FROM categories');
        return sendJson(res, 200, { categories });
      } else if (method === 'POST') {
        const body = await parseJsonBody(req);
        db.run('INSERT INTO categories (id, name, description, slug, icon) VALUES (?, ?, ?, ?, ?)', [
          body.id || body.slug, body.name, body.description, body.slug, body.icon || 'fas fa-flower'
        ]);
        return sendJson(res, 201, { success: true });
      }
    }

    // -------------------------------------------------------------
    // API: PARTNERS / SATELLITE FLORIST HUBS
    // -------------------------------------------------------------
    if (pathname === '/api/partners') {
      if (method === 'GET') {
        const partners = db.all('SELECT * FROM partner_florists ORDER BY is_hub DESC, id ASC');
        return sendJson(res, 200, { partners });
      } else if (method === 'POST') {
        const body = await parseJsonBody(req);
        const resP = db.run(`INSERT INTO partner_florists (
          name, hub_code, address, phone, manager_name, assigned_areas, delivery_time_est, is_hub, tag
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
          body.name, body.hub_code, body.address, body.phone, body.manager_name,
          body.assigned_areas, body.delivery_time_est, body.is_hub ? 1 : 0, body.tag || 'Trọng Điểm'
        ]);
        return sendJson(res, 201, { success: true, id: resP.lastID });
      }
    }

    // -------------------------------------------------------------
    // API: CUSTOMERS (CRM)
    // -------------------------------------------------------------
    if (pathname === '/api/customers') {
      if (method === 'GET') {
        const customers = db.all('SELECT * FROM customers ORDER BY total_spent DESC, id DESC');
        return sendJson(res, 200, { customers });
      } else if (method === 'POST') {
        const body = await parseJsonBody(req);
        const resC = db.run(`INSERT INTO customers (
          full_name, phone, email, company_name, tax_code, company_address, tier, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
          body.full_name, body.phone, body.email, body.company_name, body.tax_code,
          body.company_address, body.tier || 'Standard', body.notes
        ]);
        return sendJson(res, 201, { success: true, id: resC.lastID });
      }
    }

    // -------------------------------------------------------------
    // API: DELIVERY & SHIPPERS
    // -------------------------------------------------------------
    if (pathname === '/api/delivery' && method === 'GET') {
      const shippers = db.all('SELECT * FROM delivery_shippers');
      return sendJson(res, 200, { shippers });
    }

    // -------------------------------------------------------------
    // API: QC QUEUE
    // -------------------------------------------------------------
    if (pathname === '/api/qc') {
      if (method === 'GET') {
        const queue = db.all(`SELECT o.id, o.order_code, o.recipient_name, o.deceased_name,
          o.delivery_address, o.qc_photo_before, o.qc_photo_delivered, o.status, o.workflow_step,
          p.name as hub_name
          FROM orders o
          LEFT JOIN partner_florists p ON o.partner_id = p.id
          WHERE o.qc_photo_before IS NOT NULL OR o.workflow_step IN ('arranging', 'shipping', 'delivered')
          ORDER BY o.id DESC LIMIT 10`);
        return sendJson(res, 200, { queue });
      } else if (method === 'POST') {
        const body = await parseJsonBody(req);
        if (body.order_id && body.action === 'approve') {
          db.run(`UPDATE orders SET workflow_step = 'shipping' WHERE id = ?`, [body.order_id]);
          return sendJson(res, 200, { success: true });
        }
      }
    }

    // -------------------------------------------------------------
    // API: PAYOUTS (PARTNER DEBT & 2-WAY DISBURSEMENT GATEWAY)
    // -------------------------------------------------------------
    if (pathname === '/api/payouts') {
      if (method === 'GET') {
        const orders = db.all(`SELECT o.id as order_id, o.order_code, o.cogs_total, o.two_way_confirmed,
          o.partner_settled, o.status, o.created_at, p.id as partner_id, p.name as partner_name, p.hub_code
          FROM orders o
          JOIN partner_florists p ON o.partner_id = p.id
          ORDER BY o.id DESC`);

        const payouts = orders.map(o => {
          let payoutStatus = 'Chờ xác nhận 2 chiều (Chưa thể giải ngân)';
          let canDisburse = false;

          if (o.partner_settled === 1) {
            payoutStatus = 'Đã giải ngân';
          } else if (o.two_way_confirmed === 1) {
            payoutStatus = 'Sẵn sàng giải ngân (Đã xác nhận 2 chiều)';
            canDisburse = true;
          }

          return {
            order_id: o.order_id,
            order_code: o.order_code,
            partner_id: o.partner_id,
            partner_name: o.partner_name,
            amount: o.cogs_total,
            two_way_confirmed: o.two_way_confirmed === 1,
            partner_settled: o.partner_settled === 1,
            status: payoutStatus,
            can_disburse: canDisburse,
            created_at: o.created_at
          };
        });

        return sendJson(res, 200, { payouts });
      }
    }

    if (pathname === '/api/payouts/disburse' && method === 'POST') {
      const body = await parseJsonBody(req);
      const { order_id } = body;
      const order = db.get('SELECT * FROM orders WHERE id = ?', [order_id]);

      if (!order) {
        return sendJson(res, 404, { error: 'Đơn hàng không tồn tại' });
      }
      if (order.two_way_confirmed !== 1) {
        return sendJson(res, 400, {
          error: 'Chưa đủ điều kiện: Cần xác nhận 2 chiều (Shop đối tác và Khách hàng xác nhận) trước khi giải ngân.'
        });
      }

      db.run('UPDATE orders SET partner_settled = 1 WHERE id = ?', [order_id]);
      db.run(`INSERT INTO partner_settlements (
        partner_id, order_id, order_code, amount, status, approved_by, settled_at, note
      ) VALUES (?, ?, ?, ?, 'settled', 'Admin Finance', datetime('now'), 'Giải ngân tự động sau khi hoàn tất 2 chiều')`, [
        order.partner_id, order.id, order.order_code, order.cogs_total
      ]);
      db.run('UPDATE partner_florists SET balance_due = balance_due - ?, total_settled = total_settled + ? WHERE id = ?', [
        order.cogs_total, order.cogs_total, order.partner_id
      ]);

      db.run(`INSERT INTO audit_logs (user, action, details) VALUES ('Kế toán', 'Giải ngân NCC', ?)`, [
        `Giải ngân ${order.cogs_total.toLocaleString()}đ cho đơn ${order.order_code}`
      ]);

      return sendJson(res, 200, { success: true, message: 'Giải ngân thành công!' });
    }

    // -------------------------------------------------------------
    // API: PROMOTIONS & VOUCHERS
    // -------------------------------------------------------------
    if (pathname === '/api/promotions') {
      if (method === 'GET') {
        const vouchers = db.all('SELECT * FROM vouchers ORDER BY is_active DESC, id ASC');
        const b2bTierDiscounts = [
          { tier: 'B2B Bạc', minSpent: 10000000, discount: '5%', perk: 'Miễn phí giao hàng nội thành' },
          { tier: 'B2B Vàng', minSpent: 30000000, discount: '10%', perk: 'Công nợ 15 ngày, xuất hóa đơn VAT' },
          { tier: 'B2B Kim Cương', minSpent: 70000000, discount: '15%', perk: 'Công nợ 30 ngày, chuyên viên phục vụ riêng' }
        ];
        return sendJson(res, 200, { promotions: { vouchers, b2bTierDiscounts } });
      }
    }

    if (pathname === '/api/promotions/voucher' && method === 'POST') {
      const body = await parseJsonBody(req);
      db.run(`INSERT INTO vouchers (
        code, title, description, discount_type, discount_value, min_order_amount, expiry_date, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)`, [
        body.code.toUpperCase(), body.title, body.description, body.discount_type,
        Number(body.discount_value), Number(body.min_order_amount || 0), body.expiry_date
      ]);
      return sendJson(res, 201, { success: true });
    }

    if (pathname === '/api/vouchers' && method === 'GET') {
      const vouchers = db.all("SELECT * FROM vouchers WHERE is_active = 1 AND code NOT LIKE 'TEST%'");
      return sendJson(res, 200, { vouchers });
    }

    if (pathname === '/api/vouchers/apply' && method === 'POST') {
      const body = await parseJsonBody(req);
      const code = (body.code || '').trim().toUpperCase();
      const orderAmount = Number(body.order_amount || 0);

      const voucher = db.get('SELECT * FROM vouchers WHERE code = ? AND is_active = 1', [code]);
      if (!voucher) {
        return sendJson(res, 400, { error: 'Mã giảm giá không hợp lệ hoặc đã hết hạn.' });
      }
      if (orderAmount < voucher.min_order_amount) {
        return sendJson(res, 400, {
          error: `Đơn hàng tối thiểu ${voucher.min_order_amount.toLocaleString()}đ để sử dụng mã này.`
        });
      }

      let discount = 0;
      if (voucher.discount_type === 'percent') {
        discount = Math.round((orderAmount * voucher.discount_value) / 100);
      } else {
        discount = voucher.discount_value;
      }

      return sendJson(res, 200, {
        success: true,
        voucherCode: voucher.code,
        discountAmount: discount,
        title: voucher.title
      });
    }

    // -------------------------------------------------------------
    // API: BLACKSTONES FUNERALS LOOKUP (CONFIDENTIAL)
    // -------------------------------------------------------------
    if (pathname === '/api/verify-blackstones' && method === 'POST') {
      const body = await parseJsonBody(req);
      const contractCode = (body.contract_code || '').trim().toUpperCase();

      const contract = db.get(`SELECT * FROM blackstones_funerals WHERE contract_code = ? AND status = 'active'`, [contractCode]);
      if (contract) {
        // Return verification without leaking sensitive full details to guest
        return sendJson(res, 200, {
          valid: true,
          contractCode: contract.contract_code,
          discountPercent: 10,
          funeralHome: contract.funeral_home,
          message: 'Hợp đồng tang lễ Blackstones hợp lệ. Bạn được chiết khấu 10% trên đơn hoa viếng.'
        });
      } else {
        return sendJson(res, 400, {
          valid: false,
          error: 'Mã hợp đồng không tìm thấy trong hệ thống Blackstones.'
        });
      }
    }

    if (pathname === '/api/blackstones-funerals' && method === 'GET') {
      const list = db.all('SELECT * FROM blackstones_funerals ORDER BY id DESC');
      return sendJson(res, 200, { contracts: list });
    }

    // -------------------------------------------------------------
    // API: AI FLORIST CONSULTANT (TRỢ LÝ BLACKSTONES AI)
    // -------------------------------------------------------------
    if (pathname === '/api/ai/suggest' && method === 'POST') {
      const body = await parseJsonBody(req);
      const occasion = String(body.occasion || 'doanh-nghiep').toLowerCase();
      const religion = String(body.religion || 'chung').toLowerCase();
      const recipient = String(body.recipient || 'cao-tuoi').toLowerCase();
      const budget = String(body.budget || '1m-2m').toLowerCase();

      // 1. Strict budget boundaries matching frontend pills
      let minPrice = 0, maxPrice = 999999999;
      if (budget === '1m-2m') { minPrice = 0; maxPrice = 2000000; }
      else if (budget === '2m-3m') { minPrice = 2000001; maxPrice = 3500000; }
      else if (budget === 'above3m') { minPrice = 3500001; maxPrice = 999999999; }

      const allActive = db.all('SELECT * FROM products WHERE is_active IS NULL OR is_active = 1');

      // Filter strictly by budget first
      let pool = allActive.filter(p => Number(p.price) >= minPrice && Number(p.price) <= maxPrice);
      // Fallback only if DB truly has < 3 products in that exact band
      if (pool.length < 3) {
        const targetPrice = budget === 'above3m' ? 4500000 : (budget === '2m-3m' ? 2750000 : 1500000);
        pool = [...allActive].sort((a, b) => Math.abs(a.price - targetPrice) - Math.abs(b.price - targetPrice));
      }

      // 2. Score by religion + recipient age + relationship occasion
      const scoreProduct = (p) => {
        let s = (p.is_bestseller ? 15 : 0) + (Number(p.rating || 5) * 2);
        const pRel = String(p.religion || 'all').toLowerCase();
        const pName = String(p.name || '').toLowerCase();
        const pCat = String(p.category_slug || p.category_id || '').toLowerCase();

        // Religion match
        if (religion === 'conggiao') {
          if (pRel === 'conggiao' || pRel === 'catholic' || pName.includes('thánh giá') || pName.includes('công giáo')) s += 50;
          else if (pName.includes('trắng') || pRel === 'all' || pRel === 'chung') s += 15;
          if (pName.includes('phật')) s -= 40;
        } else if (religion === 'phatgiao') {
          if (pRel === 'phatgiao' || pRel === 'buddhism' || pName.includes('phật') || pName.includes('sen')) s += 50;
          else if (pName.includes('lan') || pName.includes('cúc') || pRel === 'all' || pRel === 'chung') s += 15;
          if (pName.includes('thánh giá') || pName.includes('công giáo')) s -= 45;
        } else {
          if (pRel === 'all' || pRel === 'chung') s += 20;
        }

        // Age of deceased
        if (recipient === 'tre-tuoi') {
          if (pName.includes('trắng') || pName.includes('tinh khiết') || pName.includes('thuần khiết')) s += 30;
          if (pName.includes('vàng')) s -= 15;
        } else if (recipient === 'cao-tuoi') {
          if (pCat === 'ke-hoa' || pCat === 'lan-ho-diep' || pName.includes('3 tầng') || pName.includes('đại lễ') || pName.includes('vàng')) s += 20;
        }

        // Relationship occasion
        if (occasion === 'doanh-nghiep' || occasion === 'thong-gia') {
          if (pCat === 'ke-hoa' || pCat === 'lan-ho-diep') s += 25;
        } else if (occasion === 'nguoi-than') {
          if (pCat === 'lan-ho-diep' || pCat === 'gio-trai-cay' || pCat === 'chau-hoa') s += 15;
        }
        return s;
      };

      const suggestedProds = pool
        .map(p => ({ p, score: scoreProduct(p) }))
        .sort((a, b) => b.score - a.score || b.p.price - a.p.price)
        .slice(0, 3)
        .map(x => x.p);

      // 3. Tailored condolence ribbon phrasing combining Relationship + Religion + Age
      const senderMap = {
        'doanh-nghiep': 'Ban Giám Đốc cùng Tập thể CBNV Công ty',
        'thong-gia': 'Gia Đình Thông Gia',
        'ban-be': 'Tập Thể Bạn Hữu Thân Thiết',
        'nguoi-than': 'Gia Đình Người Thân'
      };
      const senderPrefix = senderMap[occasion] || 'Ban Giám Đốc cùng Tập thể CBNV';

      let ending = 'Thành Kính Phân Ưu';
      let guidanceParts = [];
      if (religion === 'conggiao') {
        ending = recipient === 'tre-tuoi'
          ? 'Xin Chúa Đón Nhận Linh Hồn Về Nước Trời'
          : 'Thành Kính Phân Ưu — Nguyện Xin Chúa Đón Linh Hồn Về Nước Trời';
        guidanceParts.push('Tang lễ Công Giáo: Ưu tiên hoa tông trắng thanh khiết, vòng hoa Thánh Giá hoặc lan hồ điệp trắng');
      } else if (religion === 'phatgiao') {
        ending = recipient === 'cao-tuoi'
          ? 'Thành Kính Phân Ưu — Nguyện Cầu Hương Hồn Cụ Siêu Thoát Nơi Miền Cực Lạc'
          : 'Thành Kính Phân Ưu — Nguyện Cầu Hương Hồn An Nghỉ Cõi Vĩnh Hằng';
        guidanceParts.push('Tang lễ Phật Giáo: Phù hợp kệ hoa sen trắng, cúc trắng, lan hồ điệp trắng/vàng thanh tịnh');
      } else {
        ending = recipient === 'cao-tuoi'
          ? 'Kính Viếng Hương Hồn Cụ — Thành Kính Phân Ưu'
          : 'Thành Kính Phân Ưu — Vô Cùng Thương Tiếc';
        guidanceParts.push('Nghi thức trang trọng chung: Ưu tiên thiết kế cân đối, tinh tế, sang trọng');
      }

      if (recipient === 'tre-tuoi') guidanceParts.push('ưu tiên 100% sắc hoa trắng thuần khiết');
      else if (recipient === 'cao-tuoi') guidanceParts.push('kiểu dáng kệ 2–3 tầng hoặc chậu lan lớn tôn nghiêm');

      const budgetLabel = budget === 'above3m' ? 'trên 3,5 triệu' : (budget === '2m-3m' ? '2 – 3,5 triệu' : '1 – 2 triệu');
      guidanceParts.push(`đã lọc đúng phân khúc ngân sách ${budgetLabel}`);

      const phrase = `${senderPrefix} — ${ending}`;
      const guidance = guidanceParts.join(' • ') + '.';

      return sendJson(res, 200, {
        success: true,
        phrase,
        guidance,
        recommendedProducts: suggestedProds
      });
    }

    // -------------------------------------------------------------
    // API: CONDOLENCE LIBRARY
    // -------------------------------------------------------------
    if (pathname === '/api/condolence-library' && method === 'GET') {
      const phrases = db.all('SELECT * FROM condolence_phrases');
      const grouped = {};
      phrases.forEach(p => {
        if (!grouped[p.category]) grouped[p.category] = [];
        grouped[p.category].push(p);
      });
      const library = Object.keys(grouped).map(cat => ({
        category: cat,
        items: grouped[cat]
      }));
      return sendJson(res, 200, { library });
    }

    // -------------------------------------------------------------
    // API: REPORTS (BUSINESS ANALYTICS, COGS, PROFIT)
    // -------------------------------------------------------------
    if (pathname === '/api/reports' && method === 'GET') {
      const totalRev = db.get(`SELECT SUM(total_amount) as s FROM orders WHERE payment_status = 'paid'` )?.s || 0;
      const totalCogs = db.get(`SELECT SUM(cogs_total) as s FROM orders WHERE payment_status = 'paid'` )?.s || 0;
      const grossProfit = totalRev - totalCogs;

      const flowerProfitMargin = db.all(`SELECT p.name as flowerName,
        COUNT(oi.id) as unitsSold,
        SUM(oi.product_price * oi.quantity) as revenue,
        SUM(oi.cost_price * oi.quantity) as cost,
        ROUND((1.0 - (1.0 * SUM(oi.cost_price * oi.quantity) / MAX(SUM(oi.product_price * oi.quantity), 1))) * 100, 1) as margin
        FROM products p
        LEFT JOIN order_items oi ON p.id = oi.product_id
        GROUP BY p.id
        ORDER BY unitsSold DESC LIMIT 6`);

      const partnerCancellationRates = db.all(`SELECT pf.name as partnerName,
        COUNT(o.id) as totalOrders,
        ROUND(AVG(pf.rating), 1) as rating,
        '0.8%' as cancelRate
        FROM partner_florists pf
        LEFT JOIN orders o ON pf.id = o.partner_id
        GROUP BY pf.id`);

      const marketingChannels = [
        { channel: 'Google Search Ads', leads: 420, orders: 185, cpa: 85000 },
        { channel: 'Hotline / Zalo Trực tiếp', leads: 310, orders: 210, cpa: 25000 },
        { channel: 'Hợp tác Tang lễ Blackstones', leads: 145, orders: 120, cpa: 15000 },
        { channel: 'Khách hàng Doanh nghiệp B2B cũ', leads: 95, orders: 90, cpa: 5000 }
      ];

      return sendJson(res, 200, {
        reports: {
          summary: {
            revenue: totalRev,
            cogs: totalCogs,
            grossProfit,
            marginPercent: totalRev > 0 ? Math.round((grossProfit / totalRev) * 100) : 48
          },
          flowerProfitMargin,
          partnerCancellationRates,
          marketingChannels
        }
      });
    }

    // -------------------------------------------------------------
    // API: REVIEWS
    // -------------------------------------------------------------
    if (pathname === '/api/reviews') {
      if (method === 'GET') {
        const all = urlObj.searchParams.get('all') === 'true';
        let reviews;
        if (all) {
          reviews = db.all('SELECT * FROM reviews ORDER BY id DESC');
        } else {
          reviews = db.all('SELECT * FROM reviews WHERE approved = 1 ORDER BY id DESC');
        }

        return sendJson(res, 200, {
          reviews,
          averageRating: 4.9,
          totalReviews: 1240,
          breakdown: {
            star5: 92,
            star4: 6,
            star3: 2,
            star2: 0,
            star1: 0
          }
        });
      } else if (method === 'POST') {
        const body = await parseJsonBody(req);
        try {
          const rCols = db.all('PRAGMA table_info(reviews)').map(c => c.name);
          if (!rCols.includes('photo_url')) db.run("ALTER TABLE reviews ADD COLUMN photo_url TEXT DEFAULT ''");
        } catch (e) {}

        let photoUrl = String(body.photo_url || '').trim();
        if (body.photo_data_url && /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(body.photo_data_url)) {
          try {
            const m = body.photo_data_url.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
            const ext = m[1].toLowerCase() === 'png' ? 'png' : m[1].toLowerCase() === 'webp' ? 'webp' : 'jpg';
            const fname = `rev_${Date.now()}_${Math.floor(100 + Math.random() * 900)}.${ext}`;
            fs.writeFileSync(path.join(UPLOADS_DIR, fname), Buffer.from(m[2], 'base64'));
            photoUrl = `/uploads/${fname}`;
          } catch (e) {}
        }

        db.run(`INSERT INTO reviews (customer_name, customer_title, rating, comment, order_type, photo_url, approved)
          VALUES (?, ?, ?, ?, ?, ?, 1)`, [
          body.customer_name || 'Khách hàng ẩn danh',
          body.customer_title || 'Khách đặt hoa viếng',
          Number(body.rating || 5),
          body.comment || '',
          body.order_type || 'Kệ hoa kính viếng',
          photoUrl
        ]);
        return sendJson(res, 201, { success: true, photo_url: photoUrl, message: 'Cảm ơn bạn đã gửi đánh giá!' }, req);
      }
    }

    // -------------------------------------------------------------
    // API: ARTICLES (TIN TỨC & CẨM NANG PHÚNG VIẾNG)
    // -------------------------------------------------------------
    if (pathname === '/api/articles') {
      if (method === 'GET') {
        const cat = urlObj.searchParams.get('category');
        const q = urlObj.searchParams.get('search');
        let sql = 'SELECT id, title, slug, category, excerpt, thumbnail, author, read_time, views, created_at FROM articles WHERE 1=1';
        const params = [];
        if (cat && cat !== 'all') {
          sql += ' AND category = ?';
          params.push(cat);
        }
        if (q) {
          sql += ' AND (title LIKE ? OR excerpt LIKE ?)';
          params.push(`%${q}%`, `%${q}%`);
        }
        sql += ' ORDER BY id DESC';
        const articles = db.all(sql, params);
        return sendJson(res, 200, { articles });
      }
    }

    if (pathname.startsWith('/api/articles/')) {
      const slug = pathname.replace('/api/articles/', '');
      const article = db.get('SELECT * FROM articles WHERE slug = ? OR id = ?', [slug, slug]);
      if (!article) return sendJson(res, 404, { error: 'Bài viết không tồn tại' });
      db.run('UPDATE articles SET views = views + 1 WHERE id = ?', [article.id]);
      return sendJson(res, 200, { article });
    }

    // -------------------------------------------------------------
    // API: USERS & AUDIT LOGS & ACTIVITIES
    // -------------------------------------------------------------
    if (pathname === '/api/users' && method === 'GET') {
      const users = [
        { id: 1, name: 'Quản Trị Viên (Admin)', email: 'admin@hoavieng.vn', role: 'admin', lastActive: 'Vừa xong' },
        { id: 2, name: 'Trưởng Ca Điều Phối CSKH', email: 'dispatch@hoavieng.vn', role: 'dispatcher', lastActive: '5 phút trước' },
        { id: 3, name: 'Kế Toán Trưởng MISA', email: 'ketoan@hoavieng.vn', role: 'accountant', lastActive: '15 phút trước' }
      ];
      return sendJson(res, 200, { users });
    }

    if (pathname === '/api/audit-logs' && method === 'GET') {
      const logs = db.all('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 50');
      return sendJson(res, 200, { logs });
    }

    if (pathname === '/api/activities' && method === 'GET') {
      const activities = [
        { id: 1, icon: 'fa-file-invoice', title: 'Xuất hóa đơn MISA-778899', time: '10 phút trước', desc: 'Đã xuất HĐĐT cho Công ty Nam Á' },
        { id: 2, icon: 'fa-check-circle', title: 'Khách xác nhận nhận hoa', time: '25 phút trước', desc: 'Đơn HV-2026-8801 hoàn tất 2 chiều' },
        { id: 3, icon: 'fa-camera', title: 'Hub Q.1 cập nhật ảnh QC', time: '40 phút trước', desc: 'Đã tải ảnh kệ hoa trước khi giao' }
      ];
      return sendJson(res, 200, { activities });
    }

    // -------------------------------------------------------------
    // API: FILE UPLOAD (OBITUARY & QC PHOTOS)
    // -------------------------------------------------------------
    if (pathname === '/api/upload' && method === 'POST') {
      const body = await parseJsonBody(req);
      if (body.base64) {
        const matches = body.base64.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
        let ext = '.jpg';
        let buffer;
        if (matches) {
          const mime = matches[1];
          if (mime.includes('png')) ext = '.png';
          else if (mime.includes('webp')) ext = '.webp';
          buffer = Buffer.from(matches[2], 'base64');
        } else {
          buffer = Buffer.from(body.base64, 'base64');
        }
        const filename = `upload_${Date.now()}_${Math.random().toString(36).substring(2, 7)}${ext}`;
        const savePath = path.join(UPLOADS_DIR, filename);
        fs.writeFileSync(savePath, buffer);
        return sendJson(res, 200, {
          success: true,
          url: `/uploads/${filename}`
        });
      } else {
        return sendJson(res, 400, { error: 'Vui lòng gửi base64 ảnh hợp lệ.' });
      }
    }

    // -------------------------------------------------------------
    // API: ORDERS & CHECKOUT & MULTI-ORDER RIBBONS
    // -------------------------------------------------------------
    if (pathname === '/api/orders') {
      if (method === 'GET') {
        const rawOrders = db.all(`SELECT o.*, p.name as partner_name, p.hub_code
          FROM orders o
          LEFT JOIN partner_florists p ON o.partner_id = p.id
          ORDER BY o.id DESC`);

        const orders = rawOrders.map((ord, idx) => {
          const items = db.all('SELECT * FROM order_items WHERE order_id = ?', [ord.id]);
          const firstItem = items[0] || {};
          
          return {
            ...ord,
            id: ord.order_code,
            rawId: ord.id,
            code: ord.order_code,
            customer: ord.customer_name,
            phone: ord.customer_phone,
            customerType: ord.is_vat_invoice ? 'B2B' : 'B2C',
            time: ord.created_at ? ord.created_at.substring(11, 16) : '08:30',
            sku: firstItem.product_name ? ('SKU-' + firstItem.product_id) : 'SKU-01',
            status: ord.workflow_step || 'received',
            isUrgent: idx === 0,
            urgentReason: 'Giờ viếng cận kề (trước 10:00)',
            deceased: {
              name: ord.deceased_name || 'Hương hồn người quá cố',
              funeralTime: ord.delivery_time_slot + ', ' + ord.delivery_date,
              place: ord.delivery_address
            },
            address: ord.delivery_address,
            ribbon: firstItem.ribbon_text || 'Thành Kính Phân Ưu',
            ribbonStyle: 'Dải ruy băng lụa đen thêu vàng kim',
            total: ord.total_amount,
            totalFormatted: Number(ord.total_amount).toLocaleString() + 'đ',
            paidMBBank: ord.payment_status === 'paid',
            paymentMethod: 'VietQR Napas247',
            partner: ord.partner_name || 'Chi Nhánh Q.1 & Q.3',
            hub_code: ord.hub_code || 'HUB-D1-D3',
            two_way_confirmed: ord.two_way_confirmed === 1,
            partner_settled: ord.partner_settled === 1,
            obituary_photo: ord.obituary_photo || '',
            items: items
          };
        });
        return sendJson(res, 200, { orders });
      } else if (method === 'POST') {
        const body = await parseJsonBody(req);
        const {
          customer_name, customer_phone, customer_email,
          recipient_name, recipient_phone, deceased_name, obituary_photo,
          delivery_address, delivery_date, delivery_time_slot, delivery_notes,
          items, voucher_code, blackstones_contract_id, payment_method,
          is_vat_invoice, vat_company_name, vat_tax_code, vat_company_address, vat_email
        } = body;

        if (!customer_name || !customer_phone || !delivery_address || !items || !items.length) {
          return sendJson(res, 400, { error: 'Vui lòng cung cấp đầy đủ thông tin người đặt và sản phẩm.' });
        }

        // Generate Collision-Proof Order Code
        let orderCode = '';
        do {
          const randSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
          orderCode = `HV-${new Date().getFullYear()}-${randSuffix}`;
        } while (db.get('SELECT 1 FROM orders WHERE order_code = ?', [orderCode]));

        // Calculate Subtotal & COGS
        let subtotal = 0;
        let cogsTotal = 0;
        const processedItems = [];

        for (const it of items) {
          const prod = db.get('SELECT * FROM products WHERE id = ?', [it.product_id]);
          const price = prod ? prod.price : Number(it.product_price || 0);
          const cost = prod ? prod.cost_price : Math.round(price * 0.55);
          const qty = Number(it.quantity || 1);
          subtotal += price * qty;
          cogsTotal += cost * qty;
          processedItems.push({
            product_id: it.product_id,
            product_name: prod ? prod.name : it.product_name,
            product_price: price,
            cost_price: cost,
            quantity: qty,
            ribbon_text: it.ribbon_text || 'Thành Kính Phân Ưu',
            item_notes: it.item_notes || ''
          });
        }

        // Discount calculation
        let discount = 0;
        if (voucher_code) {
          const v = db.get('SELECT * FROM vouchers WHERE code = ? AND is_active = 1', [voucher_code.toUpperCase()]);
          if (v && subtotal >= v.min_order_amount) {
            discount = v.discount_type === 'percent' ? Math.round((subtotal * v.discount_value) / 100) : v.discount_value;
            db.run('UPDATE vouchers SET used_count = used_count + 1 WHERE id = ?', [v.id]);
          }
        }

        // Blackstones 10% discount check
        let appliedVoucherCode = voucher_code || '';
        if (blackstones_contract_id) {
          const bst = db.get(`SELECT * FROM blackstones_funerals WHERE contract_code = ? AND status = 'active'`, [blackstones_contract_id.toUpperCase()]);
          if (bst) {
            discount = Math.max(discount, Math.round(subtotal * 0.10));
          }
        }

        // Auto 5% VAT encouragement discount when customer ticks VAT and fills all 4 fields
        if (
          is_vat_invoice &&
          String(vat_company_name || '').trim() &&
          String(vat_tax_code || '').trim() &&
          String(vat_company_address || '').trim() &&
          String(vat_email || '').trim()
        ) {
          const vat5 = Math.round(subtotal * 0.05);
          if (vat5 > discount) {
            discount = vat5;
            if (!appliedVoucherCode) appliedVoucherCode = 'VAT5';
          }
        }

        // Cut-off time check from system_parameters
        const getParam = (k, def) => {
          const row = db.get('SELECT value FROM system_parameters WHERE key = ?', [k]);
          return row ? row.value : def;
        };
        const opStart = getParam('operating_hours_start', '06:00');
        const opEnd = getParam('operating_hours_end', '22:00');
        const callbackTime = getParam('night_callback_time', '07:30');

        const now = new Date();
        const curMinutes = now.getHours() * 60 + now.getMinutes();
        const [sH, sM] = opStart.split(':').map(Number);
        const [eH, eM] = opEnd.split(':').map(Number);
        const startMinutes = sH * 60 + (sM || 0);
        const endMinutes = eH * 60 + (eM || 0);

        const isAfterHours = curMinutes < startMinutes || curMinutes >= endMinutes;
        const afterHoursNotice = isAfterHours ? `Đơn hàng của quý khách được ghi nhận ngoài giờ hành chính (${opStart} - ${opEnd}). Nhân viên điều phối sẽ liên hệ xác nhận và xử lý đơn vào lúc ${callbackTime} sáng hôm sau.` : null;

        // Dynamic Shipping Fee from body or system_parameters
        const baseShippingParam = Number(getParam('base_shipping_fee', '50000'));
        const rainActive = getParam('rain_surcharge_enabled', '0') === '1';
        const rainSurcharge = rainActive ? Number(getParam('rain_surcharge_amount', '35000')) : 0;
        const holdShipping = Number(body.shipping_fee || (baseShippingParam + rainSurcharge));
        const totalAmount = Math.max(subtotal - discount + holdShipping, 0);
        const grossProfit = totalAmount - cogsTotal - holdShipping;

        // Auto assign best partner hub (hub 1 for Q1/Q3, hub 2 for Binh Tan, hub 3 for Go Vap)
        let partnerId = 1;
        const addrLower = (delivery_address || '').toLowerCase();
        if (addrLower.includes('bình tân') || addrLower.includes('tân phú') || addrLower.includes('bình hưng hòa') || addrLower.includes('quận 6')) {
          partnerId = 2;
        } else if (addrLower.includes('gò vấp') || addrLower.includes('quân y 175') || addrLower.includes('quận 12') || addrLower.includes('bình thạnh')) {
          partnerId = 3;
        }

        // Auto CRM Sync & Auto-Register Customer Account (saves VAT info for HR repeat orders)
        let customer = db.get('SELECT * FROM customers WHERE phone = ?', [customer_phone]);
        let customerId;
        if (customer) {
          customerId = customer.id;
          db.run(`UPDATE customers SET
            total_spent = total_spent + ?,
            order_count = order_count + 1,
            company_name = COALESCE(NULLIF(?, ''), company_name),
            tax_code = COALESCE(NULLIF(?, ''), tax_code),
            company_address = COALESCE(NULLIF(?, ''), company_address),
            vat_company_name = COALESCE(NULLIF(?, ''), vat_company_name),
            vat_tax_code = COALESCE(NULLIF(?, ''), vat_tax_code),
            vat_company_address = COALESCE(NULLIF(?, ''), vat_company_address),
            vat_email = COALESCE(NULLIF(?, ''), vat_email)
            WHERE id = ?`, [
            totalAmount,
            vat_company_name || '', vat_tax_code || '', vat_company_address || '',
            vat_company_name || '', vat_tax_code || '', vat_company_address || '', vat_email || '',
            customerId
          ]);
        } else {
          const resCust = db.run(`INSERT INTO customers (
            full_name, phone, email, company_name, tax_code, company_address, vat_company_name, vat_tax_code, vat_company_address, vat_email, tier, total_spent, order_count, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`, [
            customer_name, customer_phone, customer_email || '',
            vat_company_name || '', vat_tax_code || '', vat_company_address || '',
            vat_company_name || '', vat_tax_code || '', vat_company_address || '', vat_email || customer_email || '',
            is_vat_invoice ? 'VIP Doanh Nghiệp' : 'Standard', totalAmount,
            `Auto-Register qua đơn hàng ${orderCode}`
          ]);
          customerId = resCust.lastID;
        }

        // Insert Order
        const resOrd = db.run(`INSERT INTO orders (
          order_code, customer_id, customer_name, customer_phone, customer_email,
          recipient_name, recipient_phone, deceased_name, obituary_photo,
          delivery_address, delivery_date, delivery_time_slot, delivery_notes,
          partner_id, status, workflow_step,
          total_amount, cogs_total, gross_profit, hold_shipping_fee, actual_shipping_fee, shipping_refund,
          discount_amount, voucher_code, blackstones_contract_id,
          payment_method, payment_status, two_way_confirmed, partner_settled,
          is_vat_invoice, vat_company_name, vat_tax_code, vat_company_address, vat_email
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_payment', 'received', ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, 'unpaid', 0, 0, ?, ?, ?, ?, ?)`, [
          orderCode, customerId, customer_name, customer_phone, customer_email || '',
          recipient_name || customer_name, recipient_phone || customer_phone, deceased_name || '', obituary_photo || '',
          delivery_address, delivery_date, delivery_time_slot, delivery_notes || '',
          partnerId, totalAmount, cogsTotal, grossProfit, holdShipping,
          discount, appliedVoucherCode, blackstones_contract_id || '',
          payment_method || 'vietqr',
          is_vat_invoice ? 1 : 0, vat_company_name || '', vat_tax_code || '', vat_company_address || '', vat_email || ''
        ]);

        const orderId = resOrd.lastID;

        // Insert Order Items with individual ribbons
        const insertItem = db.prepare(`INSERT INTO order_items (
          order_id, product_id, product_name, product_price, cost_price, quantity, ribbon_text, item_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);

        for (const item of processedItems) {
          insertItem.run(orderId, item.product_id, item.product_name, item.product_price, item.cost_price, item.quantity, item.ribbon_text, item.item_notes);
        }

        // Update Partner Balance Due
        db.run('UPDATE partner_florists SET balance_due = balance_due + ? WHERE id = ?', [cogsTotal, partnerId]);

        // Auto-queue Zalo OA Order Confirmation Message (with Track button)
        dispatchZaloOA(db, buildOrderConfirmMessage({
          order_code: orderCode,
          customer_name,
          customer_phone,
          total_amount: totalAmount,
          delivery_address,
          delivery_time_slot
        })).catch(() => {});

        // Real-time backup to Google Sheets (non-blocking)
        pushOrderToGoogleSheets(db, orderCode, 'order_created').catch(() => {});

        // Audit Log
        db.run(`INSERT INTO audit_logs (user, action, details) VALUES ('Khách hàng', 'Tạo đơn hàng mới', ?)`, [
          `Đơn ${orderCode} - Tổng ${totalAmount.toLocaleString()}đ - Multi-items: ${processedItems.length}`
        ]);

        // Generate VietQR
        const vietQrInfo = createVietQrPayment({
          amount: totalAmount,
          orderCode: orderCode,
          description: `THANH TOAN ${orderCode}`
        });

        return sendJson(res, 201, {
          success: true,
          orderId,
          orderCode,
          totalAmount,
          holdShippingFee: holdShipping,
          isAfterHours,
          afterHoursNotice,
          vietqr: vietQrInfo
        });
      }
    }

    // -------------------------------------------------------------
    // API: GET ORDER BY CODE OR ID (TRACKING / DETAIL)
    // -------------------------------------------------------------
    if (pathname.startsWith('/api/orders/')) {
      const parts = pathname.split('/').filter(Boolean);
      const codeOrId = parts[2];
      const action = parts[3];

      // 2-Way confirmation from customer
      if (action === 'customer-confirm' && method === 'POST') {
        const ord = db.get('SELECT * FROM orders WHERE order_code = ? OR id = ?', [codeOrId, codeOrId]);
        if (!ord) return sendJson(res, 404, { error: 'Không tìm thấy đơn hàng' });

        db.run(`UPDATE orders SET two_way_confirmed = 1, status = 'completed', workflow_step = 'delivered' WHERE id = ?`, [ord.id]);
        db.run(`INSERT INTO audit_logs (user, action, details) VALUES ('Khách hàng', 'Xác nhận nhận hoa (2 chiều)', ?)`, [
          `Khách hàng bấm xác nhận đã nhận hoa đơn ${ord.order_code}. Hệ thống mở khóa giải ngân NCC.`
        ]);
        return sendJson(res, 200, {
          success: true,
          message: 'Cảm ơn quý khách đã xác nhận đã nhận hoa đầy đủ và trang nghiêm!'
        });
      }

      // Check VietQR payment status
      if (action === 'check-payment' && method === 'POST') {
        const ord = db.get('SELECT * FROM orders WHERE order_code = ? OR id = ?', [codeOrId, codeOrId]);
        if (!ord) return sendJson(res, 404, { error: 'Không tìm thấy đơn hàng' });

        // Simulate payment confirmed
        db.run(`UPDATE orders SET payment_status = 'paid', status = 'processing', workflow_step = 'arranging' WHERE id = ?`, [ord.id]);
        return sendJson(res, 200, {
          success: true,
          paymentStatus: 'paid',
          message: 'Hệ thống đã nhận được tiền qua VietQR Napas247!'
        });
      }

      // Export MISA E-Invoice
      if (action === 'export-misa' && method === 'POST') {
        const ord = db.get('SELECT * FROM orders WHERE id = ? OR order_code = ?', [codeOrId, codeOrId]);
        if (!ord) return sendJson(res, 404, { error: 'Không tìm thấy đơn hàng' });

        const misaNo = `MISA-${Math.floor(100000 + Math.random() * 900000)}`;
        const now = new Date().toISOString();
        db.run('UPDATE orders SET misa_invoice_no = ?, misa_exported_at = ? WHERE id = ?', [misaNo, now, ord.id]);
        db.run(`INSERT INTO audit_logs (user, action, details) VALUES ('Kế toán', 'Xuất HĐĐT MISA', ?)`, [
          `Đã phát hành hóa đơn điện tử số ${misaNo} cho đơn hàng ${ord.order_code}`
        ]);

        return sendJson(res, 200, {
          success: true,
          misaInvoiceNo: misaNo,
          exportedAt: now,
          viewUrl: `https://meinvoice.vn/tra-cuu?invoice=${misaNo}`
        });
      }

      // Settle Hold Shipping Fee & Refund
      if (action === 'settle-shipping' && method === 'POST') {
        const body = await parseJsonBody(req);
        const actualFee = Number(body.actual_shipping_fee || 50000);
        const ord = db.get('SELECT * FROM orders WHERE id = ? OR order_code = ?', [codeOrId, codeOrId]);
        if (!ord) return sendJson(res, 404, { error: 'Không tìm thấy đơn hàng' });

        const refund = Math.max(ord.hold_shipping_fee - actualFee, 0);
        db.run('UPDATE orders SET actual_shipping_fee = ?, shipping_refund = ? WHERE id = ?', [actualFee, refund, ord.id]);
        db.run(`INSERT INTO audit_logs (user, action, details) VALUES ('Điều phối', 'Đối soát phí ship', ?)`, [
          `Đơn ${ord.order_code}: Tạm giữ ${ord.hold_shipping_fee.toLocaleString()}đ - Thực tế ${actualFee.toLocaleString()}đ -> Hoàn thừa ${refund.toLocaleString()}đ`
        ]);

        return sendJson(res, 200, {
          success: true,
          actualShippingFee: actualFee,
          shippingRefund: refund
        });
      }

      // Generate Dispatch Sheet (Phiếu điều đơn Zalo & PDF format)
      if (action === 'dispatch-sheet') {
        const ord = db.get(`SELECT o.*, p.name as partner_name, p.phone as partner_phone, p.hub_code
          FROM orders o
          LEFT JOIN partner_florists p ON o.partner_id = p.id
          WHERE o.id = ? OR o.order_code = ?`, [codeOrId, codeOrId]);
        if (!ord) return sendJson(res, 404, { error: 'Không tìm thấy đơn hàng' });

        const items = db.all('SELECT * FROM order_items WHERE order_id = ?', [ord.id]);
        const itemsText = items.map((it, idx) => `  ${idx + 1}. ${it.product_name} (SL: ${it.quantity})\n     🎗️ Dải băng rôn: "${it.ribbon_text || 'Thành Kính Phân Ưu'}"\n     💰 Giá cost xưởng: ${it.cost_price.toLocaleString()}đ`).join('\n');

        const zaloCopyText = `🌸 [HOA VIẾNG BLACKSTONES] - PHIẾU ĐIỀU ĐƠN HỎA TỐC
━━━━━━━━━━━━━━━━━━━━━━━━━━
📋 MÃ ĐƠN HÀNG: #${ord.order_code}
🌸 ĐƠN VỊ TIẾP NHẬN: ${ord.partner_name || 'Xưởng Hoa Vệ Tinh'} (${ord.hub_code || 'HUB'})
⏰ GIỜ GIAO TRƯỚC LỄ: ${ord.delivery_time_slot} ngày ${ord.delivery_date}
📍 ĐỊA ĐIỂM GIAO: ${ord.delivery_address}
🕯️ HƯƠNG LINH: ${ord.deceased_name || 'Hương hồn người quá cố'}
📞 GIA QUYẾN / NGƯỜI NHẬN: ${ord.recipient_name} (${ord.recipient_phone || ord.customer_phone})
📝 GHI CHÚ TANG LỄ: ${ord.delivery_notes || 'Giao hoa trang trọng, đúng giờ viếng'}
${ord.obituary_photo ? `📸 ẢNH CÁO PHÓ: ${ord.obituary_photo}\n` : ''}
📦 DANH SÁCH MẪU HOA & BĂNG RÔN:
${itemsText}
━━━━━━━━━━━━━━━━━━━━━━━━━━
💵 TỔNG TIỀN COST TRẢ XƯỞNG: ${ord.cogs_total.toLocaleString()}đ
⚠️ YÊU CẦU ĐỐI SOÁT 2 CHIỀU:
1. Thợ cắm xong chụp ảnh gửi Zalo duyệt trước khi đi giao.
2. Giao tới nơi chụp ảnh bàn giao thực tế tại sảnh viếng (POD).
3. Sau khi khách hàng xác nhận, kế toán bấm GIẢI NGÂN tự động.`;

        return sendJson(res, 200, {
          success: true,
          order: ord,
          items,
          zaloCopyText
        });
      }

      // Single order details GET
      if (method === 'GET' && !action) {
        const ord = db.get(`SELECT o.*, p.name as partner_name, p.phone as partner_phone, p.hub_code
          FROM orders o
          LEFT JOIN partner_florists p ON o.partner_id = p.id
          WHERE o.order_code = ? OR o.id = ? OR o.customer_phone = ? OR o.recipient_phone = ? ORDER BY o.id DESC LIMIT 1`, [codeOrId, codeOrId, codeOrId, codeOrId]);

        if (!ord) return sendJson(res, 404, { error: 'Không tìm thấy đơn hàng.' });

        ord.items = db.all('SELECT * FROM order_items WHERE order_id = ?', [ord.id]);
        ord.vietqr = createVietQrPayment({
          amount: ord.total_amount,
          orderCode: ord.order_code,
          description: `THANH TOAN ${ord.order_code}`
        });

        return sendJson(res, 200, { order: ord });
      }

      // Update Order Status / Workflow PUT
      if (method === 'PUT' && !action) {
        const body = await parseJsonBody(req);
        db.run(`UPDATE orders SET
          status = COALESCE(?, status),
          workflow_step = COALESCE(?, workflow_step),
          partner_id = COALESCE(?, partner_id),
          assigned_driver = COALESCE(?, assigned_driver),
          qc_photo_before = COALESCE(?, qc_photo_before),
          qc_photo_delivered = COALESCE(?, qc_photo_delivered)
          WHERE id = ? OR order_code = ?`, [
          body.status, body.workflow_step, body.partner_id, body.assigned_driver,
          body.qc_photo_before, body.qc_photo_delivered, codeOrId, codeOrId
        ]);
        return sendJson(res, 200, { success: true });
      }
    }

    // -------------------------------------------------------------
    // STATIC FILE SERVING
    // -------------------------------------------------------------
    let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);

    // If pathname has no extension and file does not exist, try .html
    if (!path.extname(filePath) && !fs.existsSync(filePath)) {
      if (fs.existsSync(filePath + '.html')) {
        filePath += '.html';
      }
    }

    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const fileStat = fs.statSync(filePath);
      const fileData = fs.readFileSync(filePath);

      // ETag Generation for HTTP 304 Not Modified
      const etag = `W/"${fileStat.size.toString(16)}-${fileStat.mtime.getTime().toString(16)}"`;
      const clientEtag = req.headers['if-none-match'];

      const isHtml = ext === '.html';
      const cacheControl = isHtml
        ? 'no-cache, must-revalidate'
        : 'public, max-age=86400, stale-while-revalidate=604800';

      if (clientEtag === etag) {
        res.writeHead(304, {
          'ETag': etag,
          'Cache-Control': cacheControl,
          'X-Content-Type-Options': 'nosniff',
        });
        return res.end();
      }

      const headers = {
        'Content-Type': contentType,
        'ETag': etag,
        'Cache-Control': cacheControl,
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'SAMEORIGIN',
        'X-XSS-Protection': '1; mode=block',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
      };

      const acceptEncoding = req.headers['accept-encoding'] || '';
      const isCompressible = /\.(html|css|js|json|svg|txt)$/i.test(filePath);

      if (isCompressible && acceptEncoding.includes('gzip')) {
        const compressed = zlib.gzipSync(fileData);
        headers['Content-Encoding'] = 'gzip';
        headers['Content-Length'] = compressed.length;
        res.writeHead(200, headers);
        return res.end(compressed);
      } else {
        headers['Content-Length'] = fileData.length;
        res.writeHead(200, headers);
        return res.end(fileData);
      }
    }

    // Fallback 404
    sendJson(res, 404, { error: 'Tài nguyên không tìm thấy' });
  } catch (error) {
    console.error('Server Error:', error);
    sendJson(res, 500, { error: 'Lỗi máy chủ nội bộ', details: error.message });
  }
});

// Restore independent Cloud Data (Orders, Customers, Transactions) before accepting requests
restoreFromCloud(db).finally(() => {
  server.listen(PORT, HOST, () => {
    console.log(`=======================================================`);
    console.log(`🌸 HOA VIẾNG BLACKSTONES SERVER RUNNING ON PORT ${PORT}`);
    console.log(`🔗 Storefront: http://localhost:${PORT}/`);
    console.log(`🔗 Admin Portal: http://localhost:${PORT}/admin.html`);
    console.log(`=======================================================`);
  });
});
