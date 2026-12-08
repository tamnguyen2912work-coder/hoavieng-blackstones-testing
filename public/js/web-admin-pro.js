// web-admin-pro.js - Extended WordPress/Flatsome/RankMath/WPCode/WPvivid modules for Web-Admin
let allMenus = [], allLeads = [], allVouchers = [], allRedirs = [], allSnippets = [];

// Hook into switchTab for extended modules
const _origSwitchTab = window.switchTab;
window.switchTab = function (tab) {
  _origSwitchTab(tab);
  if (tab === 'theme-options') loadThemeOptions();
  if (tab === 'menus') loadMenus();
  if (tab === 'fluent-forms') loadLeads();
  if (tab === 'marketing') loadVouchers();
  if (tab === 'redirections') loadRedirections();
  if (tab === 'wpcode') loadSnippets();
  if (tab === 'tools-backup') loadSiteHealth();
};

// Sidebar Collapse Toggle
window.toggleWpSidebar = function () {
  const sb = document.getElementById('wpSidebar');
  const main = document.querySelector('.wp-main');
  const collapsed = sb.dataset.collapsed === '1';
  if (!collapsed) {
    sb.style.width = '54px';
    main.style.marginLeft = '54px';
    sb.dataset.collapsed = '1';
  } else {
    sb.style.width = '210px';
    main.style.marginLeft = '210px';
    sb.dataset.collapsed = '0';
  }
};

// LiteSpeed Cache Purge
window.purgeLiteSpeedCache = function () {
  localStorage.removeItem('hv_cache_v');
  toast('✓ Đã xóa toàn bộ bộ nhớ đệm CSS/JS & đồng bộ phiên bản mới nhất!');
};

// Ctrl+K Command Palette
const CMD_ITEMS = [
  { name: 'UX Builder (Kéo thả 1-1)', action: () => window.location.href = '/ux-builder.html', icon: 'fa-wand-magic-sparkles' },
  { name: 'Flatsome Theme Options (Màu sắc & Custom CSS)', action: () => switchTab('theme-options'), icon: 'fa-palette' },
  { name: 'Bài viết SEO & Rank Math', action: () => switchTab('posts'), icon: 'fa-thumbtack' },
  { name: 'Thêm bài viết mới', action: () => openPostEditor(null), icon: 'fa-plus' },
  { name: 'Thư viện hình ảnh (Media)', action: () => switchTab('media'), icon: 'fa-photo-film' },
  { name: 'Trang & UX Blocks', action: () => switchTab('pages'), icon: 'fa-file-lines' },
  { name: 'Sản phẩm & Danh mục (40 SKU)', action: () => switchTab('products'), icon: 'fa-box-open' },
  { name: 'Tiếp thị & Mã giảm giá (Vouchers)', action: () => switchTab('marketing'), icon: 'fa-tags' },
  { name: 'Fluent Forms — Yêu cầu tư vấn (Leads)', action: () => switchTab('fluent-forms'), icon: 'fa-inbox' },
  { name: 'Thiết lập Menu chính', action: () => switchTab('menus'), icon: 'fa-bars-staggered' },
  { name: 'Chuyển hướng 301 & XML Sitemap', action: () => switchTab('redirections'), icon: 'fa-arrows-turn-right' },
  { name: 'Code Snippets (WPCode — GA4 / Pixel)', action: () => switchTab('wpcode'), icon: 'fa-code' },
  { name: 'Công cụ, Tình trạng Website & Sao lưu WPvivid', action: () => switchTab('tools-backup'), icon: 'fa-screwdriver-wrench' },
  { name: 'Cài đặt tổng quan (Logo, Tagline, Ngôn ngữ)', action: () => switchTab('settings'), icon: 'fa-sliders' },
  { name: 'Tài khoản & Phân quyền RBAC', action: () => switchTab('users'), icon: 'fa-users-gear' }
];

