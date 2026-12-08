// database.js - Quản lý cơ sở dữ liệu SQLite cho Hệ thống Hoa Viếng & Blackstones
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const dbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.resolve(__dirname, 'flower_shop.db');
try {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
} catch (e) {}
const rawDb = new DatabaseSync(dbPath);

// Dual-mode DB wrapper: supports both sync and callback methods
const db = {
  raw: rawDb,
  exec: (sql) => rawDb.exec(sql),
  prepare: (sql) => rawDb.prepare(sql),
  all: (sql, params, cb) => {
    if (typeof params === 'function') { cb = params; params = []; }
    try {
      const rows = rawDb.prepare(sql).all(...(params || []));
      if (cb) cb(null, rows);
      return rows;
    } catch(err) {
      if (cb) cb(err);
      else throw err;
    }
  },
  get: (sql, params, cb) => {
    if (typeof params === 'function') { cb = params; params = []; }
    try {
      const row = rawDb.prepare(sql).get(...(params || []));
      if (cb) cb(null, row);
      return row;
    } catch(err) {
      if (cb) cb(err);
      else throw err;
    }
  },
  run: (sql, params, cb) => {
    if (typeof params === 'function') { cb = params; params = []; }
    try {
      const res = rawDb.prepare(sql).run(...(params || []));
      const context = { lastID: res.lastInsertRowid, changes: res.changes };
      if (cb) cb.call(context, null);
      return context;
    } catch(err) {
      if (cb) cb(err);
      else throw err;
    }
  }
};

// Create tables
rawDb.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    slug TEXT UNIQUE NOT NULL,
    parent_id TEXT,
    icon TEXT
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT,
    name TEXT NOT NULL,
    category_id TEXT NOT NULL,
    category_slug TEXT,
    religion TEXT DEFAULT 'all',
    style TEXT DEFAULT 'traditional',
    price INTEGER NOT NULL,
    cost_price INTEGER NOT NULL DEFAULT 0,
    original_price INTEGER,
    short_desc TEXT,
    description TEXT,
    image TEXT,
    gallery TEXT,
    stock INTEGER DEFAULT 50,
    is_featured INTEGER DEFAULT 0,
    is_bestseller INTEGER DEFAULT 0,
    rating REAL DEFAULT 5.0,
    orders_count INTEGER DEFAULT 0,
    flowers_used TEXT,
    dimensions TEXT
  );

  CREATE TABLE IF NOT EXISTS system_parameters (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    description TEXT,
    category TEXT DEFAULT 'general',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT,
    phone TEXT NOT NULL,
    demand TEXT,
    status TEXT DEFAULT 'new',
    notes TEXT,
    source TEXT DEFAULT 'chatbot',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS admin_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL,
    partner_id INTEGER,
    phone TEXT,
    email TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    phone TEXT UNIQUE NOT NULL,
    email TEXT,
    company_name TEXT,
    tax_code TEXT,
    company_address TEXT,
    tier TEXT DEFAULT 'Standard',
    total_spent INTEGER DEFAULT 0,
    order_count INTEGER DEFAULT 0,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS partner_florists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    hub_code TEXT UNIQUE NOT NULL,
    address TEXT NOT NULL,
    phone TEXT NOT NULL,
    manager_name TEXT,
    assigned_areas TEXT,
    delivery_time_est TEXT,
    is_hub INTEGER DEFAULT 1,
    tag TEXT DEFAULT 'Trọng Điểm',
    google_maps_url TEXT,
    balance_due INTEGER DEFAULT 0,
    total_settled INTEGER DEFAULT 0,
    rating REAL DEFAULT 4.9,
    active INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_code TEXT UNIQUE NOT NULL,
    customer_id INTEGER,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT,
    recipient_name TEXT NOT NULL,
    recipient_phone TEXT,
    deceased_name TEXT,
    obituary_photo TEXT,
    delivery_address TEXT NOT NULL,
    delivery_date TEXT NOT NULL,
    delivery_time_slot TEXT NOT NULL,
    delivery_notes TEXT,
    partner_id INTEGER,
    assigned_driver TEXT,
    status TEXT DEFAULT 'pending_payment',
    workflow_step TEXT DEFAULT 'received',
    total_amount INTEGER NOT NULL,
    cogs_total INTEGER DEFAULT 0,
    gross_profit INTEGER DEFAULT 0,
    hold_shipping_fee INTEGER DEFAULT 0,
    actual_shipping_fee INTEGER DEFAULT 0,
    shipping_refund INTEGER DEFAULT 0,
    discount_amount INTEGER DEFAULT 0,
    voucher_code TEXT,
    blackstones_contract_id TEXT,
    payment_method TEXT DEFAULT 'vietqr',
    payment_status TEXT DEFAULT 'unpaid',
    two_way_confirmed INTEGER DEFAULT 0,
    partner_settled INTEGER DEFAULT 0,
    is_vat_invoice INTEGER DEFAULT 0,
    vat_company_name TEXT,
    vat_tax_code TEXT,
    vat_company_address TEXT,
    vat_email TEXT,
    misa_invoice_no TEXT,
    misa_exported_at DATETIME,
    qc_photo_before TEXT,
    qc_photo_delivered TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    product_price INTEGER NOT NULL,
    cost_price INTEGER NOT NULL DEFAULT 0,
    quantity INTEGER NOT NULL DEFAULT 1,
    ribbon_text TEXT,
    item_notes TEXT
  );

  CREATE TABLE IF NOT EXISTS vouchers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    discount_type TEXT NOT NULL,
    discount_value INTEGER NOT NULL,
    min_order_amount INTEGER DEFAULT 0,
    badge TEXT DEFAULT '🟢 Đang áp dụng',
    expiry_date TEXT,
    is_active INTEGER DEFAULT 1,
    usage_limit INTEGER DEFAULT 100,
    used_count INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT NOT NULL,
    customer_title TEXT,
    avatar TEXT,
    rating INTEGER DEFAULT 5,
    comment TEXT NOT NULL,
    order_type TEXT,
    verified_buyer INTEGER DEFAULT 1,
    approved INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS articles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    category TEXT DEFAULT 'Văn hóa tang lễ',
    excerpt TEXT,
    content TEXT,
    thumbnail TEXT,
    author TEXT DEFAULT 'Ban Biên Tập Hoa Viếng',
    read_time TEXT DEFAULT '4 phút đọc',
    views INTEGER DEFAULT 1200,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS blackstones_funerals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    contract_code TEXT UNIQUE NOT NULL,
    family_representative TEXT NOT NULL,
    phone_contact TEXT NOT NULL,
    deceased_name TEXT NOT NULL,
    funeral_home TEXT NOT NULL,
    hall_name TEXT,
    visitation_start DATETIME,
    cortege_time DATETIME,
    burial_cremation_place TEXT,
    status TEXT DEFAULT 'active'
  );

  CREATE TABLE IF NOT EXISTS condolence_phrases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    audience TEXT NOT NULL,
    ribbon_text TEXT NOT NULL,
    explanation TEXT
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user TEXT DEFAULT 'Hệ Thống',
    action TEXT NOT NULL,
    details TEXT,
    ip TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS delivery_shippers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    vehicle TEXT DEFAULT 'Xe máy thùng lạnh',
    current_area TEXT,
    active_deliveries INTEGER DEFAULT 0,
    rating REAL DEFAULT 5.0,
    status TEXT DEFAULT 'available'
  );

  CREATE TABLE IF NOT EXISTS partner_settlements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    partner_id INTEGER NOT NULL,
    order_id INTEGER NOT NULL,
    order_code TEXT NOT NULL,
    amount INTEGER NOT NULL,
    status TEXT DEFAULT 'pending',
    approved_by TEXT,
    settled_at DATETIME,
    note TEXT
  );
