// web-admin.js - Controller for WordPress-style Web-Admin CMS, UX Builder, Rank Math SEO & RBAC
let currentUser = null;
let allPosts = [], allPages = [], allBlocks = [], allMedia = [], allProducts = [], allCategories = [], allComments = [], allUsers = [];
let cmsSettings = {};

const ROLE_INFO = {
  super_admin: { label: 'Super Admin', scope: 'Toàn quyền Web-Admin & CRM-Admin', color: '#7C3AED' },
  web_admin: { label: 'Web-Admin', scope: 'Quản trị Giao diện, UX Builder, SEO, Tài khoản', color: '#2271B1' },
  crm_admin: { label: 'CRM-Admin', scope: 'Chỉ truy cập CRM-Admin (Đơn hàng & PayOS)', color: '#84384B' },
  editor: { label: 'Editor SEO', scope: 'Bài viết, Trang, Media, Sản phẩm (Giới hạn Cài đặt)', color: '#059669' }
};

const RM_MODULES_META = [
  { key: 'content_ai', name: 'Content AI', desc: 'Gợi ý từ khóa, câu hỏi và liên kết nội bộ chuẩn SEO.' },
  { key: 'monitor_404', name: 'Giám sát lỗi 404', desc: 'Ghi nhận các đường dẫn bị lỗi 404 để chuyển hướng kịp thời.' },
  { key: 'image_seo', name: 'SEO Hình ảnh', desc: 'Tự động tối ưu thuộc tính ALT & Title cho hình ảnh hoa viếng.' },
  { key: 'sitemap', name: 'Sơ đồ trang (Sitemap)', desc: 'Tự động tạo XML Sitemap cho Google Search Console.' },
  { key: 'schema', name: 'Schema Templates', desc: 'Chèn dữ liệu có cấu trúc Article / Product / LocalBusiness.' },
  { key: 'local_seo', name: 'SEO Local TP.HCM', desc: 'Tối ưu hiển thị Google Maps & tìm kiếm khu vực TP.HCM.' },
  { key: 'instant_indexing', name: 'Lập chỉ mục tức thì', desc: 'Thông báo trực tiếp bài viết mới tới công cụ tìm kiếm.' },
  { key: 'redirections', name: 'Chuyển hướng 301', desc: 'Quản lý chuyển hướng URL an toàn khi đổi slug.' }
];

function toast(msg, isErr) {
  const el = document.getElementById('wpToast');
  el.textContent = msg;
  el.style.borderLeftColor = isErr ? '#DC2626' : '#16A34A';
  el.style.display = 'block';
  clearTimeout(window._toastT);
  window._toastT = setTimeout(() => { el.style.display = 'none'; }, 3200);
}

function checkAuth() {
  try {
    currentUser = JSON.parse(localStorage.getItem('bs_admin_session') || 'null');
  } catch (e) { currentUser = null; }
  if (!currentUser || !currentUser.role) {
    window.location.href = '/login.html';
    return false;
  }
  const role = currentUser.role.toLowerCase();
  if (!['super_admin', 'web_admin', 'editor'].includes(role)) {
    document.body.innerHTML = `<div style="max-width:460px; margin:80px auto; background:#fff; padding:32px; border-radius:12px; text-align:center; box-shadow:0 10px 30px rgba(0,0,0,0.1);">
      <h2 style="color:#B91C1C; margin-bottom:10px;">Không có quyền truy cập Web-Admin</h2>
      <p style="color:#475569; margin-bottom:20px;">Tài khoản <strong>${currentUser.username}</strong> thuộc vai trò <strong>${role}</strong> chỉ được phân quyền quản trị CRM-Admin.</p>
      <a href="/admin.html" class="wp-btn wp-btn-primary">Đi tới CRM-Admin</a>
      <a href="/login.html?logout=1" class="wp-btn" style="margin-left:8px;">Đổi tài khoản</a>
    </div>`;
    return false;
  }

  document.getElementById('topUserName').textContent = currentUser.full_name || currentUser.username;
  document.getElementById('topUserRole').textContent = ROLE_INFO[role]?.label || role;

  if (role === 'super_admin') {
    document.getElementById('topCrmBtn').style.display = 'inline-flex';
    document.getElementById('navCrmPortal').style.display = 'flex';
  }
  if (role === 'editor') {
    document.getElementById('navSettings').style.display = 'none';
    document.getElementById('navUsers').style.display = 'none';
  }
  return true;
}

function switchTab(tab) {
  document.querySelectorAll('.wp-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.wp-nav-item').forEach(n => n.classList.remove('active'));
  const sec = document.getElementById('sec-' + tab);
  if (sec) sec.classList.add('active');
  const nav = document.querySelector(`.wp-nav-item[data-tab="${tab}"]`);
  if (nav) nav.classList.add('active');

  if (tab === 'dashboard') loadDashboard();
  if (tab === 'ux-builder') populateUxBuilder();
  if (tab === 'posts') loadPosts();
  if (tab === 'media') loadMedia();
  if (tab === 'pages') loadPages();
  if (tab === 'ux-blocks') loadBlocks();
  if (tab === 'comments') loadComments();
  if (tab === 'products') loadProductsAndCats();
  if (tab === 'rank-math') renderRankMath();
  if (tab === 'settings') populateGeneralSettings();
  if (tab === 'users') loadUsers();
}