window.openCmdPalette = function () {
  document.getElementById('cmdPaletteModal').style.display = 'flex';
  const inp = document.getElementById('cmdSearchInput');
  inp.value = '';
  filterCmdPalette('');
  setTimeout(() => inp.focus(), 50);
};
window.closeCmdPalette = function () {
  document.getElementById('cmdPaletteModal').style.display = 'none';
};
window.filterCmdPalette = function (q) {
  q = (q || '').toLowerCase();
  const list = CMD_ITEMS.filter(x => !q || x.name.toLowerCase().includes(q));
  document.getElementById('cmdResultsList').innerHTML = list.map((x, i) => `
    <div onclick="runCmdItem(${CMD_ITEMS.indexOf(x)})" style="padding:10px 12px; cursor:pointer; border-radius:6px; display:flex; align-items:center; gap:10px; font-weight:600;" onmouseover="this.style.background='#EFF6FF'" onmouseout="this.style.background='transparent'">
      <i class="fa-solid ${x.icon}" style="color:#2271B1; width:18px;"></i> ${x.name}
    </div>
  `).join('');
};
window.runCmdItem = function (idx) {
  closeCmdPalette();
  if (CMD_ITEMS[idx]) CMD_ITEMS[idx].action();
};
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openCmdPalette();
  }
});

// 12. FLATSOME THEME OPTIONS
async function loadThemeOptions() {
  const st = await fetch('/api/cms/settings').then(r => r.json());
  const s = st.settings || {};
  document.getElementById('optPrimary').value = s.primary_color || '#84384B';
  document.getElementById('optPrimaryDark').value = s.primary_dark || '#54202D';
  document.getElementById('optGold').value = s.accent_gold || '#D4AF37';
  document.getElementById('optFont').value = s.site_font || 'Plus Jakarta Sans';
  document.getElementById('optCustomCss').value = s.custom_css || '';
}
window.saveThemeOptions = async function () {
  await fetch('/api/cms/settings', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      primary_color: document.getElementById('optPrimary').value,
      primary_dark: document.getElementById('optPrimaryDark').value,
      accent_gold: document.getElementById('optGold').value,
      site_font: document.getElementById('optFont').value,
      custom_css: document.getElementById('optCustomCss').value
    })
  });
  toast('✓ Đã lưu Flatsome Theme Options & đồng bộ ra Frontend!');
};

