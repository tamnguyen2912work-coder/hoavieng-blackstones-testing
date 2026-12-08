// web-admin-suite.js - Controller for 2-Tier AI Chatbot + 8 Pro Suite CMS Modules
const _v4SwitchTab = window.switchTab;
window.switchTab = function (tab) {
  _v4SwitchTab(tab);
  if (tab === 'chatbot-ai') loadChatbotAll();
  if (tab === 'funeral-cms') loadFuneralCmsAll();
  if (tab === 'seo-ops') loadSeoOps();
};

// =========================================================================
// 1. CHATBOT AI 2 CẤP (TIER 1 SCRIPTED + TIER 2 AI KNOWLEDGE / GEMINI)
// =========================================================================
window.switchBotTab = function (pane, btn) {
  document.querySelectorAll('.bot-pane').forEach(p => p.style.display = 'none');
  const el = document.getElementById('botPane-' + pane);
  if (el) el.style.display = 'block';
  document.querySelectorAll('#botSubTabs button').forEach(b => b.classList.remove('wp-btn-primary'));
  if (btn) btn.classList.add('wp-btn-primary');
  if (pane === 'logs') loadChatbotAll();
};

window.loadChatbotAll = async function () {
  const [sc, kb, st, lg] = await Promise.all([
    fetch('/api/cms/chatbot/scripts').then(r => r.json()),
    fetch('/api/cms/chatbot/knowledge').then(r => r.json()),
    fetch('/api/cms/settings').then(r => r.json()),
    fetch('/api/cms/chatbot/logs').then(r => r.json())
  ]);

  document.getElementById('botScriptsBody').innerHTML = (sc.scripts || []).map(s => `
    <tr>
      <td><strong>${s.intent_name}</strong></td>
      <td><code style="font-size:11.5px; color:#2563EB;">${s.keywords}</code></td>
      <td style="font-size:12.5px; white-space:pre-line;">${s.reply_text}</td>
      <td><button class="wp-btn wp-btn-danger" style="padding:4px 9px; font-size:11.5px;" onclick="deleteBotScript(${s.id})">Xóa</button></td>
    </tr>
  `).join('');

  document.getElementById('botKbList').innerHTML = (kb.knowledge || []).map(k => `
    <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:12px 14px;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
        <div><span class="rm-badge" style="background:#2563EB; font-size:10.5px;">${k.category}</span> <strong style="margin-left:6px;">${k.topic}</strong></div>
        <button class="wp-btn wp-btn-danger" style="padding:3px 8px; font-size:11px;" onclick="deleteBotKb(${k.id})">Xóa</button>
      </div>
      <div style="font-size:12.5px; color:#334155; line-height:1.55;">${k.content}</div>
    </div>
  `).join('');

  let cfg = {};
  try { cfg = JSON.parse(st.settings?.chatbot_config || '{}'); } catch (e) {}
  document.getElementById('botTier1On').checked = cfg.tier1_enabled !== false;
  document.getElementById('botTier2On').checked = cfg.tier2_enabled !== false;
  document.getElementById('botGeminiKey').value = cfg.gemini_api_key || '';
  document.getElementById('botGeminiModel').value = cfg.gemini_model || 'gemini-2.5-flash';
  document.getElementById('botPersona').value = cfg.system_persona || '';

  document.getElementById('botLogsBody').innerHTML = (lg.logs || []).length ? (lg.logs || []).map(l => `
    <tr>
      <td><strong>${l.user_message}</strong></td>
      <td style="font-size:12.5px; white-space:pre-line;">${l.bot_reply}</td>
      <td><span class="rm-badge ${l.tier_used === 'tier1_script' ? 'rm-green' : 'rm-yellow'}">${l.tier_used === 'tier1_script' ? 'Cấp 1 • Kịch bản' : 'Cấp 2 • AI Tri thức'}</span><br><small style="color:#64748B;">${l.matched_source || ''}</small></td>
      <td style="font-size:11.5px; color:#64748B;">${l.created_at || ''}</td>
    </tr>
  `).join('') : '<tr><td colspan="4" style="text-align:center; padding:20px; color:#64748B;">Chưa có lịch sử hội thoại. Hãy vào tab "Test Chatbot Live" để thử ngay!</td></tr>';
};