`);

// New tables for Visual CMS, Media Library, Revisions, Proposals
rawDb.exec(`
  CREATE TABLE IF NOT EXISTS theme_settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT UNIQUE NOT NULL,
    value TEXT,
    group_name TEXT DEFAULT 'general',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS page_sections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    page TEXT NOT NULL,
    section_key TEXT NOT NULL,
    section_name TEXT NOT NULL,
    is_visible INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0,
    config TEXT,
    content TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS media_library (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_url TEXT NOT NULL,
    file_size INTEGER DEFAULT 0,
    mime_type TEXT,
    folder TEXT DEFAULT 'general',
    alt_text TEXT,
    created_by TEXT DEFAULT 'admin',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS article_revisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    article_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    content TEXT,
    excerpt TEXT,
    meta_title TEXT,
    meta_desc TEXT,
    slug TEXT,
    revised_by TEXT DEFAULT 'admin',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS product_revisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    price INTEGER,
    original_price INTEGER,
    cost_price INTEGER,
    description TEXT,
    image TEXT,
    revised_by TEXT DEFAULT 'admin',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS promotion_proposals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    proposal_type TEXT DEFAULT 'voucher',
    details TEXT,
    proposed_by TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    reviewed_by TEXT,
    review_note TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    reviewed_at DATETIME
  );