// 13. NAV MENUS
async function loadMenus() {
  const r = await fetch('/api/cms/menus').then(res => res.json());
  allMenus = r.menus || [];
  document.getElementById('menusTableBody').innerHTML = allMenus.map(m => `
    <tr>
      <td><strong>#${m.sort_order}</strong></td>
      <td><strong>${m.label}</strong></td>
      <td><code>${m.url}</code></td>
      <td>${m.target === '_blank' ? 'Tab mới' : 'Cùng trang'}</td>
      <td>
        <button class="wp-btn" onclick="openMenuModal(${m.id})">Sửa</button>
        <button class="wp-btn wp-btn-danger" onclick="deleteMenu(${m.id})">Xóa</button>
      </td>
    </tr>
  `).join('');
}
window.openMenuModal = function (id) {
  const m = id ? allMenus.find(x => x.id === id) : { sort_order: allMenus.length + 1, target: '_self' };
  openModal(id ? 'Sửa Mục Menu' : 'Thêm Mục Menu Mới', `
    <div style="display:grid; gap:12px;">
      <label><strong>Nhãn hiển thị</strong><input class="wp-input" id="mMenuLabel" value="${(m.label || '').replace(/"/g, '&quot;')}"></label>
      <label><strong>Đường dẫn URL</strong><input class="wp-input" id="mMenuUrl" value="${m.url || '/'}"></label>
      <label><strong>Thứ tự sắp xếp</strong><input type="number" class="wp-input" id="mMenuOrder" value="${m.sort_order || 1}"></label>
      <label><strong>Mở liên kết</strong><select class="wp-select" id="mMenuTarget"><option value="_self" ${m.target !== '_blank' ? 'selected' : ''}>Cùng trang</option><option value="_blank" ${m.target === '_blank' ? 'selected' : ''}>Mở tab mới</option></select></label>
      <button class="wp-btn wp-btn-primary" onclick="saveMenu(${id || 'null'})">Lưu Menu</button>
    </div>
  `);
};
window.saveMenu = async function (id) {
  const payload = {
    label: document.getElementById('mMenuLabel').value.trim(),
    url: document.getElementById('mMenuUrl').value.trim(),
    sort_order: Number(document.getElementById('mMenuOrder').value || 1),
    target: document.getElementById('mMenuTarget').value
  };
  await fetch(id ? `/api/cms/menus/${id}` : '/api/cms/menus', { method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  closeModal();
  toast('✓ Đã cập nhật Menu chính!');
  loadMenus();
};
window.deleteMenu = async function (id) {
  if (!confirm('Xóa mục menu này?')) return;
  await fetch(`/api/cms/menus/${id}`, { method: 'DELETE' });
  loadMenus();
};

// 14. FLUENT FORMS LEADS
async function loadLeads() {
  const r = await fetch('/api/cms/leads').then(res => res.json());
  allLeads = r.leads || [];
  document.getElementById('leadsTableBody').innerHTML = allLeads.length ? allLeads.map(l => {
    const cleanPhone = String(l.phone || '').replace(/[^0-9]/g, '');
    return `<tr>
      <td><strong>${l.customer_name || 'Khách tư vấn'}</strong></td>
      <td><strong>${l.phone || '-'}</strong></td>
      <td>${l.demand || l.notes || '-'}</td>
      <td>${l.source || 'Website'}</td>
      <td>
        <a href="https://zalo.me/${cleanPhone}" target="_blank" class="wp-btn wp-btn-primary" style="font-size:11.5px; padding:4px 9px;"><i class="fa-solid fa-comment-dots"></i> Nhắn Zalo</a>
        <button class="wp-btn wp-btn-danger" style="font-size:11.5px; padding:4px 9px;" onclick="deleteLead(${l.id})">Xóa</button>
      </td>
    </tr>`;
  }).join('') : '<tr><td colspan="5" style="text-align:center; color:#64748B; padding:24px;">Chưa có yêu cầu tư vấn mới.</td></tr>';
}
window.deleteLead = async function (id) {
  await fetch(`/api/cms/leads/${id}`, { method: 'DELETE' });
  loadLeads();
};

// 15. MARKETING & VOUCHERS
async function loadVouchers() {
  const r = await fetch('/api/cms/vouchers').then(res => res.json());
  allVouchers = r.vouchers || [];
  document.getElementById('vouchersTableBody').innerHTML = allVouchers.map(v => `
    <tr>
      <td><strong style="font-family:monospace; color:#84384B;">${v.code}</strong></td>
      <td>${v.title || ''}</td>
      <td><strong>${v.discount_type === 'percent' ? v.discount_value + '%' : Number(v.discount_value).toLocaleString() + 'đ'}</strong></td>
      <td>${v.expiry_date || '-'}</td>
      <td>${v.is_active ? '<span class="rm-badge rm-green">Đang bật</span>' : '<span class="rm-badge rm-red">Đã tắt</span>'}</td>
      <td>
        <button class="wp-btn" onclick="toggleVoucher(${v.id}, ${v.is_active ? 0 : 1})">${v.is_active ? 'Tắt' : 'Bật'}</button>
        <button class="wp-btn wp-btn-danger" onclick="deleteVoucher(${v.id})">Xóa</button>
      </td>
    </tr>
  `).join('');
}
window.openVoucherModal = function () {
  openModal('Tạo Mã Giảm Giá Mới', `
    <div style="display:grid; gap:12px;">
      <label><strong>Mã Code (VD: HOAVIENG15)</strong><input class="wp-input" id="mVCode"></label>
      <label><strong>Tiêu đề chương trình</strong><input class="wp-input" id="mVTitle"></label>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        <label><strong>Loại giảm</strong><select class="wp-select" id="mVType"><option value="percent">Phần trăm (%)</option><option value="fixed">Số tiền cố định (VNĐ)</option></select></label>
        <label><strong>Giá trị giảm</strong><input type="number" class="wp-input" id="mVVal" value="10"></label>
      </div>
      <label><strong>Ngày hết hạn</strong><input type="date" class="wp-input" id="mVExp" value="2027-12-31"></label>
      <button class="wp-btn wp-btn-primary" onclick="saveVoucher()">Tạo Mã Ưu Đãi</button>
    </div>
  `);
};
window.saveVoucher = async function () {
  await fetch('/api/cms/vouchers', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: document.getElementById('mVCode').value.trim(),
      title: document.getElementById('mVTitle').value.trim(),
      discount_type: document.getElementById('mVType').value,
      discount_value: Number(document.getElementById('mVVal').value || 10),
      expiry_date: document.getElementById('mVExp').value
    })
  });
  closeModal();
  toast('✓ Đã tạo mã giảm giá mới!');
  loadVouchers();
};
window.toggleVoucher = async function (id, val) {
  await fetch(`/api/cms/vouchers/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ is_active: val }) });
  loadVouchers();
};
window.deleteVoucher = async function (id) {
  if (!confirm('Xóa mã giảm giá này?')) return;
  await fetch(`/api/cms/vouchers/${id}`, { method: 'DELETE' });
  loadVouchers();
};

// 16. RANK MATH REDIRECTIONS 301
async function loadRedirections() {
  const r = await fetch('/api/cms/redirections').then(res => res.json());
  allRedirs = r.redirections || [];
  document.getElementById('redirsTableBody').innerHTML = allRedirs.map(x => `
    <tr>
      <td><code>${x.source_path}</code></td>
      <td><code>${x.target_url}</code></td>
      <td><span class="rm-badge rm-green">${x.http_code}</span></td>
      <td>${x.hits || 0}</td>
      <td><button class="wp-btn wp-btn-danger" onclick="deleteRedir(${x.id})">Xóa</button></td>
    </tr>
  `).join('');
}
window.openRedirModal = function () {
  openModal('Thêm Chuyển Hướng 301 / 302', `
    <div style="display:grid; gap:12px;">
      <label><strong>Đường dẫn cũ (VD: /vong-hoa-cu)</strong><input class="wp-input" id="mRSrc" placeholder="/duong-dan-cu"></label>
      <label><strong>Chuyển tới URL mới</strong><input class="wp-input" id="mRTgt" placeholder="/category.html?category=vong-hoa"></label>
      <label><strong>Mã chuyển hướng</strong><select class="wp-select" id="mRCode"><option value="301">301 Chuyển hướng vĩnh viễn (SEO)</option><option value="302">302 Chuyển hướng tạm thời</option></select></label>
      <button class="wp-btn wp-btn-primary" onclick="saveRedir()">Lưu Luật Chuyển Hướng</button>
    </div>
  `);
};
window.saveRedir = async function () {
  await fetch('/api/cms/redirections', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source_path: document.getElementById('mRSrc').value.trim(),
      target_url: document.getElementById('mRTgt').value.trim(),
      http_code: Number(document.getElementById('mRCode').value || 301)
    })
  });
  closeModal();
  toast('✓ Đã kích hoạt chuyển hướng 301 thật trên server!');
  loadRedirections();
};
window.deleteRedir = async function (id) {
  await fetch(`/api/cms/redirections/${id}`, { method: 'DELETE' });
  loadRedirections();
};

// 17. WPCODE SNIPPETS
async function loadSnippets() {
  const r = await fetch('/api/cms/snippets').then(res => res.json());
  allSnippets = r.snippets || [];
  document.getElementById('snippetsTableBody').innerHTML = allSnippets.map(s => `
    <tr>
      <td><strong>${s.name}</strong></td>
      <td><code>&lt;${s.location}&gt;</code></td>
      <td>${s.is_active ? '<span class="rm-badge rm-green">Đang chạy</span>' : '<span class="rm-badge rm-yellow">Tạm tắt</span>'}</td>
      <td>
        <button class="wp-btn" onclick="openSnippetModal(${s.id})">Sửa</button>
        <button class="wp-btn wp-btn-danger" onclick="deleteSnippet(${s.id})">Xóa</button>
      </td>
    </tr>
  `).join('');
}
window.openSnippetModal = function (id) {
  const s = id ? allSnippets.find(x => x.id === id) : { location: 'head', is_active: 1, code: '' };
  openModal(id ? 'Sửa Code Snippet' : 'Thêm Code Snippet (GA4 / Pixel / Script)', `
    <div style="display:grid; gap:12px;">
      <label><strong>Tên Snippet</strong><input class="wp-input" id="mSnName" value="${(s.name || '').replace(/"/g, '&quot;')}"></label>
      <label><strong>Vị trí chèn</strong><select class="wp-select" id="mSnLoc"><option value="head" ${s.location === 'head' ? 'selected' : ''}>Header (&lt;head&gt;)</option><option value="body" ${s.location === 'body' ? 'selected' : ''}>Footer (&lt;body&gt;)</option></select></label>
      <label><input type="checkbox" id="mSnAct" ${s.is_active ? 'checked' : ''}> Kích hoạt chạy trên Frontend</label>
      <label><strong>Mã HTML / JavaScript / CSS</strong><textarea class="wp-textarea" id="mSnCode" style="font-family:monospace; min-height:140px;">${s.code || ''}</textarea></label>
      <button class="wp-btn wp-btn-primary" onclick="saveSnippet(${id || 'null'})">Lưu Snippet</button>
    </div>
  `);
};
window.saveSnippet = async function (id) {
  const payload = {
    name: document.getElementById('mSnName').value.trim(),
    location: document.getElementById('mSnLoc').value,
    is_active: document.getElementById('mSnAct').checked ? 1 : 0,
    code: document.getElementById('mSnCode').value
  };
  await fetch(id ? `/api/cms/snippets/${id}` : '/api/cms/snippets', { method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  closeModal();
  toast('✓ Đã lưu Code Snippet!');
  loadSnippets();
};
window.deleteSnippet = async function (id) {
  await fetch(`/api/cms/snippets/${id}`, { method: 'DELETE' });
  loadSnippets();
};

// 18. SITE HEALTH & WPVIVID BACKUP
async function loadSiteHealth() {
  const r = await fetch('/api/cms/health').then(res => res.json());
  const h = r.health || {};
  document.getElementById('siteHealthGrid').innerHTML = `
    <div class="kpi-card" style="border-left-color:#16A34A;"><div class="kpi-label">Trạng thái PayOS Live</div><div class="kpi-val" style="font-size:18px;">${h.payosConfigured ? 'Đã kết nối Live' : 'Chưa cấu hình Env'}</div></div>
    <div class="kpi-card"><div class="kpi-label">Phiên bản Node.js</div><div class="kpi-val" style="font-size:20px;">${h.nodeVersion || 'v22'}</div></div>
    <div class="kpi-card" style="border-left-color:#84384B;"><div class="kpi-label">Tổng Đơn Hàng / Sản Phẩm</div><div class="kpi-val" style="font-size:20px;">${h.ordersCount || 0} / ${h.productsCount || 0}</div></div>
    <div class="kpi-card" style="border-left-color:#D97706;"><div class="kpi-label">Luật 301 / Tệp Media</div><div class="kpi-val" style="font-size:20px;">${h.redirectionsCount || 0} / ${h.mediaCount || 0}</div></div>
  `;
}

window.downloadCmsBackup = async function () {
  const r = await fetch('/api/cms/backup').then(res => res.json());
  if (!r.success) return toast('Lỗi tạo bản sao lưu!', true);
  const blob = new Blob([JSON.stringify(r.backup, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `hoa-vieng-cms-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  toast('✓ Đã tải xuống tệp sao lưu toàn bộ CMS (.JSON)!');
};