// 1. DASHBOARD & SETTINGS BOOTSTRAP
async function loadDashboard() {
  const [ov, st] = await Promise.all([
    fetch('/api/cms/overview').then(r => r.json()),
    fetch('/api/cms/settings').then(r => r.json())
  ]);
  if (st.settings) {
    cmsSettings = st.settings;
    if (cmsSettings.site_title) document.getElementById('topSiteName').textContent = cmsSettings.site_title;
  }
  const s = ov.stats || {};
  if (s.pendingReviews > 0) {
    const b = document.getElementById('navCommentCount');
    b.textContent = s.pendingReviews;
    b.style.display = 'inline-block';
  }
  document.getElementById('dashboardKpis').innerHTML = `
    <div class="kpi-card"><div class="kpi-label">Bài viết SEO</div><div class="kpi-val">${s.postsCount || 0}</div></div>
    <div class="kpi-card" style="border-left-color:#16A34A;"><div class="kpi-label">Điểm Rank Math TB</div><div class="kpi-val">${s.avgSeo || 84}/100</div></div>
    <div class="kpi-card" style="border-left-color:#84384B;"><div class="kpi-label">Sản phẩm SKU</div><div class="kpi-val">${s.productsCount || 0}</div></div>
    <div class="kpi-card" style="border-left-color:#D97706;"><div class="kpi-label">Ảnh Thư viện Media</div><div class="kpi-val">${s.mediaCount || 0}</div></div>
  `;
}

// 2. UX BUILDER
async function populateUxBuilder() {
  const st = await fetch('/api/cms/settings').then(r => r.json());
  cmsSettings = st.settings || {};
  document.getElementById('uxSiteTitle').value = cmsSettings.site_title || 'Hoa Viếng Blackstones';
  document.getElementById('uxSiteTagline').value = cmsSettings.site_tagline || 'Gửi trọn lời tưởng nhớ';
  document.getElementById('uxHotline').value = cmsSettings.hotline || '0868 57 67 77';
  document.getElementById('uxPrimaryColor').value = cmsSettings.primary_color || '#84384B';
  document.getElementById('uxPrimaryDark').value = cmsSettings.primary_dark || '#54202D';
  document.getElementById('uxGoldColor').value = cmsSettings.accent_gold || '#D4AF37';

  try {
    const h = JSON.parse(cmsSettings.hero_config || '{}');
    document.getElementById('uxHeroTitle').value = h.title || 'Giảm 10% Cho Đơn Hoa Viếng Đầu Tiên';
    document.getElementById('uxHeroSub').value = h.subtitle || '';
  } catch (e) {}
  try {
    const v = JSON.parse(cmsSettings.sections_visibility || '{}');
    document.getElementById('visCatIcons').checked = v.home_category_icons !== false;
    document.getElementById('visAiBox').checked = v.ai_assistant !== false;
    document.getElementById('visWhyChoose').checked = v.why_choose_us !== false;
    document.getElementById('visReviews').checked = v.customer_reviews !== false;
  } catch (e) {}
}

function setPreviewWidth(w) {
  document.getElementById('uxPreviewFrame').style.width = w;
}
function reloadUxPreview() {
  const pg = document.getElementById('uxPreviewPage').value;
  document.getElementById('uxPreviewFrame').src = pg + (pg.includes('?') ? '&' : '?') + '_v=' + Date.now();
}

async function saveUxBuilderToFrontend() {
  const payload = {
    site_title: document.getElementById('uxSiteTitle').value.trim(),
    site_tagline: document.getElementById('uxSiteTagline').value.trim(),
    hotline: document.getElementById('uxHotline').value.trim(),
    primary_color: document.getElementById('uxPrimaryColor').value,
    primary_dark: document.getElementById('uxPrimaryDark').value,
    accent_gold: document.getElementById('uxGoldColor').value,
    hero_config: {
      title: document.getElementById('uxHeroTitle').value.trim(),
      subtitle: document.getElementById('uxHeroSub').value.trim()
    },
    sections_visibility: {
      home_category_icons: document.getElementById('visCatIcons').checked,
      ai_assistant: document.getElementById('visAiBox').checked,
      why_choose_us: document.getElementById('visWhyChoose').checked,
      customer_reviews: document.getElementById('visReviews').checked
    }
  };
  const r = await fetch('/api/cms/settings', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  }).then(res => res.json());
  if (r.success) {
    cmsSettings = r.settings;
    document.getElementById('topSiteName').textContent = payload.site_title;
    toast('✓ Đã cập nhật giao diện UX Builder ra Frontend!');
    reloadUxPreview();
  }
}