window.openScriptModal = function () {
  openModal('Thêm Kịch Bản Chatbot Cấp 1', `
    <div style="display:grid; gap:12px;">
      <label><strong>Tên ý định (Intent)</strong><input class="wp-input" id="mScName" placeholder="VD: Hỏi miễn phí giao hàng"></label>
      <label><strong>Từ khóa kích hoạt (cách nhau dấu phẩy)</strong><input class="wp-input" id="mScKw" placeholder="VD: freeship,miễn phí giao,phí ship"></label>
      <label><strong>Câu trả lời tự động</strong><textarea class="wp-textarea" id="mScReply" placeholder="Nhập nội dung phản hồi mẫu..."></textarea></label>
      <button class="wp-btn wp-btn-primary" onclick="saveBotScript()">Lưu Kịch Bản Cấp 1</button>
    </div>
  `);
};
window.saveBotScript = async function () {
  await fetch('/api/cms/chatbot/scripts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      intent_name: document.getElementById('mScName').value.trim(),
      keywords: document.getElementById('mScKw').value.trim(),
      reply_text: document.getElementById('mScReply').value.trim()
    })
  });
  closeModal();
  toast('✓ Đã thêm kịch bản Chatbot Cấp 1!');
  loadChatbotAll();
};
window.deleteBotScript = async function (id) {
  await fetch(`/api/cms/chatbot/scripts/${id}`, { method: 'DELETE' });
  loadChatbotAll();
};

window.openKbModal = function () {
  openModal('Thêm Dữ Liệu Đào Tạo AI (Cấp 2 Knowledge Base)', `
    <div style="display:grid; gap:12px;">
      <label><strong>Chủ đề tri thức</strong><input class="wp-input" id="mKbTopic" placeholder="VD: Chính sách đổi trả & bảo hành hoa tươi"></label>
      <label><strong>Nhóm kiến thức</strong><select class="wp-select" id="mKbCat"><option value="Chính sách">Chính sách</option><option value="Nghi thức">Nghi thức tang lễ</option><option value="Giá & Ưu đãi">Giá &amp; Ưu đãi</option><option value="Thương hiệu">Thương hiệu</option></select></label>
      <label><strong>Nội dung đào tạo chi tiết cho AI</strong><textarea class="wp-textarea" id="mKbContent" style="min-height:140px;" placeholder="Nhập thông tin chính xác để AI Cấp 2 học và trả lời khách hàng..."></textarea></label>
      <button class="wp-btn wp-btn-primary" onclick="saveBotKb()">Nạp Vào Cơ Sở Tri Thức AI</button>
    </div>
  `);
};
window.saveBotKb = async function () {
  await fetch('/api/cms/chatbot/knowledge', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topic: document.getElementById('mKbTopic').value.trim(),
      category: document.getElementById('mKbCat').value,
      content: document.getElementById('mKbContent').value.trim()
    })
  });
  closeModal();
  toast('✓ Đã nạp tài liệu vào Cơ sở tri thức AI Cấp 2!');
  loadChatbotAll();
};
window.deleteBotKb = async function (id) {
  await fetch(`/api/cms/chatbot/knowledge/${id}`, { method: 'DELETE' });
  loadChatbotAll();
};

window.saveChatbotConfig = async function () {
  const cfg = {
    tier1_enabled: document.getElementById('botTier1On').checked,
    tier2_enabled: document.getElementById('botTier2On').checked,
    gemini_api_key: document.getElementById('botGeminiKey').value.trim(),
    gemini_model: document.getElementById('botGeminiModel').value,
    system_persona: document.getElementById('botPersona').value.trim()
  };
  await fetch('/api/cms/settings', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chatbot_config: cfg })
  });
  toast('✓ Đã lưu cấu hình Chatbot AI 2 Cấp!');
};

window.sendBotTest = async function () {
  const inp = document.getElementById('botTestInput');
  const msg = inp.value.trim();
  if (!msg) return;
  inp.value = '';
  const feed = document.getElementById('botTestFeed');
  feed.innerHTML += `<div style="align-self:flex-end; background:#2563EB; color:#FFF; padding:9px 14px; border-radius:12px 12px 2px 12px; max-width:80%; font-size:13px;">${msg}</div>`;
  feed.scrollTop = feed.scrollHeight;

  const r = await fetch('/api/chatbot/ask', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: msg })
  }).then(res => res.json());

  const badgeColor = r.tier === 'tier1_script' ? '#16A34A' : '#7C3AED';
  feed.innerHTML += `<div style="align-self:flex-start; background:#FFF; border:1px solid #E2E8F0; padding:10px 14px; border-radius:12px 12px 12px 2px; max-width:86%; font-size:13px; white-space:pre-line;">
    <div style="margin-bottom:5px;"><span style="background:${badgeColor}; color:#FFF; padding:2px 8px; border-radius:12px; font-size:10.5px; font-weight:700;">${r.tierLabel || 'Chatbot AI'}</span> <small style="color:#64748B;">${r.source || ''}</small></div>
    ${r.reply || ''}
  </div>`;
  feed.scrollTop = feed.scrollHeight;
};