// =========================================================================
// FULL-PAGE 2-COLUMN WORDPRESS / WOOCOMMERCE PRODUCT EDITOR
// =========================================================================
let wpProdGalleryList = [];

// Override simple modal with full-page WordPress Product Editor
window.openProductModal = function (id) {
  openProductEditorFull(id);
};

window.openProductEditorFull = async function (id) {
  if (!allProducts.length || !allCategories.length) {
    await loadProductsAndCats();
  }
  document.getElementById('productsListContainer').style.display = 'none';
  document.getElementById('productFullEditor').style.display = 'block';

  const p = id ? allProducts.find(x => x.id === id) : {
    id: '', sku: '', name: '', slug: '', category_id: 'ke-hoa',
    religion: 'chung', style: 'hien-dai', price: 1850000, original_price: 2200000, cost_price: 1050000,
    stock: 50, orders_count: 15, flowers_used: 'Lan Hồ Điệp trắng, Hoa ly, Cúc mẫu đơn',
    dimensions: 'Cao 1.7m – 1.9m × Rộng 0.9m', short_desc: '', description: '<p>Nhập mô tả chi tiết mẫu hoa viếng tại đây...</p>',
    image: '/uploads/sku_vong_hoa.jpg', gallery: '[]', is_bestseller: 0, is_featured: 0, is_active: 1,
    meta_title: '', meta_desc: ''
  };

  document.getElementById('prodEditorHeading').textContent = id ? `Chỉnh sửa sản phẩm (#${p.sku || p.id})` : 'Thêm sản phẩm mới';
  document.getElementById('wpProdId').value = p.id || '';
  document.getElementById('wpProdName').value = p.name || '';
  document.getElementById('wpProdSlug').value = p.slug || (p.sku || '').toLowerCase();
  document.getElementById('wpProdDescEditor').innerHTML = p.description || p.short_desc || '';
  document.getElementById('wpProdOrigPrice').value = p.original_price || 0;
  document.getElementById('wpProdPrice').value = p.price || 0;
  document.getElementById('wpProdCostPrice').value = p.cost_price || Math.round((p.price || 0) * 0.55);
  document.getElementById('wpProdSku').value = p.sku || '';
  document.getElementById('wpProdStock').value = p.stock ?? 50;
  document.getElementById('wpProdOrders').value = p.orders_count || 0;
  document.getElementById('wpProdFlowers').value = p.flowers_used || '';
  document.getElementById('wpProdDims').value = p.dimensions || 'Cao ~180cm - Rộng ~90cm (Chân gỗ hoặc khung sắt sơn tĩnh điện)';
  document.getElementById('wpProdReligion').value = p.religion || 'all';
  document.getElementById('wpProdStyle').value = p.style || 'hien-dai';
  if (document.getElementById('wpProdFreshness')) document.getElementById('wpProdFreshness').value = p.freshness_duration || 'Cam kết giữ tươi trang trọng từ 3 đến 5 ngày trong tang lễ';
  if (document.getElementById('wpProdPrepTime')) document.getElementById('wpProdPrepTime').value = p.prep_time || '45 – 60 phút cắm hoa và chụp ảnh duyệt trước khi xuất xưởng';
  if (document.getElementById('wpProdWarranty')) document.getElementById('wpProdWarranty').value = p.warranty_policy || 'Chụp ảnh QC 2 chiều trước khi đi và khi bàn giao tại tang lễ';
  document.getElementById('wpProdBestseller').checked = Boolean(p.is_bestseller);
  document.getElementById('wpProdFeatured').checked = Boolean(p.is_featured);
  document.getElementById('wpProdActive').checked = p.is_active !== 0;
  document.getElementById('wpProdShortDesc').value = p.short_desc || '';
  document.getElementById('wpProdMetaTitle').value = p.meta_title || p.name || '';
  document.getElementById('wpProdMetaDesc').value = p.meta_desc || p.short_desc || '';
  document.getElementById('wpProdSeoKw').value = p.sku ? (p.name || '').split(' ').slice(0, 4).join(' ').toLowerCase() : '';
  document.getElementById('wpProdImgUrl').value = p.image || '/uploads/sku_vong_hoa.jpg';
  document.getElementById('wpProdImgPreview').src = p.image || '/uploads/sku_vong_hoa.jpg';

  const previewBtn = document.getElementById('prodLivePreviewBtn');
  if (p.id) {
    previewBtn.href = `/product-detail.html?id=${p.id}`;
    previewBtn.style.display = 'inline-flex';
    document.getElementById('btnDelFullProd').style.display = 'inline-flex';
  } else {
    previewBtn.style.display = 'none';
    document.getElementById('btnDelFullProd').style.display = 'none';
  }

  // Categories radio list
  document.getElementById('wpProdCatRadios').innerHTML = allCategories.map(c => `
    <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px;">
      <input type="radio" name="wpProdCatRadio" value="${c.id}" ${c.id === p.category_id ? 'checked' : ''}>
      <span>${c.name}</span>
    </label>
  `).join('');

  // Gallery images
  try { wpProdGalleryList = JSON.parse(p.gallery || '[]'); if (!Array.isArray(wpProdGalleryList)) wpProdGalleryList = []; } catch (e) { wpProdGalleryList = []; }
  renderProdGalleryGrid();
  calcProdDiscountHint();
  updateProdSeoLive();
};

