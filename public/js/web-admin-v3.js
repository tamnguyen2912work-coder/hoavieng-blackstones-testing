// web-admin-v3.js - Dashboard Traffic/Performance/Backlinks, Full SEO Post Editor, Flatsome Suite, Comments Moderation & WP 2-Col Nested Menu Builder
let commentFilterState = 'all';
let draggedMenuIdx = null;

// 1. DASHBOARD PERFORMANCE, TRAFFIC CHART & BACKLINKS
const _origLoadDashboard = window.loadDashboard;
window.loadDashboard = async function () {
  await _origLoadDashboard();
  try {
    const r = await fetch('/api/cms/analytics').then(res => res.json());
    if (!r.success || !r.analytics) return;
    const a = r.analytics;

    document.getElementById('statTotalViews').textContent = Number(a.totalViews || 0).toLocaleString();
    document.getElementById('statTotalVisitors').textContent = Number(a.totalVisitors || 0).toLocaleString();
    document.getElementById('statTotalOrganic').textContent = Number(a.totalOrganic || 0).toLocaleString();
    document.getElementById('dashBacklinksCount').textContent = a.backlinksCount || 0;
    document.getElementById('dashDomainsCount').textContent = a.referringDomains || 0;

    // 7-day bar chart
    const maxV = Math.max(...(a.days || []).map(d => d.views || 1), 100);
    document.getElementById('trafficBarChart').innerHTML = (a.days || []).map(d => {
      const h = Math.max(18, Math.round((d.views / maxV) * 120));
      return `<div class="perf-bar-col" title="${d.day}: ${d.views} lượt xem">
        <span style="font-size:11px; font-weight:700; color:#2563EB;">${d.views}</span>
        <div class="perf-bar-fill" style="height:${h}px;"></div>
        <span style="font-size:10.5px; color:#64748B;">${d.day.slice(5)}</span>
      </div>`;
    }).join('');

    // Core Web Vitals & Speed
    const p = a.performance || {};
    document.getElementById('perfVitalsBox').innerHTML = `
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        <div style="background:#ECFDF5; border:1px solid #A7F3D0; border-radius:10px; padding:12px; text-align:center;">
          <div style="font-size:11.5px; color:#047857; font-weight:700;">Tốc độ Desktop</div>
          <div style="font-size:26px; font-weight:800; color:#059669;">${p.desktopScore || 96}/100</div>
        </div>
        <div style="background:#EFF6FF; border:1px solid #BFDBFE; border-radius:10px; padding:12px; text-align:center;">
          <div style="font-size:11.5px; color:#1D4ED8; font-weight:700;">Tốc độ Mobile</div>
          <div style="font-size:26px; font-weight:800; color:#2563EB;">${p.mobileScore || 92}/100</div>
        </div>
      </div>
      <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:8px; text-align:center; font-size:12px;">
        <div style="background:#F8FAFC; padding:8px; border-radius:8px; border:1px solid #E2E8F0;"><strong style="color:#16A34A;">${p.lcp || '1.1s'}</strong><br><small style="color:#64748B;">LCP</small></div>
        <div style="background:#F8FAFC; padding:8px; border-radius:8px; border:1px solid #E2E8F0;"><strong style="color:#16A34A;">${p.cls || '0.02'}</strong><br><small style="color:#64748B;">CLS</small></div>
        <div style="background:#F8FAFC; padding:8px; border-radius:8px; border:1px solid #E2E8F0;"><strong style="color:#2563EB;">${p.ttfb || '140ms'}</strong><br><small style="color:#64748B;">TTFB</small></div>
      </div>
      <div style="font-size:12px; color:#475569;">Backlink Dofollow: <strong>${a.dofollowCount || 0}</strong> / ${a.backlinksCount || 0} liên kết trỏ về.</div>
    `;

    // Backlinks table
    document.getElementById('backlinksTableBody').innerHTML = (a.backlinks || []).map(b => `
      <tr>
        <td><a href="${b.source_url}" target="_blank" style="color:#2563EB; font-weight:700; text-decoration:none;">${b.source_domain}</a></td>
        <td>${b.anchor_text}</td>
        <td><code>${b.target_url}</code></td>
        <td><span class="rm-badge ${b.link_type === 'Dofollow' ? 'rm-green' : 'rm-yellow'}">${b.link_type}</span></td>
        <td><strong>${b.dr_score}</strong></td>
        <td><button class="wp-btn wp-btn-danger" style="padding:3px 8px; font-size:11px;" onclick="deleteBacklink(${b.id})">Xóa</button></td>
      </tr>
    `).join('');
  } catch (e) {}
};