// =========================================================================
// 2. DẢI BĂNG, NHÀ TANG LỄ, BANNER CHIẾN DỊCH, ẢNH THẬT & TRỰC BAN
// =========================================================================
window.switchFunTab = function (pane, btn) {
  document.querySelectorAll('.fun-pane').forEach(p => p.style.display = 'none');
  const el = document.getElementById('funPane-' + pane);
  if (el) el.style.display = 'block';
  document.querySelectorAll('#funSubTabs button').forEach(b => b.classList.remove('wp-btn-primary'));
  if (btn) btn.classList.add('wp-btn-primary');
};

window.loadFuneralCmsAll = async function () {
  const [rb, vn, bn, gl, st] = await Promise.all([
    fetch('/api/cms/ribbons').then(r => r.json()),
    fetch('/api/cms/venues').then(r => r.json()),
    fetch('/api/cms/banners').then(r => r.json()),
    fetch('/api/cms/delivery-gallery').then(r => r.json()),
    fetch('/api/cms/settings').then(r => r.json())
  ]);

  document.getElementById('ribbonsBody').innerHTML = (rb.ribbons || []).map(x => `
    <tr><td><strong>${x.category}</strong></td><td>${x.ribbon_text || x.phrase || ''}</td><td>${x.audience || x.religion || 'Chung'}</td><td><button class="wp-btn wp-btn-danger" style="padding:3px 8px; font-size:11px;" onclick="delRibbon(${x.id})">Xóa</button></td></tr>
  `).join('');

  document.getElementById('venuesBody').innerHTML = (vn.venues || []).map(v => `
    <tr><td><strong>${v.name}</strong></td><td>${v.address}</td><td>${v.lead_time_mins} phút</td><td>${v.shipping_fee ? Number(v.shipping_fee).toLocaleString() + 'đ' : 'Miễn phí'}</td><td><button class="wp-btn wp-btn-danger" style="padding:3px 8px; font-size:11px;" onclick="delVenue(${v.id})">Xóa</button></td></tr>
  `).join('');

  document.getElementById('bannersBody').innerHTML = (bn.banners || []).map(b => `
    <tr>
      <td><img src="${b.desktop_image}" style="width:64px; height:40px; object-fit:cover; border-radius:6px;"></td>
      <td><strong>${b.title}</strong><br><small style="color:#64748B;">${b.subtitle || ''}</small></td>
      <td style="font-size:12px;">${b.start_date} &rarr; ${b.end_date}</td>
      <td>${b.is_active ? '<span class="rm-badge rm-green">Đang chạy</span>' : '<span class="rm-badge rm-red">Tạm tắt</span>'}</td>
      <td>
        <button class="wp-btn" style="padding:4px 8px; font-size:11.5px;" onclick="toggleBanner(${b.id},${b.is_active ? 0 : 1})">${b.is_active ? 'Tắt' : 'Bật'}</button>
        <button class="wp-btn wp-btn-danger" style="padding:4px 8px; font-size:11.5px;" onclick="delBanner(${b.id})">Xóa</button>
      </td>
    </tr>
  `).join('');

  document.getElementById('deliveryGalleryGrid').innerHTML = (gl.items || []).map(g => `
    <div class="media-tile">
      <img src="${g.image_url}" alt="${g.caption}">
      <div class="media-tile-meta">
        <div class="media-tile-name">${g.venue_name || g.sku || 'Ảnh thực tế'}</div>
        <div style="font-size:11px; color:#64748B; margin-bottom:6px;">${g.caption}</div>
        <button class="wp-btn wp-btn-danger" style="width:100%; justify-content:center; padding:3px; font-size:11px;" onclick="delDeliveryPhoto(${g.id})">Xóa ảnh</button>
      </div>
    </div>
  `).join('');

  let op = {};
  try { op = JSON.parse(st.settings?.operating_mode || '{}'); } catch (e) {}
  document.getElementById('opNightShift').checked = Boolean(op.night_shift);
  document.getElementById('opWeather').checked = Boolean(op.weather_alert);
  document.getElementById('opHoliday').checked = Boolean(op.holiday_mode);
  document.getElementById('opBannerText').value = op.banner_text || '';
};