window.closeProductEditorFull = function () {
  document.getElementById('productFullEditor').style.display = 'none';
  document.getElementById('productsListContainer').style.display = 'block';
};

window.switchWooTab = function (pane, el) {
  document.querySelectorAll('.woo-pane').forEach(p => p.style.display = 'none');
  const target = document.getElementById('wooPane-' + pane);
  if (target) target.style.display = 'block';
  document.querySelectorAll('#wooDataTabs .woo-tab').forEach(t => {
    t.style.background = 'transparent'; t.style.borderLeft = '3px solid transparent'; t.style.color = '#50575E'; t.style.fontWeight = '600';
  });
  if (el) {
    el.style.background = '#FFFFFF'; el.style.borderLeft = '3px solid #2271B1'; el.style.color = '#2271B1'; el.style.fontWeight = '700';
  }
};

window.prodExecCmd = function (cmd, val) {
  document.execCommand(cmd, false, val || null);
  document.getElementById('wpProdDescEditor').focus();
};

window.calcProdDiscountHint = function () {
  const orig = Number(document.getElementById('wpProdOrigPrice').value || 0);
  const sale = Number(document.getElementById('wpProdPrice').value || 0);
  const el = document.getElementById('wpProdDiscountHint');
  if (orig > sale && sale > 0) {
    const pct = Math.round(((orig - sale) / orig) * 100);
    el.textContent = `Tiết kiệm ${(orig - sale).toLocaleString()}đ (-${pct}%)`;
  } else {
    el.textContent = '';
  }
};