window.openBacklinkModal = function () {
  openModal('Thêm Backlink Theo Dõi SEO', `
    <div style="display:grid; gap:12px;">
      <label><strong>URL trang đặt Backlink</strong><input class="wp-input" id="mBlUrl" placeholder="https://baochi.vn/bai-viet-hoa-vieng"></label>
      <label><strong>Anchor Text</strong><input class="wp-input" id="mBlAnchor" placeholder="Hoa Viếng Blackstones"></label>
      <label><strong>Trang đích trên website</strong><input class="wp-input" id="mBlTarget" value="/"></label>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
        <label><strong>Loại liên kết</strong><select class="wp-select" id="mBlType"><option value="Dofollow">Dofollow</option><option value="Nofollow">Nofollow</option></select></label>
        <label><strong>Điểm DR (0-100)</strong><input type="number" class="wp-input" id="mBlDr" value="55"></label>
      </div>
      <button class="wp-btn wp-btn-primary" onclick="saveBacklink()">Lưu Backlink</button>
    </div>
  `);
};
window.saveBacklink = async function () {
  await fetch('/api/cms/backlinks', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source_url: document.getElementById('mBlUrl').value.trim(),
      anchor_text: document.getElementById('mBlAnchor').value.trim(),
      target_url: document.getElementById('mBlTarget').value.trim(),
      link_type: document.getElementById('mBlType').value,
      dr_score: Number(document.getElementById('mBlDr').value || 50)
    })
  });
  closeModal();
  toast('✓ Đã thêm Backlink vào danh sách theo dõi!');
  loadDashboard();
};
window.deleteBacklink = async function (id) {
  await fetch(`/api/cms/backlinks/${id}`, { method: 'DELETE' });
  loadDashboard();
};

// 2. ENHANCED FULL-PAGE SEO POST EDITOR (SERP PREVIEW + MEDIA PICKER)
const _origOpenPostEditor = window.openPostEditor;
window.openPostEditor = function (id) {
  _origOpenPostEditor(id);
  const a = id ? allPosts.find(x => x.id === id) : null;
  const thumb = a ? (a.thumbnail || '/uploads/sku_vong_hoa.jpg') : '/uploads/sku_vong_hoa.jpg';
  const prev = document.getElementById('editPostThumbPreview');
  if (prev) prev.src = thumb;
  const slugEl = document.getElementById('editPostSlugPreview');
  if (slugEl) slugEl.textContent = a ? (a.slug || 'bai-viet') : 'bai-viet-moi';
  const linkEl = document.getElementById('postLivePreviewLink');
  if (linkEl) linkEl.href = a ? `/article-detail.html?slug=${a.slug}` : '/tin-tuc.html';
  updatePostSerpPreview();
};

const _origUpdateLiveSeo = window.updateLiveSeoScore;
window.updateLiveSeoScore = function () {
  _origUpdateLiveSeo();
  updatePostSerpPreview();
};

function updatePostSerpPreview() {
  const t = document.getElementById('editPostMetaTitle')?.value || document.getElementById('editPostTitle')?.value || 'Tiêu đề bài viết SEO';
  const d = document.getElementById('editPostMetaDesc')?.value || 'Mô tả SEO chuẩn mực giúp tăng thứ hạng tìm kiếm trên Google...';
  const st = document.getElementById('serpPostTitle');
  const sd = document.getElementById('serpPostDesc');
  if (st) st.textContent = t + ' | Hoa Viếng Blackstones';
  if (sd) sd.textContent = d;
}

