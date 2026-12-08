// cms-suite-api.js - 9-Feature Pro Suite + 2-Tier AI Chatbot Engine (Tier 1 Scripted + Tier 2 RAG/Gemini AI)
const fs = require('node:fs');
const path = require('node:path');

function initSuiteTables(db) {
  // 1. Delivery Venues (Nhà tang lễ & Chùa TP.HCM)
  db.run(`CREATE TABLE IF NOT EXISTS cms_venues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    district TEXT DEFAULT 'TP.HCM',
    shipping_fee INTEGER DEFAULT 0,
    lead_time_mins INTEGER DEFAULT 90,
    is_active INTEGER DEFAULT 1
  )`);

  // 2. Campaign Banners (Banner & Khuyến mãi theo lịch)
  db.run(`CREATE TABLE IF NOT EXISTS cms_banners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    subtitle TEXT DEFAULT '',
    badge TEXT DEFAULT '',
    desktop_image TEXT DEFAULT '/uploads/bls_flower_1.jpg',
    mobile_image TEXT DEFAULT '/uploads/bls_flower_1.jpg',
    cta_text TEXT DEFAULT 'Xem Mẫu Hoa',
    cta_link TEXT DEFAULT '/category.html',
    start_date TEXT DEFAULT '2026-01-01',
    end_date TEXT DEFAULT '2027-12-31',
    is_active INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0
  )`);

  // 3. Real Delivery Gallery (Ảnh giao hoa thực tế)
  db.run(`CREATE TABLE IF NOT EXISTS cms_delivery_gallery (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    image_url TEXT NOT NULL,
    caption TEXT NOT NULL,
    venue_name TEXT DEFAULT '',
    sku TEXT DEFAULT '',
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // 4. Chatbot Tier 1: Kịch bản & Mẫu câu có sẵn (Keyword / Intent Matching)
  db.run(`CREATE TABLE IF NOT EXISTS cms_chatbot_scripts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    intent_name TEXT NOT NULL,
    keywords TEXT NOT NULL,
    reply_text TEXT NOT NULL,
    quick_buttons TEXT DEFAULT '[]',
    priority INTEGER DEFAULT 10,
    is_active INTEGER DEFAULT 1
  )`);

  // 5. Chatbot Tier 2: Cơ sở dữ liệu đào tạo AI (Knowledge Base RAG)
  db.run(`CREATE TABLE IF NOT EXISTS cms_ai_knowledge (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    topic TEXT NOT NULL,
    category TEXT DEFAULT 'Chính sách',
    content TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // 6. Chatbot Conversation Logs
  db.run(`CREATE TABLE IF NOT EXISTS cms_chat_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_message TEXT NOT NULL,
    bot_reply TEXT NOT NULL,
    tier_used TEXT DEFAULT 'tier1_script',
    matched_source TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // 7. Revision History (Lịch sử phiên bản UX Builder & Bài viết)
  db.run(`CREATE TABLE IF NOT EXISTS cms_revisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL,
    entity_key TEXT NOT NULL,
    summary TEXT NOT NULL,
    snapshot_json TEXT NOT NULL,
    author TEXT DEFAULT 'Web Admin',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Seed Venues
  if ((db.get('SELECT COUNT(*) as c FROM cms_venues')?.c || 0) === 0) {
    const venues = [
      ['Nhà Tang Lễ Chùa Vĩnh Nghiêm', '339 Nam Kỳ Khởi Nghĩa, Quận 3, TP.HCM', 'Quận 3', 0, 60],
      ['Nhà Tang Lễ Quốc Gia Phía Nam', '5 Phạm Ngũ Lão, Quận Gò Vấp, TP.HCM', 'Gò Vấp', 0, 75],
      ['Nhà Tang Lễ Bệnh Viện Nguyễn Tri Phương', '336 Trần Phú, Quận 5, TP.HCM', 'Quận 5', 0, 70],
      ['Nhà Tang Lễ Bệnh Viện Quân Y 175', '786 Nguyễn Kiệm, Quận Gò Vấp, TP.HCM', 'Gò Vấp', 0, 75],
      ['Nhà Tang Lễ An Bình', '397 Trần Phú, Quận 5, TP.HCM', 'Quận 5', 0, 70],
      ['Nhà Tang Lễ Thành Phố (Lê Quý Đôn)', '25 Lê Quý Đôn, Quận 3, TP.HCM', 'Quận 3', 0, 60],
      ['Nhà Tang Lễ Chùa Ấn Quang', '243 Sư Vạn Hạnh, Quận 10, TP.HCM', 'Quận 10', 0, 65],
      ['Nhà Tang Lễ Bình Hưng Hòa', 'Tân Kỳ Tân Quý, Quận Bình Tân, TP.HCM', 'Bình Tân', 30000, 90]
    ];
    venues.forEach(v => db.run('INSERT INTO cms_venues (name, address, district, shipping_fee, lead_time_mins) VALUES (?, ?, ?, ?, ?)', v));
  }

  // Seed Campaign Banners
  if ((db.get('SELECT COUNT(*) as c FROM cms_banners')?.c || 0) === 0) {
    db.run(`INSERT INTO cms_banners (title, subtitle, badge, desktop_image, mobile_image, cta_text, cta_link, start_date, end_date, sort_order)
      VALUES ('Giảm 10% Cho Đơn Hoa Viếng Đầu Tiên', 'Áp dụng cho mọi khách hàng cá nhân và doanh nghiệp tại TP.HCM — Giao hỏa tốc 90 phút.', 'ƯU ĐÃI HÀNG THÁNG', '/uploads/bls_flower_1.jpg', '/uploads/bls_flower_1.jpg', 'Xem Mẫu Hoa Viếng', '/category.html', '2026-01-01', '2027-12-31', 1)`);
    db.run(`INSERT INTO cms_banners (title, subtitle, badge, desktop_image, mobile_image, cta_text, cta_link, start_date, end_date, sort_order)
      VALUES ('Chương Trình Hội Viên Trăm Tuổi & Đối Tác B2B (-20%)', 'Xuất hóa đơn VAT nhanh 24h, công nợ doanh nghiệp và thiết kế kệ hoa riêng theo nhận diện.', 'HỆ SINH THÁI BLACKSTONES', '/uploads/bls_flower_2.jpg', '/uploads/bls_flower_2.jpg', 'Xem Ưu Đãi B2B', '/uudai.html', '2026-01-01', '2027-12-31', 2)`);
  }

  // Seed Real Delivery Gallery
  if ((db.get('SELECT COUNT(*) as c FROM cms_delivery_gallery')?.c || 0) === 0) {
    const gals = [
      ['/uploads/sku_vong_hoa.jpg', 'Giao hỏa tốc 65 phút tại Nhà Tang Lễ Chùa Vĩnh Nghiêm', 'Chùa Vĩnh Nghiêm Q.3', 'VH-101'],
      ['/uploads/sku_thanh_gia.jpg', 'Vòng hoa Thánh Giá trắng tinh khôi giao Giáo xứ Tân Định', 'Giáo xứ Tân Định Q.1', 'VH-102'],
      ['/uploads/sku_lan_trang.jpg', 'Chậu Lan Hồ Điệp Trắng 9 Cành kính viếng đối tác VIP', 'Nhà Tang Lễ Quốc Gia', 'LH-401'],
      ['/uploads/sku_trai_cay.jpg', 'Giỏ trái cây nhập khẩu kính viếng dâng bàn thờ gia tiên', 'Nhà Tang Lễ Nguyễn Tri Phương', 'TC-501']
    ];
    gals.forEach(g => db.run('INSERT INTO cms_delivery_gallery (image_url, caption, venue_name, sku) VALUES (?, ?, ?, ?)', g));
  }

  // Seed Chatbot Tier 1 Scripts
  if ((db.get('SELECT COUNT(*) as c FROM cms_chatbot_scripts')?.c || 0) === 0) {
    const scripts = [
      ['Chào hỏi khách hàng', 'xin chào,chào shop,chào bạn,hello,hi,alo,chào em,chào ad', 'Dạ Hoa Viếng Blackstones xin kính chào quý khách! Em là **Trợ lý AI trực ban 24/7**. Quý khách đang cần tư vấn:\n• Chọn mẫu **Vòng hoa / Kệ hoa / Lan Hồ Điệp / Giỏ trái cây** theo ngân sách?\n• Cách ghi **dải băng rôn** chuẩn mực theo Công Giáo / Phật Giáo?\n• Hỏi **giao hỏa tốc 90 phút** hoặc **xuất hóa đơn VAT**?\nQuý khách cứ nhắn nhu cầu để em hỗ trợ ngay ạ!', '["Xem Mẫu Hoa Viếng|/category.html","Tư vấn qua Zalo|https://zalo.me/0868576777"]', 10],
      ['Hỏi thời gian giao hỏa tốc', 'giao nhanh,bao lâu,mấy phút,hỏa tốc,gấp,kịp giờ', 'Hoa Viếng Blackstones cam kết giao hỏa tốc **90–120 phút** (nội thành TP.HCM từ 60 phút) kịp trước giờ khâm liệm. Trước và sau khi giao đều chụp ảnh gửi quý khách duyệt 2 chiều ạ. Quý khách cần giao đến Nhà tang lễ nào ạ?', '["Xem mẫu hoa viếng|/category.html","Gọi Hotline 24/7|tel:0868576777"]', 10],
      ['Hỏi xuất hóa đơn VAT doanh nghiệp', 'vat,hóa đơn,công ty,doanh nghiệp,xuất đỏ,mã số thuế', 'Dạ có ạ! Hoa Viếng Blackstones hỗ trợ **xuất hóa đơn VAT điện tử hợp lệ trong 24h** cho doanh nghiệp, kèm hợp đồng chiết khấu B2B lên đến **15–20%**. Quý khách chỉ cần tích chọn "Xuất hóa đơn VAT" ngay tại trang Thanh toán ạ.', '["Xem ưu đãi B2B|/uudai.html","Đặt hoa ngay|/category.html"]', 10],
      ['Hỏi cách ghi dải băng viếng', 'băng rôn,dải băng,ghi chữ,câu viếng,kính viếng,phân ưu', 'Dạ Blackstones **miễn phí in lụa dải băng rôn** chuẩn mực theo nghi lễ:\n• Công ty/Đối tác: *"Ban Giám Đốc & Tập Thể CBNV Công Ty ... Thành Kính Phân Ưu"*\n• Thông gia/Họ hàng: *"Gia Đình Thông Gia ... Kính Viếng"*\n• Công Giáo: *"Hiệp Dâng Lời Cầu Nguyện — Thành Kính Phân Ưu"*\nQuý khách cho em biết mối quan hệ để em gợi ý chính xác nhất nhé!', '["Mở Trợ Lý Chọn Hoa|/#homeCategoryIconsSection"]', 10],
      ['Hỏi thanh toán & PayOS', 'thanh toán,chuyển khoản,qr,payos,tiền mặt,cod', 'Dạ quý khách có thể thanh toán nhanh qua **Cổng VietQR PayOS tự động 24/7** (quét mã bằng mọi app ngân hàng, tự xác nhận trong 3–5 giây) hoặc thanh toán chuyển khoản công ty ạ.', '["Tra cứu đơn hàng|/tracking.html"]', 9]
    ];
    scripts.forEach(s => db.run('INSERT INTO cms_chatbot_scripts (intent_name, keywords, reply_text, quick_buttons, priority) VALUES (?, ?, ?, ?, ?)', s));
  }

  // Ensure greeting script exists even on existing DBs
  if (!db.get("SELECT id FROM cms_chatbot_scripts WHERE intent_name = 'Chào hỏi khách hàng'")) {
    db.run('INSERT INTO cms_chatbot_scripts (intent_name, keywords, reply_text, quick_buttons, priority) VALUES (?, ?, ?, ?, ?)', [
      'Chào hỏi khách hàng', 'xin chào,chào shop,chào bạn,hello,hi,alo,chào em,chào ad',
      'Dạ Hoa Viếng Blackstones xin kính chào quý khách! Em là **Trợ lý AI trực ban 24/7**. Quý khách đang cần tư vấn:\n• Chọn mẫu **Vòng hoa / Kệ hoa / Lan Hồ Điệp / Giỏ trái cây** theo ngân sách?\n• Cách ghi **dải băng rôn** chuẩn mực theo Công Giáo / Phật Giáo?\n• Hỏi **giao hỏa tốc 90 phút** hoặc **xuất hóa đơn VAT**?\nQuý khách cứ nhắn nhu cầu để em hỗ trợ ngay ạ!',
      '["Xem Mẫu Hoa Viếng|/category.html","Tư vấn qua Zalo|https://zalo.me/0868576777"]', 10
    ]);
  }

  // Seed Chatbot Tier 2 AI Knowledge Base
  if ((db.get('SELECT COUNT(*) as c FROM cms_ai_knowledge')?.c || 0) === 0) {
    const kb = [
      ['Giới thiệu & Cam kết Hoa Viếng Blackstones', 'Thương hiệu', 'Hoa Viếng Blackstones (thuộc hệ sinh thái tang lễ Blackstones) chuyên cung cấp Vòng Hoa Tang Lễ, Kệ Hoa 2-3 Tầng, Chậu Hoa Để Bàn, Lan Hồ Điệp Đà Lạt loại 1 và Giỏ Trái Cây Nhập Khẩu tại TP.HCM. Hotline trực ban 24/7: 0868 57 67 77. Địa chỉ showroom: 123 Nguyễn Văn Cừ, Q.1, TP.HCM.'],
      ['Quy chuẩn hoa theo Tôn giáo & Độ tuổi', 'Nghi thức', 'Tang lễ Phật Giáo ưu tiên hoa cúc trắng, hoa sen trắng, lan trắng/vàng. Tang lễ Công Giáo ưu tiên vòng hoa hình Thánh Giá trắng hoặc phối tím hoài niệm. Người mất trẻ tuổi nên chọn hoa màu trắng thuần khiết; người cao tuổi thượng thọ có thể phối thêm sắc vàng ấm áp hoặc tím trang nghiêm.'],
      ['Chính sách giá, miễn phí giao hàng & ưu đãi', 'Giá & Ưu đãi', 'Giá vòng hoa từ 1.200.000đ, kệ hoa 2-3 tầng từ 2.450.000đ đến 4.950.000đ, chậu lan hồ điệp từ 1.850.000đ, giỏ trái cây từ 1.250.000đ. Miễn phí thiệp & băng rôn in lụa. Giảm 10% cho đơn đầu tiên hoặc khách có hợp đồng tang lễ Blackstones, giảm đến 20% cho doanh nghiệp B2B.']
    ];
    kb.forEach(k => db.run('INSERT INTO cms_ai_knowledge (topic, category, content) VALUES (?, ?, ?)', k));
  }

  // Seed default robots.txt & operating mode settings
  const defExtra = {
    robots_txt: "User-agent: *\nAllow: /\nDisallow: /web-admin.html\nDisallow: /admin.html\nDisallow: /login.html\nSitemap: https://hoavieng.blackstones.vn/sitemap.xml",
    operating_mode: JSON.stringify({
      night_shift: false,
      weather_alert: false,
      holiday_mode: false,
      banner_text: '',
      lead_time_text: '90–120 phút'
    }),
    chatbot_config: JSON.stringify({
      tier1_enabled: true,
      tier2_enabled: true,
      gemini_api_key: '',
      gemini_model: 'gemini-2.5-flash',
      system_persona: 'Bạn là Chuyên viên Tư vấn Hoa Viếng Blackstones (trực ban 24/7 tại TP.HCM). Luôn trả lời với giọng điệu trang trọng, đồng cảm, ngắn gọn (3-5 câu), chính xác theo dữ liệu sản phẩm và chính sách được cung cấp.'
    })
  };
  for (const [k, v] of Object.entries(defExtra)) {
    if (!db.get('SELECT key FROM cms_settings WHERE key = ?', [k])) {
      db.run('INSERT INTO cms_settings (key, value) VALUES (?, ?)', [k, v]);
    }
  }
}

// =========================================================================
// 2-TIER AI CHATBOT ENGINE (TIER 1 SCRIPTED -> TIER 2 GEMINI AI / SMART RAG)
// =========================================================================
function normalizeVnText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

async function runTwoTierChatbot(db, userMessage) {
  const msg = String(userMessage || '').trim();
  const msgLower = msg.toLowerCase();
  const msgNorm = normalizeVnText(msg);
  const cfgRow = db.get("SELECT value FROM cms_settings WHERE key = 'chatbot_config'");
  let cfg = { tier1_enabled: true, tier2_enabled: true, gemini_api_key: '', gemini_model: 'gemini-2.5-flash', system_persona: '' };
  try { cfg = { ...cfg, ...JSON.parse(cfgRow?.value || '{}') }; } catch (e) {}

  // --- TIER 1: CHECK SCRIPTED INTENTS / KEYWORDS (ACCENT + NON-ACCENT MATCHING) ---
  if (cfg.tier1_enabled) {
    const scripts = db.all('SELECT * FROM cms_chatbot_scripts WHERE is_active = 1 ORDER BY priority DESC, id ASC');
    let bestScript = null;
    let bestScore = 0;
    for (const sc of scripts) {
      const kws = String(sc.keywords || '').split(',').map(k => k.trim()).filter(Boolean);
      let hits = 0;
      for (const kw of kws) {
        const kwLower = kw.toLowerCase();
        const kwNorm = normalizeVnText(kw);
        if (!kwNorm) continue;
        if (msgLower.includes(kwLower)) {
          hits += kwLower.length >= 5 ? 3 : 2;
        } else if (msgNorm.includes(kwNorm)) {
          hits += kwNorm.length >= 5 ? 2 : 1;
        }
      }
      if (hits > bestScore) {
        bestScore = hits;
        bestScript = sc;
      }
    }
    if (bestScript && bestScore >= 1) {
      let buttons = [];
      try { buttons = JSON.parse(bestScript.quick_buttons || '[]'); } catch (e) {}
      db.run('INSERT INTO cms_chat_logs (user_message, bot_reply, tier_used, matched_source) VALUES (?, ?, ?, ?)', [
        msg, bestScript.reply_text, 'tier1_script', bestScript.intent_name
      ]);
      return {
        reply: bestScript.reply_text,
        tier: 'tier1_script',
        tierLabel: 'Cấp 1 • Kịch bản mẫu',
        source: bestScript.intent_name,
        buttons
      };
    }
  }

  // --- TIER 2: AI KNOWLEDGE BASE (GEMINI API LIVE OR SMART LOCAL RAG) ---
  const kbRows = db.all('SELECT topic, category, content FROM cms_ai_knowledge WHERE is_active = 1');
  const allProds = db.all('SELECT id, sku, name, category_id, price, religion, short_desc, is_bestseller, orders_count FROM products WHERE is_active = 1 ORDER BY is_bestseller DESC, orders_count DESC');
  const topProds = allProds.slice(0, 12);
  const venues = db.all('SELECT name, address, district, shipping_fee, lead_time_mins FROM cms_venues WHERE is_active = 1');

  const apiKey = (cfg.gemini_api_key || process.env.GEMINI_API_KEY || '').trim();
  if (cfg.tier2_enabled && apiKey) {
    try {
      const kbContext = [
        '=== CƠ SỞ TRI THỨC ĐÀO TẠO ===',
        ...kbRows.map(k => `[${k.category}] ${k.topic}: ${k.content}`),
        '=== DANH MỤC SẢN PHẨM NỔI BẬT ===',
        ...topProds.map(p => `- ${p.sku}: ${p.name} (${Number(p.price).toLocaleString()}đ, ${p.category_id}, ${p.religion}) — ${p.short_desc}`),
        '=== NHÀ TANG LỄ HỖ TRỢ GIAO NHANH ===',
        ...venues.map(v => `- ${v.name} (${v.district}, giao ~${v.lead_time_mins} phút)`)
      ].join('\n');

      const prompt = `${cfg.system_persona || 'Bạn là chuyên viên tư vấn Hoa Viếng Blackstones.'}\n\nChỉ trả lời dựa trên dữ liệu sau:\n${kbContext}\n\nCâu hỏi của khách hàng: "${msg}"\nTrả lời bằng tiếng Việt trang trọng, rõ ràng, có gợi ý mẫu hoa/giá phù hợp nếu khách hỏi mua:`;

      const model = cfg.gemini_model || 'gemini-2.5-flash';
      const gRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      });
      const gJson = await gRes.json();
      const aiText = gJson?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (aiText) {
        db.run('INSERT INTO cms_chat_logs (user_message, bot_reply, tier_used, matched_source) VALUES (?, ?, ?, ?)', [
          msg, aiText.trim(), 'tier2_gemini_ai', `Gemini (${model})`
        ]);
        return {
          reply: aiText.trim(),
          tier: 'tier2_gemini_ai',
          tierLabel: 'Cấp 2 • Gemini AI',
          source: `Gemini (${model}) + Knowledge Base`,
          buttons: ['Xem Mẫu Hoa|/category.html', 'Gọi Hotline 24/7|tel:0868576777']
        };
      }
    } catch (e) {}
  }

  // Smart Local RAG Engine (Multi-domain: Venues + Overseas/QC + Knowledge Base + All-40-SKU Filter by Category/Religion/Budget)
  const STOPWORDS = new Set([
    'hoa', 'vieng', 'cho', 'cua', 'co', 'khong', 'la', 'duoc', 'toi', 'minh', 'muon', 'dat',
    'shop', 'em', 'anh', 'chi', 'nao', 'nhu', 'the', 'gi', 'mot', 'cac', 'nhung', 'nguoi',
    'mat', 'dam', 'tang', 'mau', 'thi', 'nen', 'chon', 'phu', 'hop', 'hay', 'de', 've', 'khi',
    'truoc', 'sau', 'khoang', 'tam', 'ngan', 'sach', 'trieu', 'voi', 'va', 'tu', 'den', 'tai',
    'ban', 'gui', 'toi', 'can', 'giup', 'hoi', 'xem', 'tim', 'biet', 'bao', 'nhieu'
  ]);
  const tokens = msgNorm.split(/[\s,?.!;:()\-/]+/).filter(w => w.length >= 2 && !STOPWORDS.has(w));

  // 1. Parse budget (e.g., "1 trieu 5", "1.5tr", "3 trieu", "2tr5", "1500k")
  let budgetVnd = null;
  const mTrDec = msgNorm.match(/(\d+)\s*(?:trieu|tr)\s*(\d)?/);
  const mFloatTr = msgNorm.match(/(\d+[.,]\d+)\s*(?:trieu|tr)/);
  const mK = msgNorm.match(/(\d{3,4})\s*k\b/);
  if (mFloatTr) {
    budgetVnd = Math.round(parseFloat(mFloatTr[1].replace(',', '.')) * 1000000);
  } else if (mTrDec) {
    const whole = parseInt(mTrDec[1], 10);
    const dec = mTrDec[2] ? parseInt(mTrDec[2], 10) * 100000 : 0;
    budgetVnd = whole * 1000000 + dec;
  } else if (mK) {
    budgetVnd = parseInt(mK[1], 10) * 1000;
  }
  const budgetMode = /duoi|toi da|khong qua/.test(msgNorm) ? 'under' : (/tren|tu .+ tro len/.test(msgNorm) ? 'over' : 'around');

  // 2. Detect Category, Religion, Etiquette, Venues, Showroom, Overseas/QC
  let detectedCat = null;
  if (/trai cay|hoa qua|gio qua/.test(msgNorm)) detectedCat = 'gio-trai-cay';
  else if (/lan ho diep|chau lan|ho diep/.test(msgNorm)) detectedCat = 'lan-ho-diep';
  else if (/thanh gia|vong hoa/.test(msgNorm)) detectedCat = 'vong-hoa';
  else if (/ke hoa|ke 2 tang|ke 3 tang|ke vieng/.test(msgNorm)) detectedCat = 'ke-hoa';
  else if (/chau hoa|de ban|ban tho/.test(msgNorm)) detectedCat = 'chau-hoa';

  let detectedReligion = null;
  if (/cong giao|thanh gia|thien chua|nha tho|giao xu/.test(msgNorm)) detectedReligion = 'cong-giao';
  else if (/phat giao|nha chua|hoa sen/.test(msgNorm)) detectedReligion = 'phat-giao';

  const asksEtiquette = /thuong tho|lon tuoi|cao tuoi|nguoi gia|tre tuoi|mau vang|mau trang|mau tim|ton giao|cong giao|phat giao|nghi thuc|y nghia/.test(msgNorm);
  const asksShowroom = /showroom|dia chi|o dau|cua hang|chi nhanh|lien he/.test(msgNorm);
  const asksOverseasOrQc = /nuoc ngoai|viet kieu|o my|o uc|o canada|o nhat|o han|tu xa|chup hinh|chup anh|gui anh|duyet anh|kiem tra truoc/.test(msgNorm);

  // Match funeral venues from cms_venues
  const matchedVenues = venues.filter(v => {
    const vn = normalizeVnText(v.name);
    const core = vn.replace(/^nha tang le\s+/, '').replace(/^benh vien\s+/, '').replace(/^chua\s+/, '').trim();
    return (core.length >= 4 && msgNorm.includes(core)) || msgNorm.includes(vn);
  });

  // Match Knowledge Base entries using meaningful tokens + bigrams
  let matchedKb = null, kbScore = 0;
  for (const k of kbRows) {
    const hay = normalizeVnText(k.topic + ' ' + k.category + ' ' + k.content);
    let sc = 0;
    for (const w of tokens) {
      if (hay.includes(w)) sc += w.length >= 4 ? 2 : 1;
    }
    if (asksEtiquette && /ton giao|do tuoi|nghi thuc/.test(hay)) sc += 5;
    if (asksShowroom && /showroom|dia chi|thuong hieu/.test(hay)) sc += 4;
    if (sc > kbScore) { kbScore = sc; matchedKb = k; }
  }

  // Filter products across ALL 40 SKUs ONLY when product-intent exists
  const asksProduct = Boolean(detectedCat || budgetVnd || /dat hoa|mua hoa|goi y|mau nao|sang trong|doi tac|vong hoa|ke hoa|chau hoa|trai cay|lan ho diep|thanh gia/.test(msgNorm));
  let matchedProds = [];
  if (asksProduct) {
    let pool = allProds.slice();
    if (detectedCat) {
      const byCat = pool.filter(p => p.category_id === detectedCat);
      if (byCat.length) pool = byCat;
    }
    if (detectedReligion === 'cong-giao') {
      const byRel = pool.filter(p => /cong giao|thanh gia/i.test(normalizeVnText(p.name + ' ' + p.religion + ' ' + p.short_desc)));
      if (byRel.length) pool = byRel;
    } else if (detectedReligion === 'phat-giao') {
      const byRel = pool.filter(p => /phat giao|sen|cuc/i.test(normalizeVnText(p.name + ' ' + p.religion + ' ' + p.short_desc)));
      if (byRel.length) pool = byRel;
    }
    if (budgetVnd) {
      if (budgetMode === 'under') {
        const under = pool.filter(p => Number(p.price) <= budgetVnd);
        if (under.length) pool = under;
      } else if (budgetMode === 'over') {
        const over = pool.filter(p => Number(p.price) >= budgetVnd);
        if (over.length) pool = over;
      }
      pool.sort((a, b) => Math.abs(Number(a.price) - budgetVnd) - Math.abs(Number(b.price) - budgetVnd));
    } else if (/sang trong|vip|cao cap|doi tac/.test(msgNorm)) {
      pool.sort((a, b) => Number(b.price) - Number(a.price));
    }
    matchedProds = pool.slice(0, 3);
  }

  // Build tailored custom reply from matched domains
  const sections = [];
  const sources = [];
  const buttons = [];

  if (matchedVenues.length > 0 || asksShowroom) {
    sources.push(matchedVenues.length ? 'Nhà Tang Lễ TP.HCM' : 'Thông tin Showroom');
    if (matchedVenues.length > 0) {
      const vLines = matchedVenues.map(v => {
        const shipTxt = Number(v.shipping_fee) === 0 ? 'Miễn phí giao hàng' : `Phí ship ${Number(v.shipping_fee).toLocaleString()}đ`;
        return `• **${v.name}** (${v.address}): Giao hỏa tốc **~${v.lead_time_mins} phút** (${shipTxt}).`;
      }).join('\n');
      sections.push(`Dạ Hoa Viếng Blackstones **có hỗ trợ giao tận nơi** tới địa điểm quý khách hỏi:\n${vLines}`);
    }
    if (asksShowroom) {
      sections.push(`📍 **Showroom Blackstones:** 123 Nguyễn Văn Cừ, Quận 1, TP.HCM — Trực ban 24/7 qua Hotline/Zalo **0868 57 67 77**.`);
    }
    buttons.push('Xem Showroom|/showroom.html');
  }

  if (asksOverseasOrQc) {
    sources.push('Quy trình QC & Khách ở xa');
    sections.push(`Dạ **hoàn toàn được ạ**! Rất nhiều quý khách Việt kiều (Mỹ, Úc, Canada...) tin tưởng đặt hoa về TP.HCM tại Blackstones:\n• **Chụp ảnh duyệt 2 chiều qua Zalo/WhatsApp**: Gửi ảnh hoa & dải băng rôn **trước khi xuất xưởng** để quý khách duyệt, sau đó gửi tiếp **ảnh đặt tại linh đường** ngay khi giao xong.\n• Thanh toán linh hoạt qua chuyển khoản/PayOS VietQR hoặc nhờ người thân thanh toán.`);
    buttons.push('Chat Zalo Gửi Ảnh QC|https://zalo.me/0868576777');
  }

  if (asksEtiquette || (matchedKb && kbScore >= 3 && !asksOverseasOrQc && matchedVenues.length === 0)) {
    const kbUse = asksEtiquette
      ? (kbRows.find(k => /ton giao|do tuoi|nghi thuc/i.test(normalizeVnText(k.topic + ' ' + k.category))) || matchedKb)
      : matchedKb;
    if (kbUse) {
      sources.push(`Tri thức: ${kbUse.topic}`);
      sections.push(`Dạ về **${kbUse.topic}**: ${kbUse.content}`);
    }
  }

  if (matchedProds.length > 0) {
    const filterDesc = [
      detectedCat === 'gio-trai-cay' ? 'Giỏ Trái Cây' : detectedCat === 'lan-ho-diep' ? 'Lan Hồ Điệp' : detectedCat === 'vong-hoa' ? 'Vòng Hoa' : detectedCat === 'ke-hoa' ? 'Kệ Hoa' : detectedCat === 'chau-hoa' ? 'Chậu Hoa' : '',
      detectedReligion === 'cong-giao' ? 'Công Giáo' : detectedReligion === 'phat-giao' ? 'Phật Giáo' : '',
      budgetVnd ? `tầm giá ~${budgetVnd.toLocaleString()}đ` : ''
    ].filter(Boolean).join(' • ');
    sources.push(`SKU thực tế${filterDesc ? ' (' + filterDesc + ')' : ''}`);
    sections.push(
      `Gợi ý **${matchedProds.length} mẫu phù hợp nhất**${filterDesc ? ' (' + filterDesc + ')' : ''} đang có sẵn hoa tươi hôm nay:\n` +
      matchedProds.map(p => `• **${p.name}** (${p.sku}): **${Number(p.price).toLocaleString()}đ**`).join('\n')
    );
    if (detectedCat) buttons.push(`Xem thêm danh mục|/category.html?cat=${detectedCat}`);
  }

  let reply = '';
  let source = sources.length ? `AI RAG • ${sources.join(' + ')}` : 'AI Tri thức nội bộ (RAG)';
  if (sections.length > 0) {
    reply = sections.join('\n\n') + `\n\nQuý khách cần em giữ mẫu, tư vấn câu chữ dải băng hay giao gấp, cứ nhắn tiếp hoặc gọi Hotline 24/7 **0868 57 67 77** ạ.`;
  } else {
    reply = `Dạ cảm ơn quý khách đã nhắn tin cho **Hoa Viếng Blackstones**. Em đã ghi nhận câu hỏi *"${msg}"*. Hiện shop có đầy đủ 40+ mẫu Vòng Hoa, Kệ Hoa 2–3 Tầng, Lan Hồ Điệp và Giỏ Trái Cây giao hỏa tốc 90–120 phút toàn TP.HCM (chụp ảnh duyệt 2 chiều). Quý khách có thể bấm xem danh mục bên dưới hoặc gọi trực ban 24/7 **0868 57 67 77** để được chuyên viên hỗ trợ ngay ạ.`;
  }

  if (!buttons.length) buttons.push('Xem Danh Mục Hoa|/category.html');
  buttons.push('Gọi Hotline 24/7|tel:0868576777');

  db.run('INSERT INTO cms_chat_logs (user_message, bot_reply, tier_used, matched_source) VALUES (?, ?, ?, ?)', [
    msg, reply, 'tier2_rag', source
  ]);
  return {
    reply,
    tier: 'tier2_rag',
    tierLabel: 'Cấp 2 • AI Tri thức (RAG)',
    source,
    buttons
  };
}