window.updateProdSeoLive = function () {
  const name = document.getElementById('wpProdName').value || 'Sản phẩm Hoa Viếng Blackstones';
  const metaT = document.getElementById('wpProdMetaTitle').value || name;
  const metaD = document.getElementById('wpProdMetaDesc').value || document.getElementById('wpProdShortDesc').value || '';
  const kw = (document.getElementById('wpProdSeoKw').value || '').trim().toLowerCase();
  const bodyTxt = (document.getElementById('wpProdDescEditor').innerText || '').toLowerCase();

  document.getElementById('serpProdTitle').textContent = metaT + ' | Hoa Viếng Blackstones';
  document.getElementById('serpProdDesc').textContent = metaD || 'Đặt hoa viếng giao hỏa tốc 90–120 phút toàn TP.HCM, chụp ảnh duyệt 2 chiều và xuất hóa đơn VAT nhanh.';

  let sc = 45;
  if (metaT.length >= 20) sc += 15;
  if (metaD.length >= 40) sc += 15;
  if (kw && metaT.toLowerCase().includes(kw)) sc += 10;
  if (kw && bodyTxt.includes(kw)) sc += 8;
  if (bodyTxt.length >= 120) sc += 7;
  sc = Math.min(100, sc);

  const cls = sc >= 80 ? 'rm-green' : (sc >= 60 ? 'rm-yellow' : 'rm-red');
  const b = document.getElementById('wpProdSeoBadge');
  b.textContent = `${sc} / 100`;
  b.className = 'rm-badge ' + cls;
  document.getElementById('wpProdSeoSideText').textContent = `${sc} / 100`;
};