// 3. POSTS & RANK MATH SEO EDITOR
function seoBadgeHtml(score, kw, schema) {
  const sc = Number(score || 75);
  const cls = sc >= 80 ? 'rm-green' : (sc >= 60 ? 'rm-yellow' : 'rm-red');
  return `<span class="rm-badge ${cls}">${sc} / 100</span>
    <div style="font-size:11.5px; color:#50575E; margin-top:4px;">Từ khóa: <strong>${kw || 'Chưa đặt'}</strong><br>Schema: ${schema || 'BlogPosting'}</div>`;
}

async function loadPosts() {
  const r = await fetch('/api/cms/articles').then(res => res.json());
  allPosts = r.articles || [];
  renderPostsTable();
}

function renderPostsTable() {
  const q = (document.getElementById('searchPosts').value || '').toLowerCase();
  const list = allPosts.filter(a => !q || (a.title || '').toLowerCase().includes(q));
  document.getElementById('postsTableBody').innerHTML = list.map(a => `
    <tr>
      <td>
        <a class="wp-row-title" onclick="openPostEditor(${a.id})">${a.title}</a>
        <div class="wp-row-actions">
          <button onclick="openPostEditor(${a.id})">Chỉnh sửa</button> |
          <a href="/article-detail.html?slug=${a.slug}" target="_blank">Xem trên web</a> |
          <button class="del" onclick="deletePost(${a.id})">Xóa bỏ</button>
        </div>
      </td>
      <td>${a.author || 'Web Admin'}</td>
      <td>${a.category || 'Cẩm nang'}</td>
      <td>${a.status === 'draft' ? 'Bản nháp' : 'Đã xuất bản'}<br><small style="color:#64748B;">${(a.created_at || '').slice(0, 10)}</small></td>
      <td>${seoBadgeHtml(a.seo_score, a.seo_keyword, a.schema_type)}</td>
    </tr>
  `).join('');
}

function openPostEditor(id) {
  switchTab('posts');
  document.getElementById('postsListWrap').style.display = 'none';
  document.getElementById('postEditorWrap').style.display = 'block';
  const a = id ? allPosts.find(x => x.id === id) : null;
  document.getElementById('editPostId').value = a ? a.id : '';
  document.getElementById('editPostTitle').value = a ? a.title : '';
  document.getElementById('editPostContent').innerHTML = a ? (a.content || '') : '<p>Nhập nội dung bài viết chuẩn SEO tại đây...</p>';
  document.getElementById('editPostKeyword').value = a ? (a.seo_keyword || '') : '';
  document.getElementById('editPostMetaTitle').value = a ? (a.meta_title || a.title || '') : '';
  document.getElementById('editPostMetaDesc').value = a ? (a.meta_desc || a.excerpt || '') : '';
  document.getElementById('editPostCategory').value = a ? (a.category || 'Cẩm nang') : 'Cẩm nang';
  document.getElementById('editPostStatus').value = a ? (a.status || 'published') : 'published';
  document.getElementById('editPostSchema').value = a ? (a.schema_type || 'BlogPosting') : 'BlogPosting';
  document.getElementById('editPostThumb').value = a ? (a.thumbnail || '/uploads/sku_vong_hoa.jpg') : '/uploads/sku_vong_hoa.jpg';
  updateLiveSeoScore();
}

function closePostEditor() {
  document.getElementById('postEditorWrap').style.display = 'none';
  document.getElementById('postsListWrap').style.display = 'block';
}

function execCmd(cmd, val) {
  document.execCommand(cmd, false, val || null);
  document.getElementById('editPostContent').focus();
}

function insertImageIntoEditor() {
  const url = prompt('Nhập đường dẫn ảnh từ Thư viện Media (VD: /uploads/sku_vong_hoa.jpg):', '/uploads/sku_vong_hoa.jpg');
  if (url) execCmd('insertImage', url);
}

function updateLiveSeoScore() {
  const title = document.getElementById('editPostTitle').value || '';
  const kw = (document.getElementById('editPostKeyword').value || '').trim().toLowerCase();
  const desc = document.getElementById('editPostMetaDesc').value || '';
  const content = (document.getElementById('editPostContent').innerText || '').toLowerCase();
  let score = 35;
  if (title.length >= 25 && title.length <= 70) score += 12; else if (title.length >= 10) score += 6;
  if (desc.length >= 80 && desc.length <= 165) score += 12; else if (desc.length >= 30) score += 6;
  if (kw) {
    if (title.toLowerCase().includes(kw)) score += 15;
    if (desc.toLowerCase().includes(kw)) score += 10;
    if (content.includes(kw)) score += 10;
  }
  if (content.length >= 300) score += 6;
  score = Math.min(100, Math.max(20, score));
  const b = document.getElementById('liveSeoBadge');
  b.textContent = `${score} / 100`;
  b.className = 'rm-badge ' + (score >= 80 ? 'rm-green' : (score >= 60 ? 'rm-yellow' : 'rm-red'));
}