window.openRibbonModal = () => openModal('Thêm Mẫu Câu Chữ Dải Băng Viếng', `<div style="display:grid; gap:10px;"><input class="wp-input" id="mRbCat" placeholder="Nhóm (VD: Doanh nghiệp / Thông gia)"><input class="wp-input" id="mRbTxt" placeholder="Nội dung câu viếng..."><button class="wp-btn wp-btn-primary" onclick="saveRibbon()">Lưu Câu Viếng</button></div>`);
window.saveRibbon = async () => { await fetch('/api/cms/ribbons', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ category: document.getElementById('mRbCat').value, phrase: document.getElementById('mRbTxt').value }) }); closeModal(); toast('✓ Đã thêm câu viếng!'); loadFuneralCmsAll(); };
window.delRibbon = async id => { await fetch(`/api/cms/ribbons/${id}`, { method: 'DELETE' }); loadFuneralCmsAll(); };

window.openVenueModal = () => openModal('Thêm Nhà Tang Lễ / Chùa TP.HCM', `<div style="display:grid; gap:10px;"><input class="wp-input" id="mVnName" placeholder="Tên nhà tang lễ / chùa"><input class="wp-input" id="mVnAddr" placeholder="Địa chỉ chi tiết"><input type="number" class="wp-input" id="mVnMin" value="75" placeholder="Thời gian giao (phút)"><button class="wp-btn wp-btn-primary" onclick="saveVenue()">Lưu Địa Điểm</button></div>`);
window.saveVenue = async () => { await fetch('/api/cms/venues', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: document.getElementById('mVnName').value, address: document.getElementById('mVnAddr').value, lead_time_mins: Number(document.getElementById('mVnMin').value || 90) }) }); closeModal(); toast('✓ Đã thêm Nhà tang lễ!'); loadFuneralCmsAll(); };
window.delVenue = async id => { await fetch(`/api/cms/venues/${id}`, { method: 'DELETE' }); loadFuneralCmsAll(); };