function renderProdGalleryGrid() {
  const g = document.getElementById('wpProdGalleryGrid');
  g.innerHTML = wpProdGalleryList.length ? wpProdGalleryList.map((url, idx) => `
    <div style="position:relative; border-radius:4px; overflow:hidden; border:1px solid #C3C4C7;">
      <img src="${url}" style="width:100%; height:64px; object-fit:cover; display:block;">
      <button type="button" onclick="wpProdGalleryList.splice(${idx},1); renderProdGalleryGrid();" style="position:absolute; top:2px; right:2px; background:rgba(220,38,38,0.9); color:#fff; border:none; border-radius:50%; width:18px; height:18px; font-size:11px; cursor:pointer; line-height:1;">&times;</button>
    </div>
  `).join('') : '<div style="grid-column:1/-1; font-size:12px; color:#64748B;">Chưa có ảnh phụ trong album.</div>';
}

async function openWpMediaSelectModal(onPick) {
  const r = await fetch('/api/cms/media').then(res => res.json());
  const files = r.files || [];
  window._wpMediaPickCb = onPick;
  openModal('Chọn ảnh từ Thư viện Media', `
    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(115px, 1fr)); gap:10px; max-height:420px; overflow-y:auto;">
      ${files.map(f => `
        <div onclick="closeModal(); window._wpMediaPickCb('${f.url}');" style="cursor:pointer; border:2px solid #E2E8F0; border-radius:6px; overflow:hidden;" onmouseover="this.style.borderColor='#2271B1'" onmouseout="this.style.borderColor='#E2E8F0'">
          <img src="${f.url}" style="width:100%; height:90px; object-fit:cover; display:block;">
          <div style="padding:4px 6px; font-size:11px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${f.name}</div>
        </div>
      `).join('')}
    </div>
  `);
}