async function savePost() {
  const id = document.getElementById('editPostId').value;
  const payload = {
    title: document.getElementById('editPostTitle').value.trim(),
    content: document.getElementById('editPostContent').innerHTML,
    excerpt: document.getElementById('editPostMetaDesc').value.trim(),
    seo_keyword: document.getElementById('editPostKeyword').value.trim(),
    meta_title: document.getElementById('editPostMetaTitle').value.trim(),
    meta_desc: document.getElementById('editPostMetaDesc').value.trim(),
    category: document.getElementById('editPostCategory').value.trim(),
    status: document.getElementById('editPostStatus').value,
    schema_type: document.getElementById('editPostSchema').value,
    thumbnail: document.getElementById('editPostThumb').value.trim(),
    author: currentUser.full_name || currentUser.username
  };
  if (!payload.title) return toast('Vui lòng nhập tiêu đề bài viết!', true);
  const url = id ? `/api/cms/articles/${id}` : '/api/cms/articles';
  const r = await fetch(url, { method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(res => res.json());
  if (r.success) {
    toast(`✓ Đã lưu bài viết (Điểm SEO: ${r.seo_score}/100)`);
    closePostEditor();
    loadPosts();
  }
}

async function deletePost(id) {
  if (!confirm('Xóa vĩnh viễn bài viết này?')) return;
  await fetch(`/api/cms/articles/${id}`, { method: 'DELETE' });
  toast('Đã xóa bài viết.');
  loadPosts();
}

// 4. MEDIA LIBRARY
async function loadMedia() {
  const r = await fetch('/api/cms/media').then(res => res.json());
  allMedia = r.files || [];
  renderMediaGrid();
}

function renderMediaGrid() {
  const q = (document.getElementById('searchMedia').value || '').toLowerCase();
  const list = allMedia.filter(f => !q || f.name.toLowerCase().includes(q));
  document.getElementById('mediaGrid').innerHTML = list.map(f => `
    <div class="media-tile">
      <img src="${f.url}" alt="${f.name}" loading="lazy">
      <div class="media-tile-meta">
        <div class="media-tile-name" title="${f.name}">${f.name}</div>
        <div style="display:flex; gap:6px;">
          <button class="wp-btn" style="padding:3px 7px; font-size:11px; flex:1; justify-content:center;" onclick="navigator.clipboard.writeText('${f.url}'); toast('Đã chép URL: ${f.url}')">Chép URL</button>
          <button class="wp-btn wp-btn-danger" style="padding:3px 7px; font-size:11px;" onclick="deleteMedia('${f.name}')"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>
    </div>
  `).join('');
}

function uploadMediaFile(inp) {
  const file = inp.files && inp.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async function () {
    const r = await fetch('/api/cms/media', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name, dataUrl: reader.result })
    }).then(res => res.json());
    if (r.success) {
      toast('✓ Đã tải ảnh lên Thư viện: ' + r.url);
      inp.value = '';
      loadMedia();
    } else {
      toast(r.error || 'Lỗi tải ảnh', true);
    }
  };
  reader.readAsDataURL(file);
}

async function deleteMedia(name) {
  if (!confirm(`Xóa tệp ảnh ${name}?`)) return;
  await fetch('/api/cms/media?name=' + encodeURIComponent(name), { method: 'DELETE' });
  toast('Đã xóa ảnh khỏi Thư viện.');
  loadMedia();
}

// 5. PAGES
async function loadPages() {
  const r = await fetch('/api/cms/pages').then(res => res.json());
  allPages = r.pages || [];
  document.getElementById('pagesTableBody').innerHTML = allPages.map(p => `
    <tr>
      <td>
        <a class="wp-row-title" onclick="openPageModal(${p.id})">${p.title}</a>
        <div class="wp-row-actions">
          <button onclick="openPageModal(${p.id})">Chỉnh sửa</button> |
          <a href="/ux-builder.html?page=/${p.slug === 'trang-chu' ? '' : p.slug + '.html'}">Mở UX Builder</a> |
          <button class="del" onclick="deletePage(${p.id})">Xóa</button>
        </div>
      </td>
      <td><code>/${p.slug}</code></td>
      <td>${p.author || 'Web Admin'}</td>
      <td>${p.status === 'draft' ? 'Bản nháp' : 'Đã xuất bản'}</td>
      <td>${seoBadgeHtml(p.seo_score, p.seo_keyword, p.schema_type)}</td>
    </tr>
  `).join('');
}