async function handleSuiteRoutes({ req, res, pathname, method, urlObj, db, sendJson, parseJsonBody }) {
  // -------------------------------------------------------------
  // LIVE 2-TIER CHATBOT PUBLIC ENDPOINT (/api/chatbot/ask)
  // -------------------------------------------------------------
  if (pathname === '/api/chatbot/ask' && method === 'POST') {
    const b = await parseJsonBody(req);
    const result = await runTwoTierChatbot(db, b.message || '');
    return sendJson(res, 200, { success: true, ...result }, req);
  }

  // -------------------------------------------------------------
  // 1. CHATBOT 2-TIER ADMIN APIs
  // -------------------------------------------------------------
  if (pathname === '/api/cms/chatbot/scripts') {
    if (method === 'GET') return sendJson(res, 200, { success: true, scripts: db.all('SELECT * FROM cms_chatbot_scripts ORDER BY priority DESC, id DESC') }, req);
    if (method === 'POST') {
      const b = await parseJsonBody(req);
      db.run('INSERT INTO cms_chatbot_scripts (intent_name, keywords, reply_text, quick_buttons, priority, is_active) VALUES (?, ?, ?, ?, ?, 1)', [
        b.intent_name || 'Kịch bản mới', b.keywords || '', b.reply_text || '', b.quick_buttons || '[]', Number(b.priority || 10)
      ]);
      return sendJson(res, 201, { success: true }, req);
    }
  }
  if (pathname.startsWith('/api/cms/chatbot/scripts/')) {
    const id = pathname.split('/').pop();
    if (method === 'PUT') {
      const b = await parseJsonBody(req);
      db.run('UPDATE cms_chatbot_scripts SET intent_name=?, keywords=?, reply_text=?, priority=?, is_active=? WHERE id=?', [
        b.intent_name, b.keywords, b.reply_text, Number(b.priority || 10), b.is_active ? 1 : 0, id
      ]);
      return sendJson(res, 200, { success: true }, req);
    }
    if (method === 'DELETE') {
      db.run('DELETE FROM cms_chatbot_scripts WHERE id = ?', [id]);
      return sendJson(res, 200, { success: true }, req);
    }
  }

  if (pathname === '/api/cms/chatbot/knowledge') {
    if (method === 'GET') return sendJson(res, 200, { success: true, knowledge: db.all('SELECT * FROM cms_ai_knowledge ORDER BY id DESC') }, req);
    if (method === 'POST') {
      const b = await parseJsonBody(req);
      db.run('INSERT INTO cms_ai_knowledge (topic, category, content, is_active) VALUES (?, ?, ?, 1)', [
        b.topic || 'Tri thức mới', b.category || 'Chính sách', b.content || ''
      ]);
      return sendJson(res, 201, { success: true }, req);
    }
  }
  if (pathname.startsWith('/api/cms/chatbot/knowledge/') && method === 'DELETE') {
    db.run('DELETE FROM cms_ai_knowledge WHERE id = ?', [pathname.split('/').pop()]);
    return sendJson(res, 200, { success: true }, req);
  }

  if (pathname === '/api/cms/chatbot/logs' && method === 'GET') {
    return sendJson(res, 200, { success: true, logs: db.all('SELECT * FROM cms_chat_logs ORDER BY id DESC LIMIT 40') }, req);
  }

  // -------------------------------------------------------------
  // 2. CONDOLENCE RIBBONS CMS (MẪU CÂU CHỮ DẢI BĂNG)
  // -------------------------------------------------------------
  if (pathname === '/api/cms/ribbons') {
    if (method === 'GET') return sendJson(res, 200, { success: true, ribbons: db.all('SELECT * FROM condolence_phrases ORDER BY id DESC') }, req);
    if (method === 'POST') {
      const b = await parseJsonBody(req);
      db.run('INSERT INTO condolence_phrases (category, ribbon_text, audience) VALUES (?, ?, ?)', [
        b.category || 'Doanh nghiệp / Đối tác', b.phrase || b.ribbon_text || '', b.religion || 'Trang trọng chung'
      ]);
      return sendJson(res, 201, { success: true }, req);
    }
  }
  if (pathname.startsWith('/api/cms/ribbons/') && method === 'DELETE') {
    db.run('DELETE FROM condolence_phrases WHERE id = ?', [pathname.split('/').pop()]);
    return sendJson(res, 200, { success: true }, req);
  }

  // -------------------------------------------------------------
  // 3. DELIVERY VENUES CMS (NHÀ TANG LỄ & CHÙA TP.HCM)
  // -------------------------------------------------------------
  if (pathname === '/api/cms/venues') {
    if (method === 'GET') return sendJson(res, 200, { success: true, venues: db.all('SELECT * FROM cms_venues ORDER BY id ASC') }, req);
    if (method === 'POST') {
      const b = await parseJsonBody(req);
      db.run('INSERT INTO cms_venues (name, address, district, shipping_fee, lead_time_mins, is_active) VALUES (?, ?, ?, ?, ?, 1)', [
        b.name || 'Nhà tang lễ mới', b.address || '', b.district || 'TP.HCM', Number(b.shipping_fee || 0), Number(b.lead_time_mins || 90)
      ]);
      return sendJson(res, 201, { success: true }, req);
    }
  }
  if (pathname.startsWith('/api/cms/venues/') && method === 'DELETE') {
    db.run('DELETE FROM cms_venues WHERE id = ?', [pathname.split('/').pop()]);
    return sendJson(res, 200, { success: true }, req);
  }

  // -------------------------------------------------------------
  // 4. CAMPAIGN BANNERS SCHEDULER
  // -------------------------------------------------------------
  if (pathname === '/api/cms/banners') {
    if (method === 'GET') return sendJson(res, 200, { success: true, banners: db.all('SELECT * FROM cms_banners ORDER BY sort_order ASC, id DESC') }, req);
    if (method === 'POST') {
      const b = await parseJsonBody(req);
      db.run('INSERT INTO cms_banners (title, subtitle, badge, desktop_image, mobile_image, cta_text, cta_link, start_date, end_date, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)', [
        b.title || 'Banner chiến dịch mới', b.subtitle || '', b.badge || 'ƯU ĐÃI', b.desktop_image || '/uploads/bls_flower_1.jpg',
        b.mobile_image || b.desktop_image || '/uploads/bls_flower_1.jpg', b.cta_text || 'Xem Ngay', b.cta_link || '/category.html',
        b.start_date || '2026-01-01', b.end_date || '2027-12-31'
      ]);
      return sendJson(res, 201, { success: true }, req);
    }
  }
  if (pathname.startsWith('/api/cms/banners/')) {
    const id = pathname.split('/').pop();
    if (method === 'PUT') {
      const b = await parseJsonBody(req);
      db.run('UPDATE cms_banners SET is_active = ? WHERE id = ?', [b.is_active ? 1 : 0, id]);
      return sendJson(res, 200, { success: true }, req);
    }
    if (method === 'DELETE') {
      db.run('DELETE FROM cms_banners WHERE id = ?', [id]);
      return sendJson(res, 200, { success: true }, req);
    }
  }

  // -------------------------------------------------------------
  // 5. REAL DELIVERY GALLERY CMS
  // -------------------------------------------------------------
  if (pathname === '/api/cms/delivery-gallery') {
    if (method === 'GET') return sendJson(res, 200, { success: true, items: db.all('SELECT * FROM cms_delivery_gallery ORDER BY id DESC') }, req);
    if (method === 'POST') {
      const b = await parseJsonBody(req);
      db.run('INSERT INTO cms_delivery_gallery (image_url, caption, venue_name, sku, is_active) VALUES (?, ?, ?, ?, 1)', [
        b.image_url || '/uploads/sku_vong_hoa.jpg', b.caption || 'Ảnh giao hoa thực tế Blackstones', b.venue_name || '', b.sku || ''
      ]);
      return sendJson(res, 201, { success: true }, req);
    }
  }
  if (pathname.startsWith('/api/cms/delivery-gallery/') && method === 'DELETE') {
    db.run('DELETE FROM cms_delivery_gallery WHERE id = ?', [pathname.split('/').pop()]);
    return sendJson(res, 200, { success: true }, req);
  }

  // -------------------------------------------------------------
  // 6. SEO HEALTH AUDIT & ROBOTS.TXT
  // -------------------------------------------------------------
  if (pathname === '/api/cms/seo-audit' && method === 'GET') {
    const prods = db.all('SELECT id, sku, name, image, meta_desc, slug FROM products');
    const arts = db.all('SELECT id, title, thumbnail, meta_desc, slug, seo_score FROM articles');
    const issues = [];
    prods.forEach(p => {
      if (!p.image) issues.push({ type: 'Sản phẩm', ref: p.sku || `#${p.id}`, issue: 'Thiếu hình ảnh đại diện', severity: 'high' });
      if (!p.meta_desc || p.meta_desc.length < 20) issues.push({ type: 'Sản phẩm', ref: p.sku || `#${p.id}`, issue: 'Thiếu hoặc Meta Description quá ngắn', severity: 'medium' });
    });
    arts.forEach(a => {
      if (!a.meta_desc || a.meta_desc.length < 30) issues.push({ type: 'Bài viết', ref: a.title.slice(0, 35), issue: 'Thiếu Meta Description chuẩn SEO', severity: 'medium' });
    });
    const robots = db.get("SELECT value FROM cms_settings WHERE key = 'robots_txt'")?.value || '';
    return sendJson(res, 200, {
      success: true,
      audit: {
        totalProducts: prods.length,
        totalArticles: arts.length,
        issuesCount: issues.length,
        issues: issues.slice(0, 25),
        robots_txt: robots
      }
    }, req);
  }

  // -------------------------------------------------------------
  // 7. BULK SKU CSV EXPORT & IMPORT
  // -------------------------------------------------------------
  if (pathname === '/api/cms/products/export-csv' && method === 'GET') {
    const prods = db.all('SELECT sku, name, category_id, price, original_price, cost_price, stock, is_bestseller, is_featured, is_active FROM products ORDER BY id ASC');
    const header = 'sku,name,category_id,price,original_price,cost_price,stock,is_bestseller,is_featured,is_active';
    const rows = prods.map(p => [
      p.sku, `"${String(p.name || '').replace(/"/g, '""')}"`, p.category_id, p.price, p.original_price, p.cost_price || 0, p.stock || 50, p.is_bestseller || 0, p.is_featured || 0, p.is_active ?? 1
    ].join(','));
    const csv = '\uFEFF' + [header, ...rows].join('\n');
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="hoa-vieng-blackstones-skus.csv"'
    });
    return res.end(csv);
  }

  if (pathname === '/api/cms/products/import-csv' && method === 'POST') {
    const b = await parseJsonBody(req);
    const lines = String(b.csv || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    let updated = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].match(/(".*?"|[^,]+)(?=\s*,|\s*$)/g);
      if (!cols || cols.length < 5) continue;
      const sku = cols[0].replace(/^"|"$/g, '').trim();
      const price = Number(cols[3] || 0);
      const origPrice = Number(cols[4] || 0);
      if (sku && price > 0) {
        db.run('UPDATE products SET price = ?, original_price = ? WHERE sku = ?', [price, origPrice || price, sku]);
        updated++;
      }
    }
    return sendJson(res, 200, { success: true, updated, message: `Đã cập nhật giá hàng loạt cho ${updated} mã SKU!` }, req);
  }

  // -------------------------------------------------------------
  // 8. REVISIONS & 1-CLICK ROLLBACK
  // -------------------------------------------------------------
  if (pathname === '/api/cms/revisions') {
    if (method === 'GET') {
      return sendJson(res, 200, { success: true, revisions: db.all('SELECT id, entity_type, entity_key, summary, author, created_at FROM cms_revisions ORDER BY id DESC LIMIT 30') }, req);
    }
    if (method === 'POST') {
      const b = await parseJsonBody(req);
      const snap = {
        settings: db.all('SELECT * FROM cms_settings'),
        page_builds: db.all('SELECT * FROM cms_page_builds')
      };
      db.run('INSERT INTO cms_revisions (entity_type, entity_key, summary, snapshot_json, author) VALUES (?, ?, ?, ?, ?)', [
        b.entity_type || 'UX Builder', b.entity_key || 'global', b.summary || 'Điểm khôi phục thủ công', JSON.stringify(snap), b.author || 'Web Admin'
      ]);
      return sendJson(res, 201, { success: true, message: 'Đã tạo mốc phiên bản khôi phục!' }, req);
    }
  }
  if (pathname.startsWith('/api/cms/revisions/') && pathname.endsWith('/restore') && method === 'POST') {
    const parts = pathname.split('/');
    const id = parts[parts.length - 2];
    const rev = db.get('SELECT * FROM cms_revisions WHERE id = ?', [id]);
    if (!rev) return sendJson(res, 404, { success: false, error: 'Không tìm thấy phiên bản.' }, req);
    try {
      const snap = JSON.parse(rev.snapshot_json || '{}');
      if (Array.isArray(snap.settings)) {
        snap.settings.forEach(s => db.run('INSERT OR REPLACE INTO cms_settings (key, value) VALUES (?, ?)', [s.key, s.value]));
      }
      if (Array.isArray(snap.page_builds)) {
        snap.page_builds.forEach(pb => db.run('INSERT OR REPLACE INTO cms_page_builds (page_path, edits_json, custom_blocks_json, section_order_json) VALUES (?, ?, ?, ?)', [pb.page_path, pb.edits_json, pb.custom_blocks_json, pb.section_order_json]));
      }
      return sendJson(res, 200, { success: true, message: `Đã khôi phục thành công phiên bản #${id}!` }, req);
    } catch (e) {
      return sendJson(res, 500, { success: false, error: 'Lỗi khôi phục dữ liệu.' }, req);
    }
  }

  return false;
}

module.exports = { initSuiteTables, handleSuiteRoutes };