window.pickPostFeaturedImage = function () {
  openWpMediaSelectModal(url => {
    document.getElementById('editPostThumb').value = url;
    document.getElementById('editPostThumbPreview').src = url;
  });
};
window.pickPostMediaIntoEditor = function () {
  openWpMediaSelectModal(url => {
    document.getElementById('editPostContent').focus();
    document.execCommand('insertHTML', false, `<p><img src="${url}" style="max-width:100%; border-radius:10px; margin:12px 0;"></p>`);
  });
};

// 3. FLATSOME THEME OPTIONS MULTI-TAB SWITCHER
window.switchFlTab = function (pane, el) {
  document.querySelectorAll('.fl-pane').forEach(p => p.style.display = 'none');
  const target = document.getElementById('flPane-' + pane);
  if (target) target.style.display = 'block';
  document.querySelectorAll('#flOptTabs .fl-tab').forEach(t => {
    t.style.background = 'transparent'; t.style.color = '#475569'; t.style.fontWeight = '600';
  });
  if (el) {
    el.style.background = '#2563EB'; el.style.color = '#FFFFFF'; el.style.fontWeight = '700';
  }
};

// 4. COMMENTS MODERATION (DUYỆT / TỪ CHỐI / PHẢN HỒI TỪ SHOP)
window.filterComments = function (st, btn) {
  commentFilterState = st;
  document.querySelectorAll('#commentFilterBtns button').forEach(b => b.classList.remove('wp-btn-primary'));
  if (btn) btn.classList.add('wp-btn-primary');
  renderCommentsFiltered();
};

window.loadComments = async function () {
  const r = await fetch('/api/cms/comments').then(res => res.json());
  allComments = r.comments || [];
  renderCommentsFiltered();
};

function renderCommentsFiltered() {
  const list = allComments.filter(c => {
    const st = c.status || (c.is_approved ? 'approved' : 'pending');
    return commentFilterState === 'all' || st === commentFilterState;
  });
  document.getElementById('commentsTableBody').innerHTML = list.length ? list.map(c => {
    const st = c.status || (c.is_approved ? 'approved' : 'pending');
    const badge = st === 'approved' ? '<span class="rm-badge rm-green">Đã duyệt</span>' : (st === 'rejected' ? '<span class="rm-badge rm-red">Đã từ chối</span>' : '<span class="rm-badge rm-yellow">Chờ duyệt</span>');
    return `<tr>
      <td><strong>${c.customer_name || 'Khách hàng'}</strong><br><small style="color:#64748B;">${c.order_code || 'Khách Website'}</small></td>
      <td>
        <div>${c.comment || ''}</div>
        ${c.admin_reply ? `<div style="margin-top:6px; padding:6px 10px; background:#EFF6FF; border-left:3px solid #2563EB; border-radius:4px; font-size:12px;"><strong>Phản hồi Blackstones:</strong> ${c.admin_reply}</div>` : ''}
      </td>
      <td style="color:#EAB308;">${'★'.repeat(c.rating || 5)}</td>
      <td>${badge}</td>
      <td>
        <div style="display:flex; gap:5px; flex-wrap:wrap;">
          <button class="wp-btn" style="padding:4px 9px; font-size:11.5px; color:#16A34A; border-color:#86EFAC;" onclick="moderateComment(${c.id},'approved')"><i class="fa-solid fa-check"></i> Duyệt</button>
          <button class="wp-btn" style="padding:4px 9px; font-size:11.5px; color:#D97706; border-color:#FCD34D;" onclick="moderateComment(${c.id},'rejected')"><i class="fa-solid fa-ban"></i> Từ chối</button>
          <button class="wp-btn" style="padding:4px 9px; font-size:11.5px;" onclick="replyComment(${c.id})"><i class="fa-solid fa-reply"></i> Trả lời</button>
          <button class="wp-btn wp-btn-danger" style="padding:4px 8px; font-size:11.5px;" onclick="deleteComment(${c.id})"><i class="fa-solid fa-trash"></i></button>
        </div>
      </td>
    </tr>`;
  }).join('') : '<tr><td colspan="5" style="text-align:center; padding:24px; color:#64748B;">Không có bình luận nào trong mục này.</td></tr>';
}