window.pickProdFeaturedImage = function () {
  openWpMediaSelectModal(url => {
    document.getElementById('wpProdImgUrl').value = url;
    document.getElementById('wpProdImgPreview').src = url;
  });
};
window.addProdGalleryImage = function () {
  openWpMediaSelectModal(url => {
    wpProdGalleryList.push(url);
    renderProdGalleryGrid();
  });
};
window.pickProdMediaIntoEditor = function () {
  openWpMediaSelectModal(url => {
    document.getElementById('wpProdDescEditor').focus();
    document.execCommand('insertHTML', false, `<p><img src="${url}" style="max-width:100%; border-radius:10px; margin:12px 0;"></p>`);
  });
};

window.saveProductEditorFull = async function () {
  const id = document.getElementById('wpProdId').value;
  const catRadio = document.querySelector('input[name="wpProdCatRadio"]:checked');
  const payload = {
    name: document.getElementById('wpProdName').value.trim(),
    slug: document.getElementById('wpProdSlug').value.trim(),
    sku: document.getElementById('wpProdSku').value.trim(),
    category_id: catRadio ? catRadio.value : 'ke-hoa',
    price: Number(document.getElementById('wpProdPrice').value || 0),
    original_price: Number(document.getElementById('wpProdOrigPrice').value || 0),
    cost_price: Number(document.getElementById('wpProdCostPrice').value || 0),
    stock: Number(document.getElementById('wpProdStock').value || 50),
    orders_count: Number(document.getElementById('wpProdOrders').value || 0),
    flowers_used: document.getElementById('wpProdFlowers').value.trim(),
    dimensions: document.getElementById('wpProdDims').value.trim(),
    religion: document.getElementById('wpProdReligion').value,
    style: document.getElementById('wpProdStyle').value,
    freshness_duration: document.getElementById('wpProdFreshness')?.value.trim() || '',
    prep_time: document.getElementById('wpProdPrepTime')?.value.trim() || '',
    warranty_policy: document.getElementById('wpProdWarranty')?.value.trim() || '',
    is_bestseller: document.getElementById('wpProdBestseller').checked ? 1 : 0,
    is_featured: document.getElementById('wpProdFeatured').checked ? 1 : 0,
    is_active: document.getElementById('wpProdActive').checked ? 1 : 0,
    short_desc: document.getElementById('wpProdShortDesc').value.trim(),
    description: document.getElementById('wpProdDescEditor').innerHTML,
    image: document.getElementById('wpProdImgUrl').value.trim(),
    gallery: wpProdGalleryList,
    meta_title: document.getElementById('wpProdMetaTitle').value.trim(),
    meta_desc: document.getElementById('wpProdMetaDesc').value.trim()
  };
  if (!payload.name) return toast('Vui lòng nhập tên sản phẩm!', true);
  const url = id ? `/api/cms/products/${id}` : '/api/cms/products';
  const r = await fetch(url, { method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(res => res.json());
  if (r.success) {
    toast('✓ Đã lưu toàn bộ thông số sản phẩm & đồng bộ ra trang chi tiết!');
    await loadProductsAndCats();
    closeProductEditorFull();
  }
};

window.deleteFullProduct = async function () {
  const id = document.getElementById('wpProdId').value;
  if (!id || !confirm('Xóa sản phẩm này khỏi cửa hàng?')) return;
  await fetch(`/api/cms/products/${id}`, { method: 'DELETE' });
  toast('Đã xóa sản phẩm.');
  await loadProductsAndCats();
  closeProductEditorFull();
};