window.openBannerModal = () => openModal('Tạo Chiến Dịch Banner Theo Lịch', `<div style="display:grid; gap:10px;"><input class="wp-input" id="mBnTitle" placeholder="Tiêu đề chiến dịch"><input class="wp-input" id="mBnSub" placeholder="Mô tả ngắn"><input class="wp-input" id="mBnImg" value="/uploads/bls_flower_1.jpg" placeholder="URL ảnh"><div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;"><input type="date" class="wp-input" id="mBnStart" value="2026-11-26"><input type="date" class="wp-input" id="mBnEnd" value="2027-12-31"></div><button class="wp-btn wp-btn-primary" onclick="saveBanner()">Tạo Chiến Dịch</button></div>`);
window.saveBanner = async () => { await fetch('/api/cms/banners', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: document.getElementById('mBnTitle').value, subtitle: document.getElementById('mBnSub').value, desktop_image: document.getElementById('mBnImg').value, start_date: document.getElementById('mBnStart').value, end_date: document.getElementById('mBnEnd').value }) }); closeModal(); toast('✓ Đã tạo chiến dịch Banner!'); loadFuneralCmsAll(); };
window.toggleBanner = async (id, v) => { await fetch(`/api/cms/banners/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ is_active: v }) }); loadFuneralCmsAll(); };
window.delBanner = async id => { await fetch(`/api/cms/banners/${id}`, { method: 'DELETE' }); loadFuneralCmsAll(); };

window.openDeliveryPhotoModal = () => openModal('Thêm Ảnh Giao Hoa Thực Tế', `<div style="display:grid; gap:10px;"><input class="wp-input" id="mDpImg" value="/uploads/sku_vong_hoa.jpg" placeholder="URL ảnh"><input class="wp-input" id="mDpVenue" placeholder="Địa điểm giao (VD: Chùa Vĩnh Nghiêm)"><input class="wp-input" id="mDpCap" placeholder="Mô tả ngắn..."><button class="wp-btn wp-btn-primary" onclick="saveDeliveryPhoto()">Lưu Ảnh Thực Tế</button></div>`);
window.saveDeliveryPhoto = async () => { await fetch('/api/cms/delivery-gallery', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image_url: document.getElementById('mDpImg').value, venue_name: document.getElementById('mDpVenue').value, caption: document.getElementById('mDpCap').value }) }); closeModal(); toast('✓ Đã thêm ảnh giao hoa thực tế!'); loadFuneralCmsAll(); };
window.delDeliveryPhoto = async id => { await fetch(`/api/cms/delivery-gallery/${id}`, { method: 'DELETE' }); loadFuneralCmsAll(); };

window.saveOperatingMode = async () => {
  const op = {
    night_shift: document.getElementById('opNightShift').checked,
    weather_alert: document.getElementById('opWeather').checked,
    holiday_mode: document.getElementById('opHoliday').checked,
    banner_text: document.getElementById('opBannerText').value.trim()
  };
  await fetch('/api/cms/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ operating_mode: op }) });
  toast('✓ Đã cập nhật Chế độ Trực ban & Thanh thông báo khẩn ra Frontend!');
};

// =========================================================================
// 3. SEO AUDIT, ROBOTS.TXT, CSV IMPORT & REVISIONS ROLLBACK
// =========================================================================
window.loadSeoOps = async function () {
  const [au, rv] = await Promise.all([
    fetch('/api/cms/seo-audit').then(r => r.json()),
    fetch('/api/cms/revisions').then(r => r.json())
  ]);
  const a = au.audit || {};
  document.getElementById('robotsTxtBox').value = a.robots_txt || '';
  document.getElementById('seoAuditCnt').textContent = a.issuesCount || 0;
  document.getElementById('seoAuditBody').innerHTML = (a.issues || []).length ? a.issues.map(i => `
    <tr><td><strong>${i.type}</strong></td><td><code>${i.ref}</code></td><td>${i.issue}</td><td><span class="rm-badge ${i.severity === 'high' ? 'rm-red' : 'rm-yellow'}">${i.severity === 'high' ? 'Ưu tiên cao' : 'Cần bổ sung'}</span></td></tr>
  `).join('') : '<tr><td colspan="4" style="text-align:center; padding:18px; color:#16A34A; font-weight:700;">✓ Tuyệt vời! Không phát hiện lỗi SEO hay ảnh hỏng nào.</td></tr>';

  document.getElementById('revisionsBody').innerHTML = (rv.revisions || []).length ? rv.revisions.map(r => `
    <tr><td><strong>${r.entity_type}</strong></td><td>${r.summary}</td><td>${r.author}</td><td style="font-size:12px; color:#64748B;">${r.created_at}</td><td><button class="wp-btn" style="padding:4px 10px; font-size:11.5px;" onclick="restoreRevision(${r.id})"><i class="fa-solid fa-rotate-left"></i> Khôi phục</button></td></tr>
  `).join('') : '<tr><td colspan="5" style="text-align:center; padding:18px; color:#64748B;">Chưa có mốc phiên bản nào. Bấm "+ Tạo Mốc Khôi Phục Hiện Tại" để lưu bản sao an toàn.</td></tr>';
};

window.saveRobotsTxt = async () => {
  await fetch('/api/cms/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ robots_txt: document.getElementById('robotsTxtBox').value }) });
  toast('✓ Đã cập nhật /robots.txt trực tiếp trên server!');
};

window.importProductsCsv = function (inp) {
  const f = inp.files && inp.files[0];
  if (!f) return;
  const rd = new FileReader();
  rd.onload = async () => {
    const r = await fetch('/api/cms/products/import-csv', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ csv: rd.result }) }).then(res => res.json());
    toast(r.message || 'Đã nhập CSV!');
    inp.value = '';
  };
  rd.readAsText(f);
};

window.createManualRevision = async () => {
  const note = prompt('Nhập ghi chú cho mốc phiên bản này:', 'Sao lưu cấu hình giao diện ổn định');
  if (!note) return;
  await fetch('/api/cms/revisions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ summary: note }) });
  toast('✓ Đã tạo mốc khôi phục phiên bản!');
  loadSeoOps();
};

window.restoreRevision = async id => {
  if (!confirm(`Khôi phục toàn bộ cấu hình giao diện về phiên bản #${id}?`)) return;
  const r = await fetch(`/api/cms/revisions/${id}/restore`, { method: 'POST' }).then(res => res.json());
  toast(r.message || 'Đã khôi phục phiên bản!');
};