`);

// ALTER TABLE: add new columns to existing tables (safe, skip if already exists)
const alterCols = [
  "ALTER TABLE products ADD COLUMN exclusive_partner_id INTEGER",
  "ALTER TABLE products ADD COLUMN meta_title TEXT",
  "ALTER TABLE products ADD COLUMN meta_desc TEXT",
  "ALTER TABLE products ADD COLUMN slug TEXT",
  "ALTER TABLE products ADD COLUMN is_active INTEGER DEFAULT 1",
  "ALTER TABLE orders ADD COLUMN vat_status TEXT DEFAULT 'pending'",
  "ALTER TABLE articles ADD COLUMN meta_title TEXT",
  "ALTER TABLE articles ADD COLUMN meta_desc TEXT",
  "ALTER TABLE articles ADD COLUMN keywords TEXT",
  "ALTER TABLE articles ADD COLUMN status TEXT DEFAULT 'published'"
];
alterCols.forEach(sql => { try { rawDb.exec(sql); } catch(e) {} });

// Hash helper (for admin user seeds)
const crypto = require('node:crypto');
function hashPassword(pwd) {
  return crypto.createHash('sha256').update(pwd).digest('hex');
}

// Seed function
function seedInitialData() {
  const catCount = rawDb.prepare('SELECT COUNT(*) as c FROM categories').get().c;
  if (catCount === 0) {
    const insertCat = rawDb.prepare('INSERT INTO categories (id, name, description, slug, parent_id, icon) VALUES (?, ?, ?, ?, ?, ?)');
    const cats = [
      ['vong-hoa', 'Vòng Hoa Tang Lễ', 'Vòng hoa tang lễ truyền thống hình tròn, oval trang trọng', 'vong-hoa', null, 'fas fa-circle-notch'],
      ['ke-hoa', 'Kệ Hoa Viếng', 'Kệ hoa kính viếng 1 tầng, 2 tầng, 3 tầng cao cấp sang trọng', 'ke-hoa', null, 'fas fa-monument'],
      ['chau-hoa', 'Chậu Hoa Tang Lễ', 'Chậu hoa tang lễ, chậu sen trắng, chậu hoa sứ tưởng niệm bề thế trang trọng', 'chau-hoa', null, 'fas fa-seedling'],
      ['lan-ho-diep', 'Lan Hồ Điệp Tang Lễ', 'Chậu lan hồ điệp trắng, tím cao cấp bền lâu thay lời tưởng niệm', 'lan-ho-diep', null, 'fas fa-spa'],
      ['gio-trai-cay', 'Giỏ Trái Cây Viếng', 'Giỏ trái cây nhập khẩu kính viếng trang trọng kèm hoa tươi và băng rôn', 'gio-trai-cay', null, 'fas fa-apple-whole']
    ];
    cats.forEach(c => insertCat.run(...c));
  }

  const prodCount = rawDb.prepare('SELECT COUNT(*) as c FROM products').get().c;
  if (prodCount === 0) {
    const insertProd = rawDb.prepare(`INSERT INTO products (
      name, category_id, category_slug, religion, style,
      price, cost_price, original_price, short_desc, description,
      image, gallery, stock, is_featured, is_bestseller, rating, orders_count,
      flowers_used, dimensions
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

    const prods = [
      [
        'Vòng hoa cúc trắng dạng tròn tiễn biệt',
        'vong-hoa', 'vong-hoa', 'phatgiao', 'traditional',
        1200000, 650000, 1400000,
        'Thanh khiết, trang nghiêm truyền thống',
        'Vòng hoa cúc trắng kết hợp thạch thảo trắng dạng tròn truyền thống. Biểu trưng cho sự kính trọng, thanh tịnh và cầu chúc linh hồn người quá vãng sớm siêu thoát về cõi an lạc.',
        'https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=700&q=80']),
        45, 1, 1, 5.0, 175,
        'Hoa cúc trắng Đà Lạt, cúc thạch thảo, lá phụ trang trí', 'Đường kính 85cm - Cao 170cm'
      ],
      [
        'Kệ hoa lan trắng, ly vàng dạng vòng hiện đại',
        'ke-hoa', 'ke-hoa', 'all', 'modern',
        1400000, 750000, 1600000,
        'Sang trọng, tinh tế đi đám tang',
        'Thiết kế kệ hoa hiện đại kết hợp lan thái trắng và hoa ly vàng tạo nét trang trọng, ấm áp tiễn biệt người đã khuất.',
        'https://images.unsplash.com/photo-1526047932273-341f2a7631f9?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1526047932273-341f2a7631f9?auto=format&fit=crop&w=700&q=80']),
        40, 1, 1, 5.0, 156,
        'Lan thái trắng, ly vàng thơm, hoa hồng trắng, lá phụ', 'Cao 180cm - Rộng 90cm'
      ],
      [
        'Kệ Hoa Viếng 2 Tầng Lan Trắng Cao Cấp',
        'ke-hoa', 'ke-hoa', 'all', 'luxury',
        2750000, 1450000, 3200000,
        'Sang trọng, trang nghiêm',
        'Kệ hoa 2 tầng phủ đầy lan mokara và lan hồ điệp trắng nhập khẩu. Lựa chọn hàng đầu của các đoàn cơ quan, doanh nghiệp cấp cao.',
        'https://images.unsplash.com/photo-1582794543139-8ac9cb0f7b11?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1582794543139-8ac9cb0f7b11?auto=format&fit=crop&w=700&q=80']),
        30, 1, 1, 5.0, 142,
        'Lan hồ điệp trắng, lan thái trắng, cúc mẫu đơn, hoa ly', 'Cao 200cm - Rộng 100cm'
      ],
      [
        'Vòng Hoa Thánh Giá Đạo Thiên Chúa',
        'vong-hoa', 'vong-hoa', 'conggiao', 'solemn',
        1500000, 800000, 1750000,
        'Trang trọng nghi lễ Công Giáo',
        'Thiết kế hình Thánh Giá thiêng liêng bằng hoa cúc trắng kết hợp hoa hồng trắng và lan tím, biểu tượng của niềm tin phục sinh trong Chúa.',
        'https://images.unsplash.com/photo-1508615039623-a25605d2b022?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1508615039623-a25605d2b022?auto=format&fit=crop&w=700&q=80']),
        25, 1, 1, 5.0, 128,
        'Hoa cúc trắng, hồng trắng Đà Lạt, lan tím, lá trắc bách diệp', 'Cao 175cm - Rộng 80cm'
      ],
      [
        'Chậu Lan Hồ Điệp Trắng Đột Biến 9 Cành',
        'lan-ho-diep', 'lan-ho-diep', 'all', 'luxury',
        2900000, 1600000, 3400000,
        'Bền đẹp 4-6 tuần, tôn nghiêm thanh khiết',
        'Chậu 9 cành lan hồ điệp trắng hoa to, cánh dày nhập khẩu loại 1, cắm chậu sứ tráng men cao cấp, thắt nơ nhung đen viền vàng sang trọng.',
        'https://images.unsplash.com/photo-1512428559087-560fa5ceab42?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1512428559087-560fa5ceab42?auto=format&fit=crop&w=700&q=80']),
        20, 1, 1, 5.0, 98,
        '9 cành lan hồ điệp trắng A1, chậu sứ men mờ, nơ lụa nhung', 'Cao 100cm - Rộng 70cm'
      ],
      [
        'Lẵng hoa 3 tầng lan trắng cao cấp sang trọng',
        'ke-hoa', 'ke-hoa', 'all', 'luxury',
        3800000, 1950000, 4500000,
        'Bề thế, uy nghiêm cho đối tác lớn',
        'Kệ hoa 3 tầng phủ trọn vẹn hoa lan thái trắng, cúc mẫu đơn và tú cầu xanh ngọc bích, thể hiện vị thế và lòng tiếc thương vô hạn của đoàn thể.',
        'https://images.unsplash.com/photo-1533616688419-b7a585564566?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1533616688419-b7a585564566?auto=format&fit=crop&w=700&q=80']),
        15, 1, 1, 5.0, 85,
        'Lan thái trắng, cúc mẫu đơn Hà Lan, tú cầu, lan vũ nữ', 'Cao 220cm - Rộng 110cm'
      ],
      [
        'Giỏ Hoa Hồng Trắng Mix Lan Để Bàn',
        'gio-hoa', 'gio-hoa', 'all', 'modern',
        950000, 480000, 1100000,
        'Thanh lịch, thích hợp viếng gia quyến',
        'Giỏ hoa gỗ vintage cắm hoa hồng kem trắng, lan trắng và thạch thảo tím nhạt, thích hợp đặt bên bàn thờ hoặc linh cữu.',
        'https://images.unsplash.com/photo-1561181286-d3fee7d55364?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1561181286-d3fee7d55364?auto=format&fit=crop&w=700&q=80']),
        50, 1, 1, 5.0, 112,
        'Hồng trắng O’Hara, lan thái trắng, hoa baby trắng, lá bạc', 'Cao 55cm - Rộng 50cm'
      ],
      [
        'Kệ Hoa Lan Tím & Cúc Mẫu Đơn Chia Buồn',
        'ke-hoa', 'ke-hoa', 'phatgiao', 'traditional',
        1650000, 880000, 1900000,
        'Trang nhã, ý nghĩa hoài niệm sâu sắc',
        'Sự kết hợp giữa lan tím biểu tượng cho nỗi nhớ thương và cúc mẫu đơn trắng thanh tao, thể hiện lòng thành kính sâu sắc.',
        'https://images.unsplash.com/photo-1508615039623-a25605d2b022?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1508615039623-a25605d2b022?auto=format&fit=crop&w=700&q=80']),
        35, 1, 1, 5.0, 104,
        'Lan tím phalaenopsis, cúc mẫu đơn trắng, thược dược tím', 'Cao 185cm - Rộng 90cm'
      ],
      [
        'Kệ hoa viếng sen trắng thanh tao thoát tục',
        'ke-hoa', 'ke-hoa', 'phatgiao', 'traditional',
        2200000, 1150000, 2600000,
        'Sen trắng thuần khiết, hướng về cõi Phật',
        'Được kết từ những bông sen trắng tươi ngát của vùng đất Đồng Tháp Mười, kết hợp lá sen và đài sen, biểu trưng cho sự siêu sinh tịnh độ.',
        'https://images.unsplash.com/photo-1582794543139-8ac9cb0f7b11?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1582794543139-8ac9cb0f7b11?auto=format&fit=crop&w=700&q=80']),
        20, 0, 0, 4.9, 76,
        'Hoa sen trắng cao cấp, đài sen, lá sen, hoa thạch thảo', 'Cao 180cm - Rộng 95cm'
      ],
      [
        'Chậu Lan Hồ Điệp Vàng Hoàng Kim 12 Cành',
        'lan-ho-diep', 'lan-ho-diep', 'all', 'luxury',
        3600000, 1900000, 4200000,
        'Trang trọng, ấm áp, lưu giữ trường tồn',
        '12 cành lan hồ điệp vàng hoàng kim quý phái, tượng trưng cho sự tri ân công đức trọn đời và niềm tin vào sự trường tồn bất diệt.',
        'https://images.unsplash.com/photo-1512428559087-560fa5ceab42?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1512428559087-560fa5ceab42?auto=format&fit=crop&w=700&q=80']),
        15, 0, 0, 5.0, 62,
        '12 cành lan hồ điệp vàng hoàng kim, chậu gốm Bát Tràng', 'Cao 115cm - Rộng 85cm'
      ],
      [
        'Vòng hoa vạn thọ và cúc vàng truyền thống miền Nam',
        'vong-hoa', 'vong-hoa', 'phatgiao', 'traditional',
        1100000, 580000, 1300000,
        'Mộc mạc, đậm đà phong tục phương Nam',
        'Vòng hoa kết bằng hoa cúc vàng kim và vạn thọ cam, đậm chất phong tục Nam Bộ, cầu chúc sự siêu thoát thanh nhàn.',
        'https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=700&q=80']),
        40, 0, 0, 4.8, 89,
        'Cúc vàng kim, cúc vạn thọ, cúc calimero', 'Cao 170cm - Rộng 80cm'
      ],
      [
        'Kệ hoa viếng cúc mẫu đơn trắng & hồng Ecuador',
        'ke-hoa', 'ke-hoa', 'all', 'modern',
        3200000, 1700000, 3800000,
        'Hiện đại, đẳng cấp nhập khẩu',
        'Sự phối hợp giữa cúc mẫu đơn trắng Hà Lan và hoa hồng trắng Playa Blanca Ecuador mang lại vẻ đẹp quý phái, trang nhã tột bậc.',
        'https://images.unsplash.com/photo-1526047932273-341f2a7631f9?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1526047932273-341f2a7631f9?auto=format&fit=crop&w=700&q=80']),
        20, 0, 0, 5.0, 54,
        'Cúc mẫu đơn trắng, hoa hồng Ecuador Playa Blanca, baby trắng', 'Cao 195cm - Rộng 95cm'
      ],
      [
        'Chậu Lan Hồ Điệp Tím Tưởng Nhớ Tri Ân 5 Cành',
        'lan-ho-diep', 'lan-ho-diep', 'all', 'luxury',
        1800000, 950000, 2100000,
        'Tím thuỷ chung, tình cảm son sắt',
        'Chậu lan 5 cành màu tím đậm đà, cánh dày đối xứng, thay vạn lời tri ân tiễn biệt người đã có công dưỡng dục, bảo ban.',
        'https://images.unsplash.com/photo-1512428559087-560fa5ceab42?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1512428559087-560fa5ceab42?auto=format&fit=crop&w=700&q=80']),
        25, 0, 0, 4.9, 48,
        '5 cành lan hồ điệp tím loại A, chậu sứ trắng', 'Cao 90cm - Rộng 60cm'
      ],
      [
        'Giỏ hoa lan mokara vàng và cúc trắng viếng lễ',
        'gio-hoa', 'gio-hoa', 'all', 'modern',
        850000, 420000, 1000000,
        'Ấm áp, gọn gàng, tinh tế',
        'Giỏ hoa kết từ lan mokara vàng óng và cúc trắng nhỏ, vừa vặn trang trọng đặt tại bàn trà hoặc góc linh đường.',
        'https://images.unsplash.com/photo-1561181286-d3fee7d55364?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1561181286-d3fee7d55364?auto=format&fit=crop&w=700&q=80']),
        50, 0, 0, 4.8, 73,
        'Lan mokara vàng, cúc hoạ mi trắng, lá cau cảnh', 'Cao 50cm - Rộng 45cm'
      ],
      [
        'Kệ hoa viếng Công giáo biểu tượng Thánh Tâm',
        'ke-hoa', 'ke-hoa', 'conggiao', 'solemn',
        2500000, 1300000, 2900000,
        'Biểu tượng đức tin và lòng thương xót',
        'Kệ hoa 2 tầng thiết kế trang nghiêm dành riêng cho tang lễ Công Giáo, kết hợp hoa lan trắng, tú cầu trắng và dải ruy băng tím.',
        'https://images.unsplash.com/photo-1508615039623-a25605d2b022?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1508615039623-a25605d2b022?auto=format&fit=crop&w=700&q=80']),
        20, 0, 0, 5.0, 65,
        'Lan thái trắng, cúc trắng, tú cầu trắng, hoa hồng tím', 'Cao 190cm - Rộng 90cm'
      ],
      [
        'Kệ hoa kính viếng nguyên thủ & cán bộ cao cấp',
        'ke-hoa', 'ke-hoa', 'canbo', 'solemn',
        4500000, 2300000, 5200000,
        'Tông vàng tím uy nghiêm bậc nhất',
        'Kệ hoa 3 tầng kết hợp cúc vàng đại đóa, lan vàng và thạch thảo tím trang trọng, đáp ứng đầy đủ quy chuẩn tang lễ cấp cao.',
        'https://images.unsplash.com/photo-1533616688419-b7a585564566?auto=format&fit=crop&w=700&q=80',
        JSON.stringify(['https://images.unsplash.com/photo-1533616688419-b7a585564566?auto=format&fit=crop&w=700&q=80']),
        10, 0, 0, 5.0, 41,
        'Cúc vàng hoàng gia, lan mokara vàng, tú cầu tím, lan vũ nữ', 'Cao 240cm - Rộng 120cm'
      ]
    ];
    prods.forEach(p => insertProd.run(...p));
  }

  const partnerCount = rawDb.prepare('SELECT COUNT(*) as c FROM partner_florists').get().c;
  if (partnerCount === 0) {
    const insertPartner = rawDb.prepare(`INSERT INTO partner_florists (
      name, hub_code, address, phone, manager_name, assigned_areas,
      delivery_time_est, is_hub, tag, google_maps_url, balance_due, total_settled, rating, active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

    const partners = [
      [
        'Chi Nhánh Q.1 & Q.3 (Trung Tâm TP.HCM)', 'HUB-D1-D3',
        '123 Nguyễn Văn Cừ, Phường Nguyễn Cư Trinh, Quận 1, TP. Hồ Chí Minh',
        '0868 57 67 77', 'Nguyễn Thanh Tuấn',
        'Gần Chùa Vĩnh Nghiêm, Nhà Tang Lễ Lê Quý Đôn, Q.1, Q.3, Q.5, Q.10, Phú Nhuận',
        'Giao trong 30-45 phút', 1, 'Trọng Điểm',
        'https://maps.google.com/?q=123+Nguyen+Van+Cu+Quan+1+HCM', 3800000, 14200000, 4.9, 1
      ],
      [
        'Chi Nhánh Bình Tân (Gần Tang Lễ Bình Hưng Hòa)', 'HUB-BINHTAN',
        '45 Bình Long, Phường Bình Hưng Hòa A, Quận Bình Tân, TP. Hồ Chí Minh',
        '0966 789 639', 'Trần Đình Trọng',
        'Trung Tâm Tang Lễ Bình Hưng Hòa, Đài hỏa táng, Q. Bình Tân, Q. Tân Phú, Q.6, Q.11',
        'Giao trong 20-30 phút', 1, 'Trọng Điểm',
        'https://maps.google.com/?q=45+Binh+Long+Binh+Tan+HCM', 5200000, 22600000, 5.0, 1
      ],
      [
        'Chi Nhánh Gò Vấp (Gần Tang Lễ BV Quân Y 175)', 'HUB-GOVAP',
        '786 Nguyễn Kiệm, Phường 3, Quận Gò Vấp, TP. Hồ Chí Minh',
        '0868 57 67 77', 'Lê Hoàng Nam',
        'Nhà Tang Lễ Bệnh Viện Quân Y 175, Nhà Tang Lễ Bộ Quốc Phòng, Q. Gò Vấp, Bình Thạnh, Q.12',
        'Giao trong 25-35 phút', 1, 'Cấp Cứu 24/7',
        'https://maps.google.com/?q=786+Nguyen+Kiem+Go+Vap+HCM', 2900000, 16800000, 4.8, 1
      ]
    ];
    partners.forEach(p => insertPartner.run(...p));
  }

  const voucherCount = rawDb.prepare('SELECT COUNT(*) as c FROM vouchers').get().c;
  if (voucherCount === 0) {
    const insertVoucher = rawDb.prepare(`INSERT INTO vouchers (
      code, title, description, discount_type, discount_value, min_order_amount, badge, expiry_date, is_active, usage_limit, used_count
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

    const vouchers = [
      ['WELCOME10', 'Giảm 10% Cho Đơn Hàng Đầu Tiên', 'Áp dụng cho mọi khách hàng cá nhân và doanh nghiệp đặt hoa kính viếng trực tuyến hoặc qua hotline. Tặng kèm dải lụa in nội dung viếng cao cấp.', 'percent', 10, 0, '🟢 Đang áp dụng', '31/12/2026', 1, 500, 42],
      ['TRAMTUOI2M', 'Chương Trình Trăm Tuổi - Trọn Gói Kệ 2 Tầng Chỉ 2 Triệu', 'Gói tri ân đặc biệt gồm: 01 Kệ hoa kính viếng cao cấp 2 tầng + Miễn phí vận chuyển hỏa tốc nội thành + Dải lụa nhung vàng cao cấp + Chụp 2 ảnh xác nhận nghiệm thu.', 'fixed', 750000, 2000000, '🟢 Đang áp dụng', '31/12/2026', 1, 300, 89],
      ['GIAM200K', 'Voucher Trừ Trực Tiếp 200.000đ Đơn Hoa Viếng', 'Khấu trừ trực tiếp 200.000đ vào tổng hóa đơn khi đặt các mẫu hoa viếng từ 2 triệu đồng trở lên (Kệ hoa 3 tầng, Chậu lan hồ điệp).', 'fixed', 200000, 2000000, '🟢 Đang áp dụng', '30/11/2026', 1, 200, 68],
      ['B2B15', 'Chính Sách Chiết Khấu Doanh Nghiệp (B2B) Lên Đến 15%', 'Chương trình hợp tác lâu dài với cơ quan, doanh nghiệp: Chiết khấu trực tiếp trên từng đơn, miễn phí ship toàn thành phố, hỗ trợ xuất hóa đơn đỏ VAT trong ngày và công nợ 30 ngày.', 'percent', 15, 3000000, '🟢 Đang áp dụng', 'Không giới hạn', 1, 9999, 134],
      ['VULAN15', 'Đại Lễ Vu Lan Báo Hiếu - Giảm 15% Hoa Viếng', 'Chương trình tri ân đấng sinh thành mùa Vu Lan Báo Hiếu năm 2025.', 'percent', 15, 1000000, '⚪ Đã hết hạn', '30/08/2025', 0, 100, 100],
      ['XUANTY150', 'Ưu Đãi Đầu Xuân Ất Tỵ - Tặng Dải Lụa Viếng Thêu Vàng', 'Chương trình tặng dải lụa viếng nhung thêu chỉ vàng dịp đầu xuân năm 2025.', 'fixed', 150000, 1500000, '⚪ Đã hết hạn', '15/02/2025', 0, 100, 100]
    ];
    vouchers.forEach(v => insertVoucher.run(...v));
  }

  const reviewCount = rawDb.prepare('SELECT COUNT(*) as c FROM reviews').get().c;
  if (reviewCount === 0) {
    const insertReview = rawDb.prepare(`INSERT INTO reviews (
      customer_name, customer_title, avatar, rating, comment, order_type, verified_buyer, approved
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);

    const revs = [
      [
        'Nguyễn Minh Trí', 'Giám đốc Công ty Đầu tư Nam Á',
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
        5,
        'Doanh nghiệp tôi thường xuyên phải gửi hoa viếng đối tác và thân phụ mẫu của nhân viên. Dịch vụ của Hoa Viếng cực kỳ chuyên nghiệp, gửi ảnh duyệt băng rôn trước khi giao và có ảnh chụp xác nhận hoa đặt trang nghiêm tại nhà tang lễ. Hóa đơn VAT xuất rất nhanh.',
        'Kệ Hoa Viếng 2 Tầng Lan Trắng Cao Cấp', 1, 1
      ],
      [
        'Trần Thu Hương', 'Việt kiều Úc (Khách hàng từ xa)',
        'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80',
        5,
        'Ở xa nửa vòng trái đất khi nghe tin người bác ruột mất, tôi rất bối rối. May mắn được đội ngũ tư vấn tận tình qua Zalo, hỗ trợ thanh toán trực tuyến qua QR và giao hoa trước giờ khâm liệm 1 tiếng tại Chùa Vĩnh Nghiêm. Rất ấm lòng và biết ơn.',
        'Chậu Lan Hồ Điệp Trắng Đột Biến 9 Cành', 1, 1
      ],
      [
        'Lê Khắc Chung', 'Trưởng Ban Công tác Xã hội - Tập đoàn Hưng Phát',
        'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80',
        5,
        'Chúng tôi đặt 4 kệ hoa cùng lúc cho 4 phòng ban khác nhau, mỗi kệ có nội dung dải băng rôn riêng. Hệ thống xử lý rất mượt, nhân viên CSKH chủ động kiểm tra chéo với cáo phó nên không bị sai sót danh xưng người mất. Sẽ tiếp tục gắn bó lâu dài.',
        'Lẵng hoa 3 tầng lan trắng cao cấp', 1, 1
      ],
      [
        'Phạm Quỳnh Nga', 'Khách hàng cá nhân - Q. Bình Thạnh',
        'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=150&q=80',
        5,
        'Hoa rất tươi và cắm dày dặn y như mẫu trên hình. Giao hàng đúng hẹn dù lúc đó trời mưa rất to tại Bình Hưng Hòa. Thợ hoa thắt nơ và in chữ rất trang trọng, sắc nét.',
        'Vòng hoa cúc trắng dạng tròn tiễn biệt', 1, 1
      ]
    ];
    revs.forEach(r => insertReview.run(...r));
  }

  const articleCount = rawDb.prepare('SELECT COUNT(*) as c FROM articles').get().c;
  if (articleCount === 0) {
    const insertArt = rawDb.prepare(`INSERT INTO articles (
      title, slug, category, excerpt, content, thumbnail, author, read_time, views
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);

    const articles = [
      [
        'Ý nghĩa hoa lan và hoa cúc trắng trong nghi lễ tang lễ truyền thống Việt Nam',
        'y-nghia-hoa-lan-va-cuc-trang-tang-le',
        'Văn hóa tang lễ',
        'Tìm hiểu thông điệp sâu sắc đằng sau sắc trắng thanh khiết của hoa cúc và lan hồ điệp - biểu tượng của sự tôn kính, tiếc thương và nguyện cầu an lạc cho linh hồn người quá vãng.',
        `<h3>1. Sắc trắng trong nghi lễ tang ma truyền thống</h3>
<p>Từ xưa đến nay, trong phong tục tang lễ của người Việt, màu trắng luôn đại diện cho sự tinh khiết, thanh tịnh và lòng tiếc thương vô hạn. Khi một người tạ thế, hoa tươi không chỉ là vật phẩm viếng điếu mà còn là cầu nối tâm linh gửi gắm tấm lòng của người còn sống.</p>
<h3>2. Ý nghĩa của hoa cúc trắng</h3>
<p>Hoa cúc trắng tượng trưng cho sự trường tồn của tâm hồn, lòng hiếu thảo và sự tái sinh. Cánh hoa cúc xếp lớp kiên cường biểu thị cho sự che chở, thanh tẩy mọi bụi trần trước khi linh hồn bước vào cõi vĩnh hằng.</p>
<h3>3. Lan hồ điệp trắng - Sự tôn kính tột bậc</h3>
<p>Lan hồ điệp trắng với vẻ đẹp thanh tao, quý phái thường được dành để kính viếng các bậc trưởng thượng, tiền bối hoặc các nhà lãnh đạo. Sức sống bền bỉ 4-6 tuần của lan hồ điệp cũng thay cho lời khẳng định tình nghĩa và di sản của người đã khuất sẽ mãi mãi trường tồn trong tâm trí con cháu.</p>`,
        'https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=700&q=80',
        'Ban Biên Tập Hoa Viếng', '4 phút đọc', 1850
      ],
      [
        'Cách ghi dải băng viếng tang lễ trang trọng, đúng phép tắc và chuẩn mực',
        'cach-ghi-dai-bang-vieng-tang-le-chuan-muc',
        'Cẩm nang phúng viếng',
        'Hướng dẫn chi tiết cách dùng từ chuẩn mực: Thành Kính Phân Ưu, Vô Cùng Thương Tiếc hay Kính Điếu tùy theo mối quan hệ gia đình, bạn bè hay đoàn thể đối tác cơ quan.',
        `<h3>1. Nguyên tắc cốt lõi khi ghi dải băng rôn</h3>
<p>Dải băng rôn trên kệ hoa tang lễ là bộ mặt của người gửi. Một câu chữ chuẩn mực thể hiện sự hiểu biết về phong tục và sự tôn trọng sâu sắc đối với gia quyến.</p>
<h3>2. Các cụm từ thông dụng và ngữ cảnh chuẩn:</h3>
<ul>
  <li><strong>Thành Kính Phân Ưu / Thành Kính Chia Buồn:</strong> Dùng cho bạn bè, đồng nghiệp, đối tác doanh nghiệp hoặc cơ quan đoàn thể. Thể hiện sự chia sẻ chân thành nỗi đau mất mát cùng tang quyến.</li>
  <li><strong>Vô Cùng Thương Tiếc:</strong> Dùng khi người mất có vai vế thấp hơn hoặc bằng với người gửi, hoặc giữa những người có mối quan hệ thân thiết, ruột thịt.</li>
  <li><strong>Kính Điếu / Kính Viếng:</strong> Từ ngữ mang tính tôn kính, trang trọng dùng cho các bậc trưởng bối, người cao tuổi, hoặc thông điệp đại diện tập thể.</li>
  <li><strong>Nguyện Cầu Linh Hồn Sớm Về Nước Chúa:</strong> Dành riêng cho tang lễ Công Giáo hoặc Tin Lành.</li>
</ul>`,
        'https://images.unsplash.com/photo-1526047932273-341f2a7631f9?auto=format&fit=crop&w=700&q=80',
        'Chuyên gia Văn hóa Tang lễ', '5 phút đọc', 2420
      ],
      [
        'Thời điểm vàng gửi hoa tang lễ: Trước giờ khâm liệm hay sau lễ viếng?',
        'thoi-diem-vang-gui-hoa-tang-le',
        'Cẩm nang phúng viếng',
        'Gửi hoa tang lễ đúng thời điểm là quy tắc bất thành văn cực kỳ quan trọng. Tránh gửi hoa quá sớm khi chưa phát tang hoặc quá muộn sát giờ di quan.',
        `<h3>1. Tuyệt đối không gửi hoa trước giờ Khâm Liệm và Phát Tang</h3>
<p>Trước khi lễ khâm liệm hoàn tất và linh cữu được an vị, ban tang lễ chưa bố trí khu vực nhận hoa. Gửi hoa vào lúc này có thể gây vướng víu cho gia quyến trong lúc bối rối làm lễ.</p>
<h3>2. Thời điểm vàng để gửi hoa:</h3>
<p>Khoảng thời gian lý tưởng nhất là ngay <strong>sau giờ phát tang từ 1 - 2 tiếng</strong> cho đến <strong>trước giờ di quan ít nhất 3 tiếng</strong>. Đây là lúc linh cữu đã trang nghiêm, hoa viếng gửi đến sẽ được ban tổ chức sắp xếp trang trọng xung quanh linh cữu trong suốt các buổi lễ cầu nguyện và tiếp khách.</p>`,
        'https://images.unsplash.com/photo-1582794543139-8ac9cb0f7b11?auto=format&fit=crop&w=700&q=80',
        'Ban Biên Tập Hoa Viếng', '4 phút đọc', 5320
      ],
      [
        'Nghi thức viếng đám tang người theo đạo Công giáo: Những điều cần biết',
        'nghi-thuc-vieng-dam-tang-cong-giao',
        'Nghi thức tôn giáo',
        'Tìm hiểu quy chuẩn lựa chọn hoa viếng hình Thánh Giá, câu chữ dải ruy băng và phong thái trang trọng khi đến phúng viếng tang lễ người Công Giáo.',
        `<h3>1. Biểu tượng Thánh Giá và sắc màu chủ đạo</h3>
<p>Tang lễ Công Giáo mang ý nghĩa trông cậy và niềm tin vào sự Phục Sinh của Chúa Giêsu. Mẫu hoa viếng hình Thánh Giá hoặc kết hợp dải ruy băng tím trắng là sự lựa chọn chuẩn mực nhất.</p>
<h3>2. Câu chữ dải băng rôn cho tang lễ Công Giáo:</h3>
<p>Thường dùng: <em>'Cầu cho linh hồn [Tên Thánh] sớm hưởng nhan Thánh Chúa'</em> hoặc <em>'Hiệp dâng lời cầu nguyện cho linh hồn [Tên Thánh]'</em>.</p>`,
        'https://images.unsplash.com/photo-1508615039623-a25605d2b022?auto=format&fit=crop&w=700&q=80',
        'Ban Biên Tập Hoa Viếng', '6 phút đọc', 3840
      ]
    ];
    articles.forEach(a => insertArt.run(...a));
  }

  const bstCount = rawDb.prepare('SELECT COUNT(*) as c FROM blackstones_funerals').get().c;
  if (bstCount === 0) {
    const insertBst = rawDb.prepare(`INSERT INTO blackstones_funerals (
      contract_code, family_representative, phone_contact, deceased_name, funeral_home, hall_name, visitation_start, cortege_time, burial_cremation_place, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

    const contracts = [
      ['BS-2026-001', 'Trần Văn Hoàng (Trưởng Nam)', '0903112233', 'Cụ Bà Nguyễn Thị Mai (Hưởng thọ 89 tuổi)', 'Nhà Tang Lễ Lê Quý Đôn', 'Sảnh A', '2026-11-23 08:00:00', '2026-11-25 07:00:00', 'Hoa viên Nghĩa trang Phúc An Viên', 'active'],
      ['BS-2026-002', 'Lê Thị Mỹ Hạnh (Con Gái)', '0918445566', 'Cụ Ông Lê Văn Đức (Hưởng thọ 94 tuổi)', 'Chùa Vĩnh Nghiêm', 'Giảng Đường 2', '2026-11-23 14:00:00', '2026-11-26 06:00:00', 'Đài Hỏa táng Bình Hưng Hòa', 'active'],
      ['BS-TANLE-99', 'Phạm Quang Minh (Đại diện Gia đình)', '0988776655', 'Bà Trần Kim Oanh (Hưởng dương 62 tuổi)', 'Nhà Tang Lễ Bệnh Viện 175', 'Nhà tang lễ số 1', '2026-11-24 09:00:00', '2026-11-26 10:00:00', 'Công viên Tưởng niệm Thiên Đức', 'active']
    ];
    contracts.forEach(c => insertBst.run(...c));
  }

  const custCount = rawDb.prepare('SELECT COUNT(*) as c FROM customers').get().c;
  if (custCount === 0) {
    const insertCust = rawDb.prepare(`INSERT INTO customers (
      full_name, phone, email, company_name, tax_code, company_address, tier, total_spent, order_count, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

    const custs = [
      ['Công ty Cổ phần Đầu tư Nam Á', '0903123456', 'contact@nama-invest.vn', 'Công ty Cổ phần Đầu tư Nam Á', '0312456789', 'Tòa nhà Landmark 81, P.22, Q. Bình Thạnh, TP.HCM', 'VIP Doanh Nghiệp', 18500000, 7, 'Khách hàng B2B định kỳ, thanh toán chuyển khoản và yêu cầu xuất hóa đơn điện tử MISA đúng 1 hóa đơn.'],
      ['Tập đoàn Xây dựng & Địa ốc Hưng Phát', '0918765432', 'hcns@hungphatcorp.vn', 'Tập đoàn Xây dựng & Địa ốc Hưng Phát', '0309876543', 'Tầng 15, Bitexco Tower, Q.1, TP.HCM', 'VIP Doanh Nghiệp', 26400000, 9, 'Thường xuyên đặt hoa viếng đối tác và công đoàn. Yêu cầu gửi ảnh QC 2 chiều chuẩn mực.'],
      ['Trần Thu Hương', '0938107502', 'huongtran.melb@gmail.com', '', '', '', 'Thân Thiết', 5800000, 2, 'Việt kiều Úc đặt hoa viếng người thân tại TP.HCM.'],
      ['Nguyễn Đức Cường', '0977889900', 'cuongnd@techcom.vn', 'Techcom Real', '0315678901', '12 Lê Duẩn, Q.1, TP.HCM', 'Standard', 2750000, 1, 'Mới đặt lần đầu cho đối tác. Đã nhận HĐĐT MISA.']
    ];
    custs.forEach(c => insertCust.run(...c));
  }

  const orderCount = rawDb.prepare('SELECT COUNT(*) as c FROM orders').get().c;
  if (orderCount === 0) {
    const insertOrder = rawDb.prepare(`INSERT INTO orders (
      order_code, customer_id, customer_name, customer_phone, customer_email,
      recipient_name, recipient_phone, deceased_name, obituary_photo,
      delivery_address, delivery_date, delivery_time_slot, delivery_notes,
      partner_id, assigned_driver, status, workflow_step,
      total_amount, cogs_total, gross_profit, hold_shipping_fee, actual_shipping_fee, shipping_refund,
      discount_amount, voucher_code, blackstones_contract_id,
      payment_method, payment_status, two_way_confirmed, partner_settled, is_vat_invoice,
      vat_company_name, vat_tax_code, vat_company_address, vat_email,
      misa_invoice_no, misa_exported_at, qc_photo_before, qc_photo_delivered
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

    const orders = [
      [
        'HV-2026-8801', 1, 'Nguyễn Minh Trí', '0903123456', 'contact@nama-invest.vn',
        'Gia đình Cụ Bà Nguyễn Thị Mai', '0903112233', 'Cụ Bà Nguyễn Thị Mai',
        'https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=400&q=80',
        'Sảnh A - Nhà Tang Lễ Lê Quý Đôn, Q.3, TP.HCM',
        '2026-11-23', '08:00 - 10:00 (Trước lễ viếng chính)',
        'Giao hoa cẩn trọng, kính chuyển lời chia buồn từ Hội đồng Quản trị Nam Á',
        1, 'Shipper Trần Văn Nam (0908123987)', 'completed', 'delivered',
        2750000, 1450000, 1300000, 150000, 50000, 100000, 0, '', 'BS-2026-001',
        'vietqr', 'paid', 1, 1, 1,
        'Công ty Cổ phần Đầu tư Nam Á', '0312456789', 'Tòa nhà Landmark 81, P.22, Q. Bình Thạnh, TP.HCM', 'contact@nama-invest.vn',
        'MISA-778899', '2026-11-23 09:30:00',
        'https://images.unsplash.com/photo-1582794543139-8ac9cb0f7b11?auto=format&fit=crop&w=400&q=80',
        'https://images.unsplash.com/photo-1582794543139-8ac9cb0f7b11?auto=format&fit=crop&w=400&q=80'
      ],
      [
        'HV-2026-8802', 2, 'Lê Khắc Chung', '0918765432', 'hcns@hungphatcorp.vn',
        'Gia đình Cụ Ông Lê Văn Đức', '0918445566', 'Cụ Ông Lê Văn Đức',
        'https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=400&q=80',
        'Giảng Đường 2 - Chùa Vĩnh Nghiêm, 339 Nam Kỳ Khởi Nghĩa, Q.3, TP.HCM',
        '2026-11-23', '14:00 - 16:00',
        'Đơn gồm 2 kệ hoa riêng biệt cho Ban Lãnh Đạo và Ban Công Đoàn',
        1, 'Shipper Lê Văn Hùng (0912345678)', 'in_delivery', 'shipping',
        4150000, 2200000, 1950000, 150000, 60000, 90000, 0, '', 'BS-2026-002',
        'vietqr', 'paid', 0, 0, 1,
        'Tập đoàn Xây dựng & Địa ốc Hưng Phát', '0309876543', 'Tầng 15, Bitexco Tower, Q.1, TP.HCM', 'hcns@hungphatcorp.vn',
        'MISA-778900', '2026-11-23 11:15:00',
        'https://images.unsplash.com/photo-1526047932273-341f2a7631f9?auto=format&fit=crop&w=400&q=80',
        ''
      ],
      [
        'HV-2026-8803', 3, 'Trần Thu Hương', '0938107502', 'huongtran.melb@gmail.com',
        'Gia quyến Bác Hai', '0988776655', 'Bà Trần Kim Oanh',
        '',
        'Nhà Tang Lễ Bệnh Viện Quân Y 175, P.3, Q. Gò Vấp, TP.HCM',
        '2026-11-24', '09:00 - 11:00',
        'Cháu Hương ở Melbourne gửi viếng Bác gái.',
        3, 'Shipper Huỳnh Tấn Đạt (0933112244)', 'processing', 'arranging',
        2900000, 1600000, 1300000, 150000, 0, 0, 290000, 'WELCOME10', '',
        'vietqr', 'paid', 0, 0, 0,
        '', '', '', '', '', null, '', ''
      ]
    ];
    orders.forEach(o => insertOrder.run(...o));

    const insertItem = rawDb.prepare(`INSERT INTO order_items (
      order_id, product_id, product_name, product_price, cost_price, quantity, ribbon_text, item_notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);

    const items = [
      [1, 3, 'Kệ Hoa Viếng 2 Tầng Lan Trắng Cao Cấp', 2750000, 1450000, 1, 'Hội đồng Quản trị & Ban Tổng Giám đốc Công ty CP Đầu tư Nam Á - Thành Kính Phân Ưu', 'Dải ruy băng lụa đen chữ vàng kim'],
      [2, 2, 'Kệ hoa lan trắng, ly vàng dạng vòng hiện đại', 1400000, 750000, 1, 'Ban Lãnh Đạo Tập đoàn Địa ốc Hưng Phát - Vô Cùng Thương Tiếc', 'Dải ruy băng trắng chữ tím'],
      [2, 3, 'Kệ Hoa Viếng 2 Tầng Lan Trắng Cao Cấp', 2750000, 1450000, 1, 'Tập thể Cán bộ Công nhân viên Công đoàn Hưng Phát - Kính Điếu', 'Dải ruy băng nhung đen chữ vàng'],
      [3, 5, 'Chậu Lan Hồ Điệp Trắng Đột Biến 9 Cành', 2900000, 1600000, 1, 'Cháu Thu Hương (Melbourne, Úc) - Kính Dâng Hương Hồn Bác An Nghỉ Nơi Miền Cực Lạc', 'Dải lụa tím chữ trắng sang trọng']
    ];
    items.forEach(it => insertItem.run(...it));
  }

  const libCount = rawDb.prepare('SELECT COUNT(*) as c FROM condolence_phrases').get().c;
  if (libCount === 0) {
    const insertLib = rawDb.prepare('INSERT INTO condolence_phrases (category, audience, ribbon_text, explanation) VALUES (?, ?, ?, ?)');
    const phrases = [
      ['Doanh Nghiệp / Đối Tác', 'Đối tác kinh doanh', 'Ban Giám Đốc cùng Tập thể CBNV [Tên Công Ty] - Thành Kính Phân Ưu', 'Dành cho đối tác, doanh nghiệp trang trọng, lịch sự'],
      ['Doanh Nghiệp / Đối Tác', 'Thân phụ/mẫu đối tác', 'Công ty [Tên Công Ty] - Kính Viếng Hương Hồn Cụ [Tên Người Mất]', 'Trang trọng dành cho phụ mẫu đối tác qua đời'],
      ['Công Giáo / Tin Lành', 'Gia đình người Công Giáo', 'Gia Đình [Tên Người Gửi] - Nguyện Xin Chúa Đón Nhận Linh Hồn [Tên Thánh] Về Nước Trời', 'Chuẩn nghi thức đạo Thiên Chúa'],
      ['Phật Giáo / Truyền Thống', 'Người cao tuổi tạ thế', 'Gia Đình [Tên Người Gửi] - Nguyện Cầu Hương Hồn Cụ Tiêu Diêu Miền Cực Lạc', 'Chuẩn nghi thức Phật Giáo cho các cụ cao niên'],
      ['Bạn Bè / Đồng Nghiệp', 'Bạn thân thiết', 'Tập Thể Lớp [Tên Lớp] - Vô Cùng Thương Tiếc Bạn [Tên Bạn]', 'Tình cảm bạn bè thân thiết, ấm áp']
    ];
    phrases.forEach(p => insertLib.run(...p));
  }

  const logCount = rawDb.prepare('SELECT COUNT(*) as c FROM audit_logs').get().c;
  if (logCount === 0) {
    const insertLog = rawDb.prepare('INSERT INTO audit_logs (user, action, details, ip) VALUES (?, ?, ?, ?)');
    const logs = [
      ['Admin', 'Đăng nhập hệ thống quản trị', 'Admin đăng nhập từ IP 127.0.0.1', '127.0.0.1'],
      ['CSKH', 'Xác nhận đơn hàng HV-2026-8801', 'Đối soát cáo phó và duyệt in băng rôn', '127.0.0.1'],
      ['Hệ Thống', 'Xuất HĐĐT MISA tự động', 'Sinh hóa đơn MISA-778899 cho Công ty Nam Á', '127.0.0.1'],
      ['Hub Q.1', 'Tải ảnh QC trước khi giao', 'Ảnh hoàn thiện kệ hoa lan trắng 2 tầng', '127.0.0.1'],
      ['Khách Hàng', 'Xác nhận đã nhận hoa (2 chiều)', 'Khách hàng bấm xác nhận hoàn tất giao nhận', '127.0.0.1']
    ];
    logs.forEach(l => insertLog.run(...l));
  }

  const shipCount = rawDb.prepare('SELECT COUNT(*) as c FROM delivery_shippers').get().c;
  if (shipCount === 0) {
    const insertShip = rawDb.prepare('INSERT INTO delivery_shippers (name, phone, vehicle, current_area, active_deliveries, rating, status) VALUES (?, ?, ?, ?, ?, ?, ?)');
    const shippers = [
      ['Trần Văn Nam', '0908 123 987', 'Xe máy thùng lạnh chuyên dụng', 'Quận 1, Quận 3', 0, 5.0, 'available'],
      ['Lê Văn Hùng', '0912 345 678', 'Xe tải van lạnh 500kg', 'Bình Thạnh, Phú Nhuận', 1, 4.9, 'busy'],
      ['Huỳnh Tấn Đạt', '0933 112 244', 'Xe máy thùng lạnh chuyên dụng', 'Gò Vấp, Quận 12', 0, 4.8, 'available'],
      ['Nguyễn Quốc Bảo', '0977 445 566', 'Xe tải van lạnh 750kg', 'Bình Tân, Tân Phú', 0, 5.0, 'available']
    ];
    shippers.forEach(s => insertShip.run(...s));
  }

  const userCount = rawDb.prepare('SELECT COUNT(*) as c FROM admin_users').get().c;
  if (userCount === 0) {
    const insertUser = rawDb.prepare(`INSERT INTO admin_users (
      username, password, full_name, role, partner_id, phone, email
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const hash = hashPassword;
    const demoUsers = [
      ['superadmin', hash('Blackstones@2026'), 'Chủ Sở Hữu Blackstones', 'super_admin', null, '0868576777', 'owner@blackstones.vn'],
      ['ai_operator', hash('AIAdmin@2026'), 'AI Agent Operator', 'ai_operator', null, '', 'ai@blackstones.vn'],
      ['cskh', hash('CSKH@2026'), 'CSKH & Điều Phối', 'operations', null, '0868576778', 'cskh@blackstones.vn'],
      ['ketoan', hash('Ketoan@2026'), 'Kế Toán MISA', 'accountant', null, '', 'ketoan@blackstones.vn'],
      ['florist1', hash('Florist@2026'), 'Shop Hoa Hub Q.1-Q.3', 'florist', 1, '0868576779', 'hub1@blackstones.vn'],
      ['digital', hash('Digital@2026'), 'Digital Marketing Admin', 'digital_admin', null, '', 'digital@blackstones.vn']
    ];
    demoUsers.forEach(u => insertUser.run(...u));
  }

  // Seed condolence_phrases
  const phraseCount = rawDb.prepare('SELECT COUNT(*) as c FROM condolence_phrases').get().c;
  if (phraseCount === 0) {
    const insertPhrase = rawDb.prepare('INSERT INTO condolence_phrases (category, audience, ribbon_text, explanation) VALUES (?, ?, ?, ?)');
    const phrases = [
      ['Phật giáo', 'Doanh nghiệp/Cơ quan', 'Thành Kính Phân Ưu - [Tên Công Ty]', 'Dùng cho tập thể cơ quan, doanh nghiệp viếng'],
      ['Phật giáo', 'Cá nhân', 'Thành Kính Chia Buồn', 'Dùng cho bạn bè, người quen'],
      ['Phật giáo', 'Cá nhân', 'Vô Cùng Thương Tiếc', 'Dùng khi người mất ngang vai hoặc dưới'],
      ['Phật giáo', 'Doanh nghiệp', 'Kính Điếu - [Tên Đơn Vị]', 'Trang trọng cho tập thể lớn'],
      ['Phật giáo', 'Cá nhân', 'Nguyện Cầu Hương Linh Sớm Về Cõi Phật', 'Phật giáo thuần túy'],
      ['Công giáo', 'Doanh nghiệp', 'Hiệp Dâng Lời Cầu Nguyện Cho Linh Hồn [Tên Thánh]', 'Dành cho tang lễ Công Giáo'],
      ['Công giáo', 'Cá nhân', 'Cầu Cho Linh Hồn [Tên Thánh] Sớm Hưởng Nhan Thánh Chúa', 'Phổ biến nhất Công Giáo'],
      ['Công giáo', 'Cơ quan', 'Kính Phân Ưu - Cầu Nguyện Cho Linh Hồn [Tên Thánh]', 'Kết hợp lịch sự và đức tin'],
      ['Cán bộ/Nhà nước', 'Cơ quan', 'Vô Cùng Thương Tiếc - [Tên Đơn Vị]', 'Cơ quan nhà nước viếng cán bộ'],
      ['Cán bộ/Nhà nước', 'Cơ quan', 'Kính Viếng - Ban Lãnh Đạo [Tên Cơ Quan]', 'Lãnh đạo cơ quan viếng'],
      ['Truyền thống', 'Cá nhân', 'Thành Kính Phân Ưu', 'Phổ quát nhất, dùng mọi dịp'],
      ['Truyền thống', 'Doanh nghiệp', 'Thành Kính Chia Buồn - [Tên Công Ty/Phòng Ban]', 'Doanh nghiệp viếng đa tôn giáo'],
      ['Truyền thống', 'Cá nhân', 'Lòng Thành Kính Tiễn Biệt', 'Thân mật, khi biết rõ gia quyến'],
      ['Truyền thống', 'Doanh nghiệp', 'Kính Phân Ưu Cùng Tang Quyến - [Tên Tổ Chức]', 'Trang trọng đa dạng'],
      ['Tin Lành', 'Cá nhân', 'Nguyện Cầu Linh Hồn [Tên] Được Chúa Thương Xót Đón Nhận', 'Tin Lành']
    ];
    phrases.forEach(p => insertPhrase.run(...p));
  }

  // Seed system_parameters
  const paramCount = rawDb.prepare('SELECT COUNT(*) as c FROM system_parameters').get().c;
  if (paramCount === 0) {
    const insertParam = rawDb.prepare('INSERT INTO system_parameters (key, value, description, category) VALUES (?, ?, ?, ?)');
    const params = [
      ['open_hour', '06:00', 'Giờ mở cửa', 'operations'],
      ['close_hour', '22:00', 'Giờ đóng cửa', 'operations'],
      ['afterhours_callback_hour', '07:00', 'Giờ gọi lại cho đơn đặt ban đêm', 'operations'],
      ['base_shipping_fee', '30000', 'Phí ship cơ bản (đồng)', 'shipping'],
      ['rush_hour_surcharge_pct', '15', 'Phụ phí giờ cao điểm (%)', 'shipping'],
      ['weather_surcharge_enabled', '0', 'Bật/tắt phụ phí thời tiết xấu', 'shipping'],
      ['weather_surcharge_pct', '10', 'Phụ phí thời tiết xấu (%)', 'shipping'],
      ['vietqr_bank_id', 'MB', 'Mã ngân hàng VietQR', 'payment'],
      ['vietqr_account_no', '0868576777', 'Số tài khoản VietQR', 'payment'],
      ['vietqr_account_name', 'HOA VIENG BLACKSTONES', 'Tên tài khoản', 'payment'],
      ['zalo_webhook_url', '', 'URL Zalo OA Webhook', 'integration'],
      ['misa_api_key', '', 'MISA API Key', 'integration'],
      ['max_zalo_per_order', '3', 'Số tin Zalo tối đa/đơn', 'notification'],
      ['webhook_secret', 'bst_live_webhook_secret_key_2026_supersecure', 'HMAC Webhook Secret', 'security'],
      ['delivery_radius_km', '25', 'Bán kính giao hàng (km)', 'shipping'],
      ['order_timeout_hours', '24', 'Thời gian hủy đơn chưa thanh toán (giờ)', 'operations']
    ];
    params.forEach(p => insertParam.run(...p));
  }

  // Seed theme_settings
  const themeCount = rawDb.prepare('SELECT COUNT(*) as c FROM theme_settings').get().c;
  if (themeCount === 0) {
    const insertTheme = rawDb.prepare('INSERT INTO theme_settings (key, value, group_name) VALUES (?, ?, ?)');
    const themeDefaults = [
      ['primary_color', '#4A6B82', 'brand'],
      ['primary_dark', '#3B5568', 'brand'],
      ['accent_color', '#D4AF37', 'brand'],
      ['accent_light', '#F3E5AB', 'brand'],
      ['pink_soft', '#E8C5C8', 'brand'],
      ['bg_color', '#FCFBF8', 'brand'],
      ['surface_color', '#F4F6F9', 'brand'],
      ['font_family', 'Be Vietnam Pro', 'typography'],
      ['logo_text', 'HOA VIẾNG BLACKSTONES', 'brand'],
      ['tagline', 'Gửi trọn lời tưởng nhớ', 'brand'],
      ['hotline', '0868 57 67 77', 'contact'],
      ['topbar_message', 'Cam kết giao hỏa tốc 90–120 phút | Hỗ trợ xuất VAT nhanh trong 24h | Hotline hỗ trợ 24/7', 'content'],
      ['show_hotline_btn', '1', 'display'],
      ['show_zalo_btn', '1', 'display'],
      ['show_chatbot_btn', '1', 'display'],
      ['popup_delay_seconds', '30', 'display'],
      ['popup_enabled', '1', 'display'],
      ['popup_title', 'Ưu Đãi Đặc Biệt Tháng Này', 'content'],
      ['popup_desc', 'Giảm 10% cho tang lễ do Blackstones tổ chức. Áp dụng ngay hôm nay!', 'content'],
      ['hero_slide_interval', '5000', 'display']
    ];
    themeDefaults.forEach(t => insertTheme.run(...t));
  }

  // Seed page_sections
  const sectionCount = rawDb.prepare('SELECT COUNT(*) as c FROM page_sections').get().c;
  if (sectionCount === 0) {
    const insertSection = rawDb.prepare('INSERT INTO page_sections (page, section_key, section_name, is_visible, sort_order, config, content) VALUES (?, ?, ?, ?, ?, ?, ?)');
    const sections = [
      ['home', 'hero_slider', 'Hero Slider (Banner chính)', 1, 1, '{"slides":4,"interval":5000}', null],
      ['home', 'usp_badges', 'Cam Kết Dịch Vụ (4 USP)', 1, 2, '{"count":4}', null],
      ['home', 'ai_advisor', 'Trợ Lý AI Chọn Hoa', 1, 3, '{}', null],
      ['home', 'products_showcase', 'Danh Mục & Sản Phẩm Nổi Bật', 1, 4, '{"per_page":12,"tabs":true}', null],
      ['home', 'process_steps', 'Quy Trình 5 Bước', 1, 5, '{"steps":5}', null],
      ['home', 'reviews_gallery', 'Đánh Giá & Hình Ảnh Thực Tế', 1, 6, '{"show_photos":true}', null],
      ['home', 'news_camnang', 'Tin Tức & Cẩm Nang', 1, 7, '{"per_tab":3}', null]
    ];
    sections.forEach(s => insertSection.run(...s));
  }
}

seedInitialData();

module.exports = db;