window.moderateComment = async function (id, status) {
  await fetch(`/api/cms/comments/${id}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, is_approved: status === 'approved' ? 1 : 0 })
  });
  toast(status === 'approved' ? '✓ Đã duyệt hiển thị bình luận trên website!' : 'Đã từ chối / ẩn bình luận này.');
  loadComments();
};

window.replyComment = async function (id) {
  const c = allComments.find(x => x.id === id);
  const reply = prompt('Nhập nội dung phản hồi từ Hoa Viếng Blackstones:', c?.admin_reply || 'Cảm ơn quý khách đã tin tưởng sử dụng dịch vụ Hoa Viếng Blackstones.');
  if (reply === null) return;
  await fetch(`/api/cms/comments/${id}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'approved', is_approved: 1, admin_reply: reply.trim() })
  });
  toast('✓ Đã gửi phản hồi và duyệt bình luận!');
  loadComments();
};

// 5. WORDPRESS 2-COLUMN DRAG & DROP NESTED MENU BUILDER
window.loadMenus = async function () {
  const [mr, pr, cr] = await Promise.all([
    fetch('/api/cms/menus').then(r => r.json()),
    fetch('/api/cms/pages').then(r => r.json()),
    fetch('/api/cms/categories').then(r => r.json())
  ]);
  allMenus = mr.menus || [];

  // Populate left column Pages & Categories checkboxes
  document.getElementById('wpMenuAddPages').innerHTML = (pr.pages || []).map(p => `
    <label style="display:flex; gap:8px; align-items:center; font-size:12.5px; cursor:pointer;">
      <input type="checkbox" class="wp-add-page-cb" data-label="${p.title.split('—')[0].trim()}" data-url="/${p.slug === 'trang-chu' ? '' : p.slug + '.html'}">
      <span>${p.title.split('—')[0].trim()}</span>
    </label>
  `).join('');

  document.getElementById('wpMenuAddCats').innerHTML = (cr.categories || []).map(c => `
    <label style="display:flex; gap:8px; align-items:center; font-size:12.5px; cursor:pointer;">
      <input type="checkbox" class="wp-add-cat-cb" data-label="${c.name}" data-url="/category.html?category=${c.id}">
      <span>${c.name}</span>
    </label>
  `).join('');

  renderWpMenuStructure();
};

function renderWpMenuStructure() {
  const wrap = document.getElementById('wpMenuStructureList');
  wrap.innerHTML = allMenus.map((m, idx) => {
    const isSub = Number(m.parent_id || 0) > 0;
    return `
      <div class="wp-menu-item-card ${isSub ? 'sub-item' : ''}" draggable="true"
        ondragstart="draggedMenuIdx=${idx}"
        ondragover="event.preventDefault()"
        ondrop="onDropMenuItem(${idx})">
        <div class="wp-menu-item-head" onclick="toggleMenuCardBody(${idx})">
          <div style="display:flex; align-items:center; gap:8px;">
            <i class="fa-solid fa-grip-vertical" style="color:#94A3B8;"></i>
            <strong>${m.label}</strong>
            ${isSub ? '<span style="font-size:11px; color:#2563EB; font-style:italic;">mục phụ</span>' : ''}
          </div>
          <div style="display:flex; align-items:center; gap:8px;" onclick="event.stopPropagation()">
            <span style="font-size:11.5px; color:#64748B;">${m.item_type || 'Link tùy chọn'}</span>
            <button type="button" class="wp-btn" style="padding:2px 7px; font-size:11px;" title="Thụt vào / Đưa ra mục phụ" onclick="toggleMenuIndent(${idx})">
              <i class="fa-solid fa-${isSub ? 'outdent' : 'indent'}"></i>
            </button>
            <button type="button" class="wp-btn" style="padding:2px 7px; font-size:11px;" onclick="toggleMenuCardBody(${idx})"><i class="fa-solid fa-chevron-down"></i></button>
          </div>
        </div>
        <div class="wp-menu-item-body" id="wpMenuBody-${idx}">
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;">
            <label style="font-size:12px;"><strong>Nhãn điều hướng</strong><input class="wp-input" value="${(m.label || '').replace(/"/g, '&quot;')}" oninput="allMenus[${idx}].label=this.value"></label>
            <label style="font-size:12px;"><strong>URL đích</strong><input class="wp-input" value="${(m.url || '').replace(/"/g, '&quot;')}" oninput="allMenus[${idx}].url=this.value"></label>
          </div>
          <button type="button" class="wp-btn wp-btn-danger" style="padding:4px 10px; font-size:11.5px;" onclick="removeWpMenuItem(${m.id}, ${idx})">Xóa bỏ mục này</button>
        </div>
      </div>`;
  }).join('');
}