function openPageModal(id) {
  const p = id ? allPages.find(x => x.id === id) : {};
  openModal(id ? 'Chỉnh sửa Trang' : 'Thêm Trang Mới', `
    <div style="display:grid; gap:12px;">
      <label><strong>Tiêu đề trang</strong><input class="wp-input" id="mPageTitle" style="max-width:100%;" value="${(p.title || '').replace(/"/g, '&quot;')}"></label>
      <label><strong>Slug (URL)</strong><input class="wp-input" id="mPageSlug" style="max-width:100%;" value="${p.slug || ''}"></label>
      <label><strong>Từ khóa SEO (Rank Math)</strong><input class="wp-input" id="mPageKw" style="max-width:100%;" value="${p.seo_keyword || ''}"></label>
      <label><strong>Meta Description</strong><textarea class="wp-textarea" id="mPageDesc" style="min-height:60px;">${p.meta_desc || ''}</textarea></label>
      <label><strong>Nội dung HTML / UX Content</strong><textarea class="wp-textarea" id="mPageHtml" style="min-height:140px;">${p.content_html || ''}</textarea></label>
      <button class="wp-btn wp-btn-primary" onclick="savePage(${id || 'null'})">Lưu Trang</button>
    </div>
  `);
}

async function savePage(id) {
  const payload = {
    title: document.getElementById('mPageTitle').value.trim(),
    slug: document.getElementById('mPageSlug').value.trim(),
    seo_keyword: document.getElementById('mPageKw').value.trim(),
    meta_desc: document.getElementById('mPageDesc').value.trim(),
    content_html: document.getElementById('mPageHtml').value
  };
  const url = id ? `/api/cms/pages/${id}` : '/api/cms/pages';
  await fetch(url, { method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  closeModal();
  toast('✓ Đã lưu trang!');
  loadPages();
}
async function deletePage(id) {
  if (!confirm('Xóa trang này?')) return;
  await fetch(`/api/cms/pages/${id}`, { method: 'DELETE' });
  loadPages();
}

// 6. UX BLOCKS
async function loadBlocks() {
  const r = await fetch('/api/cms/ux-blocks').then(res => res.json());
  allBlocks = r.blocks || [];
  document.getElementById('blocksTableBody').innerHTML = allBlocks.map(b => `
    <tr>
      <td><strong>${b.title}</strong></td>
      <td><input class="wp-input" readonly value='[block id="${b.block_key}"]' style="max-width:280px; font-family:monospace; font-size:12px;" onclick="this.select(); navigator.clipboard.writeText(this.value); toast('Đã sao chép shortcode!');"></td>
      <td>${b.section_target}</td>
      <td>${b.is_visible ? '<span class="rm-badge rm-green">Hiển thị</span>' : '<span class="rm-badge rm-red">Đang ẩn</span>'}</td>
      <td>
        <button class="wp-btn" onclick="openBlockModal(${b.id})">Sửa</button>
        <button class="wp-btn wp-btn-danger" onclick="deleteBlock(${b.id})">Xóa</button>
      </td>
    </tr>
  `).join('');
}

function openBlockModal(id) {
  const b = id ? allBlocks.find(x => x.id === id) : { is_visible: 1, section_target: 'index.html', config_json: '{}' };
  openModal(id ? 'Chỉnh sửa UX Block' : 'Thêm UX Block', `
    <div style="display:grid; gap:12px;">
      <label><strong>Tên khối (Title)</strong><input class="wp-input" id="mBlkTitle" style="max-width:100%;" value="${(b.title || '').replace(/"/g, '&quot;')}"></label>
      <label><strong>Mã Shortcode (Block Key)</strong><input class="wp-input" id="mBlkKey" style="max-width:100%;" value="${b.block_key || ''}" ${id ? 'readonly' : ''}></label>
      <label><strong>Trang áp dụng</strong><input class="wp-input" id="mBlkTarget" style="max-width:100%;" value="${b.section_target || 'index.html'}"></label>
      <label><input type="checkbox" id="mBlkVis" ${b.is_visible ? 'checked' : ''}> Hiển thị trên Frontend</label>
      <label><strong>Cấu hình JSON khối</strong><textarea class="wp-textarea" id="mBlkJson" style="font-family:monospace;">${b.config_json || '{}'}</textarea></label>
      <button class="wp-btn wp-btn-primary" onclick="saveBlock(${id || 'null'})">Lưu UX Block</button>
    </div>
  `);
}
async function saveBlock(id) {
  const payload = {
    title: document.getElementById('mBlkTitle').value.trim(),
    block_key: document.getElementById('mBlkKey').value.trim(),
    section_target: document.getElementById('mBlkTarget').value.trim(),
    is_visible: document.getElementById('mBlkVis').checked ? 1 : 0,
    config_json: document.getElementById('mBlkJson').value
  };
  const url = id ? `/api/cms/ux-blocks/${id}` : '/api/cms/ux-blocks';
  await fetch(url, { method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  closeModal();
  toast('✓ Đã lưu UX Block!');
  loadBlocks();
}
async function deleteBlock(id) {
  if (!confirm('Xóa UX Block này?')) return;
  await fetch(`/api/cms/ux-blocks/${id}`, { method: 'DELETE' });
  loadBlocks();
}

// 7. COMMENTS / REVIEWS
async function loadComments() {
  const r = await fetch('/api/cms/comments').then(res => res.json());
  allComments = r.comments || [];
  document.getElementById('commentsTableBody').innerHTML = allComments.map(c => `
    <tr>
      <td><strong>${c.customer_name || 'Khách hàng'}</strong><br><small style="color:#64748B;">${c.order_code || ''}</small></td>
      <td>${c.comment || ''}</td>
      <td>${'★'.repeat(c.rating || 5)}</td>
      <td>${c.is_approved ? '<span class="rm-badge rm-green">Đang hiện</span>' : '<span class="rm-badge rm-yellow">Chờ duyệt</span>'}</td>
      <td>
        <button class="wp-btn" onclick="toggleComment(${c.id}, ${c.is_approved ? 0 : 1})">${c.is_approved ? 'Ẩn' : 'Duyệt'}</button>
        <button class="wp-btn wp-btn-danger" onclick="deleteComment(${c.id})">Xóa</button>
      </td>
    </tr>
  `).join('');
}
async function toggleComment(id, val) {
  await fetch(`/api/cms/comments/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ is_approved: val }) });
  toast(val ? 'Đã duyệt hiển thị bình luận.' : 'Đã ẩn bình luận.');
  loadComments();
}
async function deleteComment(id) {
  if (!confirm('Xóa bình luận này?')) return;
  await fetch(`/api/cms/comments/${id}`, { method: 'DELETE' });
  loadComments();
}

// 8. PRODUCTS & CATEGORIES
async function loadProductsAndCats() {
  const [pr, cr] = await Promise.all([
    fetch('/api/cms/products').then(r => r.json()),
    fetch('/api/cms/categories').then(r => r.json())
  ]);
  allProducts = pr.products || [];
  allCategories = cr.categories || [];
  document.getElementById('categoriesPillsWrap').innerHTML = allCategories.map(c => `
    <span style="background:#F0F6FC; border:1px solid #C3C4C7; padding:6px 12px; border-radius:20px; font-size:12.5px; font-weight:600;">
      ${c.name} <small style="color:#2271B1;">(${c.product_count || 0})</small>
    </span>
  `).join('');
  renderProductsTable();
}

function renderProductsTable() {
  const q = (document.getElementById('searchProducts').value || '').toLowerCase();
  const list = allProducts.filter(p => !q || (p.name || '').toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q));
  document.getElementById('productsTableBody').innerHTML = list.map(p => `
    <tr>
      <td><img src="${p.image || '/uploads/sku_vong_hoa.jpg'}" style="width:46px; height:46px; object-fit:cover; border-radius:4px;"></td>
      <td><a class="wp-row-title" onclick="openProductEditorFull(${p.id})">${p.name}</a></td>
      <td><code>${p.sku || '-'}</code></td>
      <td><strong>${Number(p.price || 0).toLocaleString()}đ</strong><br><small style="text-decoration:line-through; color:#64748B;">${Number(p.original_price || 0).toLocaleString()}đ</small></td>
      <td>${p.category_id}</td>
      <td>
        <button class="wp-btn" onclick="openProductEditorFull(${p.id})">Sửa</button>
        <button class="wp-btn wp-btn-danger" onclick="deleteProduct(${p.id})">Xóa</button>
      </td>
    </tr>
  `).join('');
}

function openProductModal(id) {
  const p = id ? allProducts.find(x => x.id === id) : { category_id: 'ke-hoa', image: '/uploads/sku_vong_hoa.jpg', price: 1500000, original_price: 1850000 };
  const catOpts = allCategories.map(c => `<option value="${c.id}" ${c.id === p.category_id ? 'selected' : ''}>${c.name}</option>`).join('');
  openModal(id ? 'Chỉnh sửa Sản phẩm' : 'Thêm Sản phẩm mới', `
    <div style="display:grid; gap:12px;">
      <label><strong>Tên sản phẩm</strong><input class="wp-input" id="mProdName" style="max-width:100%;" value="${(p.name || '').replace(/"/g, '&quot;')}"></label>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        <label><strong>Mã SKU</strong><input class="wp-input" id="mProdSku" value="${p.sku || ''}"></label>
        <label><strong>Danh mục</strong><select class="wp-select" id="mProdCat">${catOpts}</select></label>
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        <label><strong>Giá bán (VNĐ)</strong><input type="number" class="wp-input" id="mProdPrice" value="${p.price || 0}"></label>
        <label><strong>Giá gốc (VNĐ)</strong><input type="number" class="wp-input" id="mProdOrig" value="${p.original_price || 0}"></label>
      </div>
      <label><strong>Ảnh sản phẩm (URL)</strong><input class="wp-input" id="mProdImg" style="max-width:100%;" value="${p.image || '/uploads/sku_vong_hoa.jpg'}"></label>
      <label><strong>Mô tả ngắn</strong><textarea class="wp-textarea" id="mProdDesc" style="min-height:70px;">${p.short_desc || ''}</textarea></label>
      <button class="wp-btn wp-btn-primary" onclick="saveProduct(${id || 'null'})">Lưu Sản Phẩm</button>
    </div>
  `);
}

async function saveProduct(id) {
  const payload = {
    name: document.getElementById('mProdName').value.trim(),
    sku: document.getElementById('mProdSku').value.trim(),
    category_id: document.getElementById('mProdCat').value,
    price: Number(document.getElementById('mProdPrice').value || 0),
    original_price: Number(document.getElementById('mProdOrig').value || 0),
    image: document.getElementById('mProdImg').value.trim(),
    short_desc: document.getElementById('mProdDesc').value.trim(),
    is_active: 1
  };
  const url = id ? `/api/cms/products/${id}` : '/api/cms/products';
  await fetch(url, { method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  closeModal();
  toast('✓ Đã lưu sản phẩm & đồng bộ ra cửa hàng!');
  loadProductsAndCats();
}

async function deleteProduct(id) {
  if (!confirm('Xóa sản phẩm này khỏi cửa hàng?')) return;
  await fetch(`/api/cms/products/${id}`, { method: 'DELETE' });
  loadProductsAndCats();
}

async function addNewCategory() {
  const name = prompt('Nhập tên danh mục mới:');
  if (!name) return;
  await fetch('/api/cms/categories', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
  toast('✓ Đã thêm danh mục mới!');
  loadProductsAndCats();
}

// 9. RANK MATH SEO MODULES
async function renderRankMath() {
  const st = await fetch('/api/cms/settings').then(r => r.json());
  cmsSettings = st.settings || {};
  let mods = {}, meta = {};
  try { mods = JSON.parse(cmsSettings.rankmath_modules || '{}'); } catch (e) {}
  try { meta = JSON.parse(cmsSettings.rankmath_meta || '{}'); } catch (e) {}
  document.getElementById('rmHomeTitle').value = meta.home_title || '';
  document.getElementById('rmHomeDesc').value = meta.home_desc || '';
  document.getElementById('rmDefaultSchema').value = meta.default_schema || 'Article';

  document.getElementById('rmModulesGrid').innerHTML = RM_MODULES_META.map(m => `
    <div class="rm-module-card">
      <div>
        <div style="font-weight:800; font-size:14.5px; margin-bottom:6px; color:#1D2327;">${m.name}</div>
        <div style="font-size:12.5px; color:#50575E; line-height:1.5;">${m.desc}</div>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; padding-top:10px; border-top:1px solid #F0F0F1;">
        <span style="font-size:12px; color:#2271B1; font-weight:600;">Trạng thái</span>
        <label class="rm-switch">
          <input type="checkbox" data-rm-mod="${m.key}" ${mods[m.key] !== false ? 'checked' : ''}>
          <span class="rm-slider"></span>
        </label>
      </div>
    </div>
  `).join('');
}

async function saveRankMathSettings() {
  const mods = {};
  document.querySelectorAll('[data-rm-mod]').forEach(el => { mods[el.dataset.rmMod] = el.checked; });
  const meta = {
    home_title: document.getElementById('rmHomeTitle').value.trim(),
    home_desc: document.getElementById('rmHomeDesc').value.trim(),
    default_schema: document.getElementById('rmDefaultSchema').value
  };
  await fetch('/api/cms/settings', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rankmath_modules: mods, rankmath_meta: meta })
  });
  toast('✓ Đã lưu cấu hình Rank Math SEO!');
}

// 10. GENERAL SETTINGS
async function populateGeneralSettings() {
  const st = await fetch('/api/cms/settings').then(r => r.json());
  cmsSettings = st.settings || {};
  document.getElementById('setSiteTitle').value = cmsSettings.site_title || '';
  document.getElementById('setSiteTagline').value = cmsSettings.site_tagline || '';
  document.getElementById('setSiteIcon').value = cmsSettings.site_icon || '/uploads/sku_vong_hoa.jpg';
  document.getElementById('setSiteIconPreview').src = cmsSettings.site_icon || '/uploads/sku_vong_hoa.jpg';
  document.getElementById('setSiteUrl').value = cmsSettings.site_url || '';
  document.getElementById('setAdminEmail').value = cmsSettings.admin_email || '';
  document.getElementById('setHotline').value = cmsSettings.hotline || '';
  document.getElementById('setAddress').value = cmsSettings.address || '';
  document.getElementById('setLanguage').value = cmsSettings.site_language || 'vi';
  document.getElementById('setDefaultRole').value = cmsSettings.default_role || 'editor';
}

async function saveGeneralSettings() {
  const payload = {
    site_title: document.getElementById('setSiteTitle').value.trim(),
    site_tagline: document.getElementById('setSiteTagline').value.trim(),
    site_icon: document.getElementById('setSiteIcon').value.trim(),
    site_url: document.getElementById('setSiteUrl').value.trim(),
    admin_email: document.getElementById('setAdminEmail').value.trim(),
    hotline: document.getElementById('setHotline').value.trim(),
    address: document.getElementById('setAddress').value.trim(),
    site_language: document.getElementById('setLanguage').value,
    default_role: document.getElementById('setDefaultRole').value
  };
  const r = await fetch('/api/cms/settings', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  }).then(res => res.json());
  if (r.success) {
    document.getElementById('topSiteName').textContent = payload.site_title;
    toast('✓ Đã lưu Cài đặt tổng quan & đồng bộ ra Frontend!');
  }
}

// 11. USERS & RBAC
async function loadUsers() {
  const r = await fetch('/api/cms/users').then(res => res.json());
  allUsers = r.users || [];
  document.getElementById('usersTableBody').innerHTML = allUsers.map(u => {
    const ri = ROLE_INFO[u.role] || { label: u.role, scope: 'Quyền vận hành CRM', color: '#475569' };
    return `<tr>
      <td><strong>${u.username}</strong></td>
      <td>${u.full_name || ''}</td>
      <td>${u.email || '-'}</td>
      <td><span class="rm-badge" style="background:${ri.color};">${ri.label}</span></td>
      <td style="font-size:12px; color:#50575E;">${ri.scope}</td>
      <td>
        <button class="wp-btn" onclick="openUserModal(${u.id})">Sửa</button>
        ${u.username !== 'superadmin' ? `<button class="wp-btn wp-btn-danger" onclick="deleteUser(${u.id})">Xóa</button>` : ''}
      </td>
    </tr>`;
  }).join('');
}

function openUserModal(id) {
  const u = id ? allUsers.find(x => x.id === id) : { role: 'web_admin' };
  openModal(id ? 'Sửa tài khoản & Phân quyền' : 'Thêm tài khoản mới', `
    <div style="display:grid; gap:12px;">
      <label><strong>Tên đăng nhập (Username)</strong><input class="wp-input" id="mUsrName" value="${u.username || ''}" ${id ? 'readonly' : ''}></label>
      <label><strong>Họ và tên</strong><input class="wp-input" id="mUsrFull" value="${u.full_name || ''}"></label>
      <label><strong>Email</strong><input class="wp-input" id="mUsrEmail" value="${u.email || ''}"></label>
      <label><strong>Mật khẩu ${id ? '(Để trống nếu không đổi)' : '(Bắt buộc)'}</strong><input type="password" class="wp-input" id="mUsrPass" placeholder="Nhập mật khẩu..."></label>
      <label><strong>Vai trò phân quyền</strong>
        <select class="wp-select" id="mUsrRole">
          <option value="super_admin" ${u.role === 'super_admin' ? 'selected' : ''}>Super Admin (Toàn quyền Web-Admin + CRM-Admin)</option>
          <option value="web_admin" ${u.role === 'web_admin' ? 'selected' : ''}>Web-Admin (Quản trị Giao diện, UX Builder, SEO)</option>
          <option value="crm_admin" ${u.role === 'crm_admin' ? 'selected' : ''}>CRM-Admin (Quản trị Đơn hàng, PayOS, CRM)</option>
          <option value="editor" ${u.role === 'editor' ? 'selected' : ''}>Editor SEO (Bài viết, Trang, Thư viện)</option>
        </select>
      </label>
      <button class="wp-btn wp-btn-primary" onclick="saveUser(${id || 'null'})">Lưu Tài Khoản</button>
    </div>
  `);
}

async function saveUser(id) {
  const payload = {
    username: document.getElementById('mUsrName').value.trim(),
    full_name: document.getElementById('mUsrFull').value.trim(),
    email: document.getElementById('mUsrEmail').value.trim(),
    password: document.getElementById('mUsrPass').value,
    role: document.getElementById('mUsrRole').value
  };
  const url = id ? `/api/cms/users/${id}` : '/api/cms/users';
  const r = await fetch(url, { method: id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).then(res => res.json());
  if (r.success) {
    closeModal();
    toast('✓ Đã cập nhật tài khoản phân quyền!');
    loadUsers();
  } else {
    toast(r.error || 'Lỗi lưu tài khoản', true);
  }
}

async function deleteUser(id) {
  if (!confirm('Xóa tài khoản này?')) return;
  await fetch(`/api/cms/users/${id}`, { method: 'DELETE' });
  loadUsers();
}

// MODAL HELPERS
function openModal(title, html) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = html;
  document.getElementById('genericModal').style.display = 'flex';
}
function closeModal() {
  document.getElementById('genericModal').style.display = 'none';
}

document.addEventListener('DOMContentLoaded', function () {
  if (checkAuth()) {
    loadDashboard();
  }
});