window.toggleMenuCardBody = function (idx) {
  const el = document.getElementById('wpMenuBody-' + idx);
  if (el) el.style.display = el.style.display === 'block' ? 'none' : 'block';
};
window.toggleMenuIndent = function (idx) {
  if (idx === 0) return toast('Mục đầu tiên không thể làm mục phụ.', true);
  allMenus[idx].parent_id = Number(allMenus[idx].parent_id || 0) > 0 ? 0 : (allMenus[idx - 1].id || 1);
  renderWpMenuStructure();
};
window.onDropMenuItem = function (targetIdx) {
  if (draggedMenuIdx === null || draggedMenuIdx === targetIdx) return;
  const [moved] = allMenus.splice(draggedMenuIdx, 1);
  allMenus.splice(targetIdx, 0, moved);
  draggedMenuIdx = null;
  renderWpMenuStructure();
};
window.addCheckedToMenu = async function (kind) {
  const sel = kind === 'page' ? '.wp-add-page-cb:checked' : '.wp-add-cat-cb:checked';
  const cbs = Array.from(document.querySelectorAll(sel));
  if (!cbs.length) return toast('Hãy tích chọn ít nhất 1 mục bên trái!', true);
  for (const cb of cbs) {
    await fetch('/api/cms/menus', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: cb.dataset.label, url: cb.dataset.url, item_type: kind === 'page' ? 'Trang' : 'Danh mục' })
    });
    cb.checked = false;
  }
  toast(`✓ Đã thêm ${cbs.length} mục vào Menu!`);
  loadMenus();
};
window.addCustomLinkToMenu = async function () {
  const url = document.getElementById('customMenuUrl').value.trim();
  const label = document.getElementById('customMenuLabel').value.trim();
  if (!url || !label) return toast('Vui lòng nhập đủ URL và Tên hiển thị!', true);
  await fetch('/api/cms/menus', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label, url, item_type: 'Link tùy chọn' })
  });
  document.getElementById('customMenuUrl').value = '';
  document.getElementById('customMenuLabel').value = '';
  toast('✓ Đã thêm liên kết tùy chọn vào Menu!');
  loadMenus();
};
window.removeWpMenuItem = async function (id, idx) {
  await fetch(`/api/cms/menus/${id}`, { method: 'DELETE' });
  allMenus.splice(idx, 1);
  renderWpMenuStructure();
  toast('Đã xóa mục khỏi Menu.');
};
window.saveWordPressMenu = async function () {
  const locations = {
    main: document.getElementById('locMain').checked,
    mobile: document.getElementById('locMobile').checked,
    footer: document.getElementById('locFooter').checked,
    topbar: document.getElementById('locTopbar').checked
  };
  await fetch('/api/cms/menus', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: allMenus, locations })
  });
  toast('✓ Đã lưu toàn bộ cấu trúc & vị trí Menu chuẩn WordPress!');
};
