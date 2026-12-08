// crm-pro-modules.js - Kanban & QC Gallery Grid, Google Map, 6 Suppliers & Supplier Portal,
// Customers/Leads, Price List, MISA Split-View Invoices, Accounting P&L, Complaints, Vouchers, SMS/Zalo, Sheets

// =========================================================================
// 3. DISPATCH KANBAN + QC GALLERY GRID (Matches Reference Image 4)
// =========================================================================
window._dispatchMode = 'qc';
window.renderDispatchQcView = async function () {
  const res = await fetch('/api/crm/orders').then(r => r.json());
  const orders = res.orders || [];
  CRM.orders = orders;

  const qcCards = orders.filter(o => !['completed', 'cancelled'].includes(o.status)).slice(0, 8);
  const stages = [
    { key: 'pending_payment', title: '1. Chờ thanh toán', color: '#EA580C' },
    { key: 'confirmed', title: '2. Đã xác nhận / PayOS', color: '#2563EB' },
    { key: 'crafting', title: '3. NCC đang cắm', color: '#7C3AED' },
    { key: 'qc_pending', title: '4. Chờ duyệt QC', color: '#D97706' },
    { key: 'delivering', title: '5. Đang giao (Map)', color: '#0284C7' },
    { key: 'completed', title: '6. Hoàn tất', color: '#16A34A' }
  ];

  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title"><i class="fa-solid fa-diagram-project" style="color:var(--primary);"></i> Điều Phối Đơn Hàng &amp; Kiểm Tra Chất Lượng (QC Gallery Grid)</div>
        <div class="page-sub">So sánh song song Ảnh mẫu web vs Ảnh thực tế shop vừa cắm • Chuyển nhanh sang bảng Kanban 6 giai đoạn</div>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn ${window._dispatchMode==='qc'?'btn-primary':''}" onclick="window._dispatchMode='qc';window.renderDispatchQcView()"><i class="fa-solid fa-camera"></i> QC Gallery Grid</button>
        <button class="btn ${window._dispatchMode==='kanban'?'btn-primary':''}" onclick="window._dispatchMode='kanban';window.renderDispatchQcView()"><i class="fa-solid fa-table-columns"></i> Kanban Quy Trình</button>
      </div>
    </div>

    ${window._dispatchMode === 'qc' ? `
      <div class="qc-grid">
        ${qcCards.length ? qcCards.map(o => `
          <div class="qc-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div>
                <div style="font-size:15px;font-weight:800;">Đơn #${CRM.esc(o.order_code)} • ${CRM.esc(o.customer_name)}</div>
                <div style="font-size:12px;color:#64748B;">Shop gửi: <strong>${CRM.esc(o.partner_name || 'Shop Hoa Tươi Sài Gòn Q.3')}</strong> (${CRM.esc(o.delivery_time_slot || 'Giao gấp')})</div>
              </div>
              ${o.qc_status === 'approved' ? '<span class="badge b-green">Đã duyệt cho đi giao</span>' : o.qc_status === 'rejected' ? '<span class="badge b-red">Yêu cầu sửa lại</span>' : '<span class="badge b-orange">Chờ duyệt QC</span>'}
            </div>
            <div class="qc-photos">
              <div class="qc-photo-box">
                <div style="font-size:11px;font-weight:800;color:#475569;margin-bottom:6px;">ẢNH MẪU TRÊN WEB</div>
                <img src="${CRM.esc(o.web_sample_image || '/uploads/sku_vong_hoa.jpg')}" onerror="this.onerror=null;this.src='/uploads/sku_vong_hoa.jpg';" alt="Mẫu web">
                <div style="font-size:12px;font-weight:700;margin-top:6px;">${CRM.esc(o.items_summary || 'Kệ Hoa Viếng Cao Cấp')}</div>
              </div>
              <div class="qc-photo-box">
                <div style="font-size:11px;font-weight:800;color:#475569;margin-bottom:6px;">ẢNH THỰC TẾ SHOP VỪA CẮM</div>
                <img src="${CRM.esc(o.qc_photo_delivered || o.qc_photo_before || o.web_sample_image || '/uploads/sku_chau_hoa.jpg')}" onerror="this.onerror=null;this.src='/uploads/sku_chau_hoa.jpg';" alt="Thực tế">
                <div style="font-size:12px;font-weight:700;color:#16A34A;margin-top:6px;">Hoa tươi 100%</div>
              </div>
            </div>
            <div class="qc-ribbon">Dải Băng Rôn Cần Kiểm Tra: "${CRM.esc(o.ribbon_text || o.item_ribbon || 'Ban Giám Đốc & Tập Thể CBNV — Thành Kính Phân Ưu')}"</div>
            <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-danger" onclick="window.submitQcDecision('${CRM.esc(o.order_code)}','reject')"><i class="fa-solid fa-triangle-exclamation"></i> Bắt Sửa (Lỗi Hoa/Băng Rôn)</button>
              <div style="display:flex;gap:6px;">
                <button class="btn" onclick="window.openOneClickZalo('${CRM.esc(o.customer_phone)}','${CRM.esc(o.order_code)}','${CRM.esc(o.customer_name)}')" title="Gửi ảnh duyệt qua Zalo khách"><i class="fa-solid fa-comment-dots" style="color:#0068FF;"></i> Zalo</button>
                <button class="btn btn-success" onclick="window.submitQcDecision('${CRM.esc(o.order_code)}','approve')"><i class="fa-solid fa-circle-check"></i> Duyệt Cho Giao Ngay</button>
              </div>
            </div>
          </div>
        `).join('') : '<div class="card">Hiện không có đơn chờ duyệt QC.</div>'}
      </div>
    ` : `
      <div class="kanban-board">
        ${stages.map(st => {
          const list = orders.filter(o => o.status === st.key);
          return `
            <div class="kanban-col">
              <div class="kanban-col-head" style="border-bottom-color:${st.color};">
                <span style="color:${st.color};">${st.title}</span>
                <span class="badge b-gray">${list.length}</span>
              </div>
              ${list.map(o => `
                <div class="kanban-card" onclick="window.openOrderDetailModal('${CRM.esc(o.order_code)}')">
                  <div style="font-weight:800;font-size:12.5px;color:var(--primary);">${CRM.esc(o.order_code)}</div>
                  <div style="font-weight:700;margin-top:2px;">${CRM.esc(o.customer_name)}</div>
                  <div style="font-size:11.5px;color:#64748B;margin:3px 0;">${CRM.esc(o.partner_name || 'Chưa gán')}</div>
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
                    <strong style="color:#16A34A;font-size:12px;">${CRM.fmt(o.total_amount)}</strong>
                    ${o.payment_status==='paid'?'<span class="badge b-green">Paid</span>':'<span class="badge b-orange">Unpaid</span>'}
                  </div>
                </div>
              `).join('') || '<div style="font-size:11.5px;color:#94A3B8;text-align:center;padding:20px 0;">Trống</div>'}
            </div>
          `;
        }).join('')}
      </div>
    `}
  `;
};

window.submitQcDecision = async function (code, decision) {
  let note = decision === 'approve' ? 'Đạt chuẩn hoa tươi & dải băng rôn' : prompt('Nhập lỗi cần shop sửa (hoa héo / sai chữ băng rôn):', 'Chỉnh lại chữ trên dải băng rôn');
  if (decision === 'reject' && note === null) return;
  await fetch(`/api/crm/orders/${encodeURIComponent(code)}/qc-review`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, note })
  });
  CRM.toast(decision === 'approve' ? `Đã DUYỆT QC đơn ${code} — Chuyển giao ngay!` : `Đã gửi yêu cầu BẮT SỬA cho đơn ${code}!`);
  window.closeCrmModal();
  window.navigateCrm(CRM.view);
};

// =========================================================================
// 4. GOOGLE MAPS LIVE DELIVERY TRACKER (#10)
// =========================================================================
window.renderMapView = async function () {
  const [oRes, sRes] = await Promise.all([
    fetch('/api/crm/orders' + (CRM.role === 'supplier' ? `?partner_id=${CRM.partnerId}` : '')).then(r => r.json()),
    fetch('/api/crm/suppliers').then(r => r.json())
  ]);
  const orders = oRes.orders || [];
  const sups = sRes.suppliers || [];
  const defaultQuery = encodeURIComponent(orders[0]?.delivery_address || 'Nhà Tang Lễ Chùa Vĩnh Nghiêm, Quận 3, TP.HCM');

  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title"><i class="fa-solid fa-map-location-dot" style="color:#EF4444;"></i> Theo Dõi Giao Hàng &amp; Định Vị Shop Đối Tác (Google Maps)</div>
        <div class="page-sub">Bấm vào đơn hàng hoặc shop đối tác bên trái để định vị tuyến đường giao hoa trực tiếp trên Google Maps</div>
      </div>
    </div>
    <div class="split-view" style="grid-template-columns:360px 1fr;">
      <div class="card" style="max-height:560px;overflow-y:auto;">
        <div class="card-title">Đơn đang giao &amp; Điểm đến (${orders.length})</div>
        ${orders.slice(0, 12).map(o => `
          <div style="padding:10px;border:1px solid var(--border);border-radius:9px;margin-bottom:8px;cursor:pointer;" onclick="window.focusGoogleMap('${CRM.esc(o.delivery_address)}','Đơn ${CRM.esc(o.order_code)} → ${CRM.esc(o.delivery_address)}')">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="color:var(--primary);">${CRM.esc(o.order_code)}</strong>
              ${window.statusBadge(o.status)}
            </div>
            <div style="font-size:12px;margin-top:4px;"><i class="fa-solid fa-location-dot" style="color:#EF4444;"></i> ${CRM.esc(o.delivery_address)}</div>
            <div style="font-size:11.5px;color:#64748B;margin-top:3px;">NCC: ${CRM.esc(o.partner_name || 'N/A')} • Shipper: ${CRM.esc(o.assigned_driver || 'Chưa gán')}</div>
          </div>
        `).join('')}
        <div class="card-title" style="margin-top:14px;">Vị trí Shop Hoa Đối Tác</div>
        ${sups.map(s => `
          <div style="padding:8px 10px;border:1px dashed var(--border);border-radius:8px;margin-bottom:6px;cursor:pointer;font-size:12px;" onclick="window.focusGoogleMap('${CRM.esc(s.address)}','${CRM.esc(s.name)} (${CRM.esc(s.district)})')">
            <strong>#${s.priority_rank} ${CRM.esc(s.name)}</strong>
            <div style="color:#64748B;font-size:11.5px;">${CRM.esc(s.address)} • ${s.delivery_time_est}</div>
          </div>
        `).join('')}
      </div>
      <div class="card" style="padding:12px;">
        <div class="card-title"><span id="mapFocusLabel"><i class="fa-solid fa-route" style="color:var(--primary);"></i> Định vị trực tiếp trên Google Maps</span></div>
        <iframe id="crmGoogleMapFrame" src="https://maps.google.com/maps?q=${defaultQuery}&t=&z=14&ie=UTF8&iwloc=&output=embed" style="width:100%;height:500px;border:0;border-radius:10px;" loading="lazy"></iframe>
      </div>
    </div>
  `;
  window.renderCustomersTableRows();
};

window.focusGoogleMap = function (address, label) {
  const f = document.getElementById('crmGoogleMapFrame');
  const l = document.getElementById('mapFocusLabel');
  if (f) f.src = `https://maps.google.com/maps?q=${encodeURIComponent(address)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
  if (l) l.innerHTML = `<i class="fa-solid fa-route" style="color:var(--primary);"></i> ${CRM.esc(label)}`;
};

// =========================================================================
// 5. CUSTOMERS & LEADS CRM (#5)
// =========================================================================
window._custSearchQuery = window._custSearchQuery || '';
window._custSortBy = window._custSortBy || 'spend_desc';

window.renderCustomersTableRows = function () {
  const q = (document.getElementById('custSearchInput')?.value ?? window._custSearchQuery ?? '').trim().toLowerCase();
  const sortBy = document.getElementById('custSortSelect')?.value ?? window._custSortBy ?? 'spend_desc';
  window._custSearchQuery = q;
  window._custSortBy = sortBy;

  let list = [...(CRM.customers || [])];
  if (q) {
    list = list.filter(c =>
      String(c.full_name || '').toLowerCase().includes(q) ||
      String(c.phone || '').toLowerCase().includes(q) ||
      String(c.company_name || '').toLowerCase().includes(q) ||
      String(c.email || '').toLowerCase().includes(q) ||
      String(c.tax_code || '').toLowerCase().includes(q)
    );
  }

  list.sort((a, b) => {
    if (sortBy === 'name_asc') return String(a.full_name || '').localeCompare(String(b.full_name || ''), 'vi');
    if (sortBy === 'name_desc') return String(b.full_name || '').localeCompare(String(a.full_name || ''), 'vi');
    if (sortBy === 'newest') return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime() || (b.id - a.id);
    if (sortBy === 'oldest') return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime() || (a.id - b.id);
    if (sortBy === 'spend_asc') return Number(a.total_spent || 0) - Number(b.total_spent || 0);
    return Number(b.total_spent || 0) - Number(a.total_spent || 0); // spend_desc
  });

  const cntEl = document.getElementById('custCountBadge');
  if (cntEl) cntEl.textContent = list.length;
  const tbody = document.getElementById('custTableBody');
  if (!tbody) return;

  tbody.innerHTML = list.length ? list.map(c => `
    <tr style="cursor:pointer;" onclick="window.openCustomerDetailModal(${c.id})">
      <td>
        <strong style="color:var(--primary);">${CRM.esc(c.full_name)}</strong>
        ${c.is_member_100 ? '<span class="badge" style="background:#FEF3C7;color:#92400E;margin-left:4px;"><i class="fa-solid fa-crown"></i> Hội Viên 100T</span>' : ''}
        <div style="font-size:11.5px;color:#64748B;">${CRM.esc(c.company_name || 'Cá nhân')}</div>
      </td>
      <td>${CRM.esc(c.phone)}<div style="font-size:11.5px;color:#64748B;">${CRM.esc(c.email || '—')}</div></td>
      <td><span class="badge b-blue">${CRM.esc(c.customer_type || 'Khách lẻ')}</span> <span class="badge b-gray">${CRM.esc(c.source || 'Website')}</span></td>
      <td><strong>${c.order_count || 0} đơn</strong> • <span style="color:#16A34A;font-weight:700;">${CRM.fmt(c.total_spent)}</span></td>
      <td>${CRM.esc(c.tax_code || '—')}<div style="font-size:11px;color:#EA580C;">${c.reminder_date ? 'Nhắc 49/100 ngày: ' + c.reminder_date : ''}</div></td>
      <td onclick="event.stopPropagation()">
        <div style="display:flex;gap:5px;">
          <button class="btn btn-sm btn-primary" onclick="window.openCustomerDetailModal(${c.id})" title="Xem chi tiết &amp; Sửa thông tin"><i class="fa-solid fa-pen-to-square"></i> Sửa</button>
          <button class="btn btn-sm" onclick="window.openOneClickZalo('${CRM.esc(c.phone)}','CSKH','${CRM.esc(c.full_name)}')"><i class="fa-solid fa-comment-dots" style="color:#0068FF;"></i> Zalo</button>
        </div>
      </td>
    </tr>
  `).join('') : '<tr><td colspan="6" style="text-align:center;color:#94A3B8;padding:24px;">Không tìm thấy khách hàng phù hợp.</td></tr>';
};

window.openCrmLeadPhoto = function (src, title = 'Ảnh Mẫu Hoa Khách Hàng Gửi / AI Thiết Kế') {
  if (!src) return;
  window.openCrmModal(`<i class="fa-solid fa-image" style="color:#DB2777;"></i> ${title}`, `
    <div style="text-align:center;">
      <img src="${CRM.esc(src)}" style="max-width:100%;max-height:74vh;border-radius:12px;border:1px solid var(--border);box-shadow:0 10px 30px rgba(0,0,0,0.15);">
    </div>
  `, '720px');
};

window.convertLeadToOrder = function (leadId) {
  const l = (CRM.leads || []).find(x => Number(x.id) === Number(leadId));
  if (!l) return;
  if (typeof window.openManualOrderModal === 'function') {
    window.openManualOrderModal();
    setTimeout(() => {
      const f = document.querySelector('#crmModalBody form');
      if (!f) return;
      const setVal = (name, val) => { const el = f.querySelector(`[name="${name}"]`); if (el && val) el.value = val; };
      setVal('customer_name', l.customer_name);
      setVal('customer_phone', l.phone);
      setVal('recipient_name', l.customer_name);
      setVal('recipient_phone', l.phone);
      setVal('ribbon_text', l.ribbon_text || '');
      if (Number(l.quoted_price) > 0) setVal('unit_price', Number(l.quoted_price));
      const noteEl = f.querySelector('[name="note"], [name="delivery_address"]');
      if (f.querySelector('[name="note"]')) f.querySelector('[name="note"]').value = `Từ yêu cầu #YC-${l.id}: ${l.notes || l.demand || ''}`;
    }, 120);
  }
};

window._leadFilterStatus = window._leadFilterStatus || '';
window.buildLeadsCardsHtml = function (leadsList) {
  if (!leadsList || !leadsList.length) {
    return '<div style="text-align:center;color:#94A3B8;padding:26px;">Chưa có yêu cầu báo giá / Lead mới phù hợp bộ lọc.</div>';
  }
  const statusLabels = {
    new: { text: 'Mới tiếp nhận (Chờ báo giá)', cls: 'b-orange' },
    contacted: { text: 'Đang tư vấn / Đã báo giá', cls: 'b-blue' },
    converted: { text: 'Đã chốt thành đơn', cls: 'b-green' },
    lost: { text: 'Khách chưa đặt', cls: 'b-gray' }
  };
  return `
    <div class="tbl-wrap">
      <table>
        <thead>
          <tr>
            <th>Mã &amp; Thời Gian</th>
            <th>Ảnh Mẫu</th>
            <th>Khách Hàng &amp; Liên Hệ</th>
            <th>Chi Tiết Yêu Cầu Thiết Kế / Ghi Chú</th>
            <th>Giá Báo Đề Xuất</th>
            <th>Trạng Thái</th>
            <th>Thao Tác Nhanh</th>
          </tr>
        </thead>
        <tbody>
          ${leadsList.map(l => {
            const st = statusLabels[l.status] || statusLabels.new;
            const hasImg = Boolean(l.image_url && String(l.image_url).trim());
            return `
              <tr style="${l.status === 'new' ? 'background:#FFFBFD;' : ''}">
                <td>
                  <strong style="color:#BE185D;font-size:13px;">#YC-${l.id}</strong>
                  <div style="font-size:11px;color:#64748B;">${String(l.created_at || '').slice(0, 16)}</div>
                  <span class="badge b-purple" style="margin-top:3px;">${CRM.esc(l.source || 'Hoa Theo Yêu Cầu')}</span>
                </td>
                <td>
                  ${hasImg
                    ? `<img src="${CRM.esc(l.image_url)}" onclick="window.openCrmLeadPhoto(this.src, 'Ảnh Mẫu Yêu Cầu #YC-${l.id} — ${CRM.esc(l.customer_name)}')" style="width:68px;height:68px;object-fit:cover;border-radius:10px;border:1.5px solid #F472B6;cursor:zoom-in;display:block;" title="Bấm phóng to ảnh mẫu" onerror="this.outerHTML='<span style=\\'font-size:11px;color:#94A3B8;\\'>Không tải được ảnh</span>'">`
                    : `<div style="width:68px;height:68px;border-radius:10px;background:#F8FAFC;border:1px dashed #CBD5E1;display:flex;align-items:center;justify-content:center;font-size:11px;color:#94A3B8;text-align:center;padding:4px;">Chưa đính kèm ảnh</div>`}
                </td>
                <td>
                  <strong style="font-size:13.5px;color:#0F172A;">${CRM.esc(l.customer_name || 'Khách yêu cầu báo giá')}</strong>
                  <div style="font-weight:800;color:#1D4ED8;margin-top:2px;"><i class="fa-solid fa-phone" style="font-size:11px;"></i> ${CRM.esc(l.phone)}</div>
                  <div style="display:flex;gap:5px;margin-top:6px;">
                    <a href="tel:${CRM.esc(l.phone)}" class="btn btn-sm btn-success" style="padding:3px 8px;font-size:11px;"><i class="fa-solid fa-phone"></i> Gọi</a>
                    <button type="button" class="btn btn-sm" style="padding:3px 8px;font-size:11px;color:#0068FF;" onclick="window.openOneClickZalo('${CRM.esc(l.phone)}','YC-${l.id}','${CRM.esc(l.customer_name)}')"><i class="fa-solid fa-comment-dots"></i> Zalo</button>
                  </div>
                </td>
                <td style="max-width:230px;">
                  <div style="font-weight:700;color:#334155;font-size:12.5px;">${CRM.esc(l.demand || 'Thiết kế hoa theo yêu cầu')}</div>
                  <div style="font-size:12px;color:#475569;margin-top:3px;line-height:1.45;white-space:normal;">${CRM.esc(l.notes || '')}</div>
                  ${l.ribbon_text ? `<div style="font-size:11.5px;color:#84384B;font-weight:700;margin-top:3px;">🎗️ Băng rôn: ${CRM.esc(l.ribbon_text)}</div>` : ''}
                  ${l.budget ? `<div style="font-size:11.5px;color:#92400E;font-weight:700;margin-top:2px;">💰 Ngân sách: ${CRM.esc(l.budget)}</div>` : ''}
                </td>
                <td>
                  <div style="display:flex;align-items:center;gap:4px;">
                    <input type="number" id="leadQuotePrice_${l.id}" value="${Number(l.quoted_price || 0) || ''}" placeholder="Giá báo..." style="width:92px;height:30px;border:1px solid #CBD5E1;border-radius:7px;padding:0 6px;font-size:12px;font-weight:700;">
                    <button type="button" class="btn btn-sm" title="Lưu giá báo" onclick="window.saveLeadQuotePrice(${l.id})"><i class="fa-solid fa-check"></i></button>
                  </div>
                  ${Number(l.quoted_price) > 0 ? `<div style="font-size:11px;color:#15803D;font-weight:700;margin-top:3px;">Đã báo: ${CRM.fmt(l.quoted_price)}</div>` : '<div style="font-size:11px;color:#94A3B8;margin-top:3px;">Giá: Liên hệ</div>'}
                </td>
                <td>
                  <span class="badge ${st.cls}">${st.text}</span>
                  <div style="margin-top:6px;">
                    <select class="f-select" style="height:28px;font-size:11.5px;padding:0 6px;" onchange="window.updateLeadStatus(${l.id}, this.value)">
                      <option value="new" ${l.status==='new'?'selected':''}>Mới tiếp nhận</option>
                      <option value="contacted" ${l.status==='contacted'?'selected':''}>Đã gọi / Đang báo giá</option>
                      <option value="converted" ${l.status==='converted'?'selected':''}>Đã chốt đơn</option>
                      <option value="lost" ${l.status==='lost'?'selected':''}>Khách chưa đặt</option>
                    </select>
                  </div>
                </td>
                <td>
                  <div style="display:flex;flex-direction:column;gap:5px;">
                    <button type="button" class="btn btn-sm btn-primary" onclick="window.convertLeadToOrder(${l.id})"><i class="fa-solid fa-cart-plus"></i> Tạo đơn hàng</button>
                    <button type="button" class="btn btn-sm" style="color:#DC2626;" onclick="window.deleteLeadItem(${l.id})"><i class="fa-regular fa-trash-can"></i> Xóa</button>
                  </div>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
};

window.saveLeadQuotePrice = async function (id) {
  const val = Number(document.getElementById(`leadQuotePrice_${id}`)?.value || 0);
  await fetch(`/api/crm/leads/${id}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ quoted_price: val, status: 'contacted' })
  });
  CRM.toast('Đã lưu mức giá báo cho khách & chuyển sang Đã gọi báo giá!');
  if (CRM.view === 'leads') window.renderLeadsView(); else window.renderCustomersView();
};

window.deleteLeadItem = async function (id) {
  if (!confirm(`Xóa yêu cầu báo giá #YC-${id}?`)) return;
  await fetch(`/api/crm/leads/${id}`, { method: 'DELETE' });
  CRM.toast(`Đã xóa #YC-${id}`);
  if (CRM.view === 'leads') window.renderLeadsView(); else window.renderCustomersView();
};

window.renderLeadsView = async function () {
  const r = await fetch('/api/crm/customers').then(x => x.json());
  CRM.customers = r.customers || [];
  CRM.leads = r.leads || [];
  const openCnt = CRM.leads.filter(l => !['converted', 'lost'].includes(l.status)).length;
  if (document.getElementById('badgeLeads')) document.getElementById('badgeLeads').textContent = openCnt;

  const filtered = window._leadFilterStatus
    ? CRM.leads.filter(l => l.status === window._leadFilterStatus)
    : CRM.leads;

  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title"><i class="fa-solid fa-wand-magic-sparkles" style="color:#DB2777;"></i> Yêu Cầu Thiết Kế Hoa Theo Yêu Cầu &amp; Leads Báo Giá (${CRM.leads.length})</div>
        <div class="page-sub">Toàn bộ yêu cầu khách gửi từ trang <strong>Hoa Theo Yêu Cầu (Tải ảnh mẫu / AI thiết kế)</strong>, Chatbot &amp; Hotline chờ liên hệ báo giá</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <select class="f-select" onchange="window._leadFilterStatus=this.value;window.renderLeadsView()">
          <option value="" ${!window._leadFilterStatus?'selected':''}>Tất cả trạng thái (${CRM.leads.length})</option>
          <option value="new" ${window._leadFilterStatus==='new'?'selected':''}>Mới tiếp nhận</option>
          <option value="contacted" ${window._leadFilterStatus==='contacted'?'selected':''}>Đang tư vấn / Đã báo giá</option>
          <option value="converted" ${window._leadFilterStatus==='converted'?'selected':''}>Đã chốt thành đơn</option>
          <option value="lost" ${window._leadFilterStatus==='lost'?'selected':''}>Khách chưa đặt</option>
        </select>
        <button class="btn btn-primary" onclick="window.openAddCustomerModal('lead')"><i class="fa-solid fa-plus"></i> Thêm Yêu cầu / Lead thủ công</button>
      </div>
    </div>
    <div class="card">
      ${window.buildLeadsCardsHtml(filtered)}
    </div>
  `;
};

window.renderCustomersView = async function () {
  const r = await fetch('/api/crm/customers').then(x => x.json());
  CRM.customers = r.customers || [];
  CRM.leads = r.leads || [];
  const openLeadsCnt = CRM.leads.filter(l => !['converted', 'lost'].includes(l.status)).length;
  if (document.getElementById('badgeLeads')) document.getElementById('badgeLeads').textContent = openLeadsCnt;

  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title"><i class="fa-solid fa-users" style="color:var(--primary);"></i> Quản Trị Khách Hàng &amp; Leads Tiềm Năng</div>
        <div class="page-sub">Phân loại Khách lẻ / B2B / Việt kiều, tìm kiếm &amp; sắp xếp thông minh, nhắc lịch 49–100 ngày &amp; Hội Viên Trăm Tuổi</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="window.openAddCustomerModal('customer')"><i class="fa-solid fa-user-plus"></i> Thêm Khách hàng</button>
        <button class="btn" style="border-color:#F472B6;color:#BE185D;font-weight:700;" onclick="window.openAddCustomerModal('lead')"><i class="fa-solid fa-wand-magic-sparkles"></i> Thêm Lead / Báo giá</button>
        <a href="/api/crm/export-csv?type=customers" class="btn"><i class="fa-solid fa-file-excel" style="color:#16A34A;"></i> Xuất Excel</a>
      </div>
    </div>

    <!-- PINNED TOP: YÊU CẦU BÁO GIÁ HOA THEO YÊU CẦU & LEADS MỚI -->
    <div class="card" style="border:1.5px solid #FBCFE8;">
      <div class="card-title">
        <span style="color:#9D174D;"><i class="fa-solid fa-wand-magic-sparkles" style="color:#DB2777;"></i> Yêu Cầu Báo Giá Hoa Theo Yêu Cầu &amp; Leads Chờ Tư Vấn (${CRM.leads.length} yêu cầu • ${openLeadsCnt} đang mở)</span>
        <button class="btn btn-sm btn-primary" onclick="window.navigateCrm('leads')">Mở màn hình chuyên biệt →</button>
      </div>
      ${window.buildLeadsCardsHtml(CRM.leads.slice(0, 8))}
    </div>

    <div class="card">
      <div class="card-title" style="flex-wrap:wrap;gap:10px;">
        <span>Danh Sách Khách Hàng Đã Đặt (<span id="custCountBadge">${CRM.customers.length}</span>)</span>
        <div class="filter-bar" style="margin-bottom:0;flex:1;justify-content:flex-end;">
          <input type="text" id="custSearchInput" class="f-input" style="min-width:210px;" placeholder="Tìm tên khách hàng, SĐT, công ty, MST..." value="${CRM.esc(window._custSearchQuery)}" onkeydown="if(event.key==='Enter') window.renderCustomersTableRows()" oninput="window.renderCustomersTableRows()">
          <button type="button" class="btn btn-primary btn-sm" onclick="window.renderCustomersTableRows()" style="height:35px;padding:0 12px;"><i class="fa-solid fa-magnifying-glass"></i> Tìm kiếm</button>
          <select id="custSortSelect" class="f-select" onchange="window.renderCustomersTableRows()" title="Sắp xếp danh sách khách hàng">
            <option value="spend_desc" ${window._custSortBy==='spend_desc'?'selected':''}>💰 Giá trị đơn: Cao → Thấp</option>
            <option value="spend_asc" ${window._custSortBy==='spend_asc'?'selected':''}>💰 Giá trị đơn: Thấp → Cao</option>
            <option value="name_asc" ${window._custSortBy==='name_asc'?'selected':''}>🔤 Tên khách hàng: A → Z</option>
            <option value="name_desc" ${window._custSortBy==='name_desc'?'selected':''}>🔤 Tên khách hàng: Z → A</option>
            <option value="newest" ${window._custSortBy==='newest'?'selected':''}>🕒 Khách hàng: Mới → Cũ</option>
            <option value="oldest" ${window._custSortBy==='oldest'?'selected':''}>🕒 Khách hàng: Cũ → Mới</option>
          </select>
        </div>
      </div>
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>Khách Hàng &amp; Công Ty</th><th>Liên Hệ</th><th>Phân Loại &amp; Nguồn</th><th>Số Đơn / Tổng Chi</th><th>MST &amp; Nhắc Lịch</th><th>Thao Tác</th></tr></thead>
          <tbody id="custTableBody"></tbody>
        </table>
      </div>
    </div>
  `;
  window.renderCustomersTableRows();
};

window.openAddCustomerModal = function (type) {
  window.openCrmModal(type === 'lead' ? 'Thêm Lead Tiềm Năng Mới' : 'Thêm Khách Hàng Thủ Công', `
    <form onsubmit="window.submitAddCustomer(event,'${type}')">
      <div class="form-grid">
        <div class="fg"><label>Họ và tên *</label><input name="full_name" required></div>
        <div class="fg"><label>Số điện thoại *</label><input name="phone" required></div>
        <div class="fg"><label>Nguồn khách</label><select name="source"><option>Hotline / Zalo</option><option>Website</option><option>Facebook Ads</option><option>Google Ads</option><option>Đối tác B2B</option><option>Việt kiều</option></select></div>
        ${type === 'lead' ? `
          <div class="fg"><label>Nhu cầu tư vấn</label><input name="demand" placeholder="VD: Cần 2 kệ hoa viếng giao Q.3"></div>
        ` : `
          <div class="fg"><label>Phân loại khách</label><select name="customer_type"><option>Khách lẻ</option><option>Doanh nghiệp B2B</option><option>Việt kiều</option><option>VIP</option></select></div>
          <div class="fg"><label>Tên Công ty</label><input name="company_name"></div>
          <div class="fg"><label>Mã số thuế</label><input name="tax_code"></div>
          <div class="fg"><label>Email</label><input name="email"></div>
          <div class="fg"><label>Ngày nhắc chăm sóc (49/100 ngày)</label><input type="date" name="reminder_date"></div>
        `}
      </div>
      <div style="margin-top:14px;text-align:right;"><button type="submit" class="btn btn-primary">Lưu vào CRM</button></div>
    </form>
  `, '680px');
};

window.submitAddCustomer = async function (e, type) {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(e.target).entries());
  body.record_type = type;
  const r = await fetch('/api/crm/customers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(x => x.json());
  if (r.success) { CRM.toast('Đã lưu thành công!'); window.closeCrmModal(); window.renderCustomersView(); }
  else CRM.toast(r.error || 'Lỗi lưu dữ liệu');
};

window.updateLeadStatus = async function (id, status) {
  await fetch(`/api/crm/leads/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
  CRM.toast('Đã cập nhật trạng thái Lead!');
  if (CRM.view === 'leads') window.renderLeadsView(); else window.renderCustomersView();
};

window.openCustomerDetailModal = async function (cid) {
  const r = await fetch(`/api/crm/customers/${cid}`).then(x => x.json());
  if (!r.success || !r.customer) return CRM.toast('Không tải được hồ sơ khách hàng');
  const c = r.customer;
  const ords = r.orders || [];
  window.openCrmModal(`<i class="fa-solid fa-user-pen" style="color:var(--primary);"></i> Hồ Sơ &amp; Chỉnh Sửa Khách Hàng — ${CRM.esc(c.full_name)}`, `
    <form onsubmit="window.saveCustomerEdit(event, ${c.id})">
      <div class="form-grid">
        <div class="fg"><label>Họ và tên khách hàng *</label><input name="full_name" required value="${CRM.esc(c.full_name)}"></div>
        <div class="fg"><label>Số điện thoại *</label><input name="phone" required value="${CRM.esc(c.phone)}"></div>
        <div class="fg"><label>Email</label><input name="email" value="${CRM.esc(c.email || '')}"></div>
        <div class="fg"><label>Phân loại khách hàng</label>
          <select name="customer_type">
            ${['Khách lẻ','Doanh nghiệp B2B','Việt kiều','VIP'].map(t => `<option ${c.customer_type===t?'selected':''}>${t}</option>`).join('')}
          </select>
        </div>
        <div class="fg"><label>Nguồn khách hàng</label>
          <select name="source">
            ${['Website','Hotline / Zalo','Facebook Ads','Google Ads','Đối tác B2B','Việt kiều'].map(s => `<option ${c.source===s?'selected':''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="fg"><label>Ngày nhắc chăm sóc (49/100 ngày)</label><input type="date" name="reminder_date" value="${CRM.esc(c.reminder_date || '')}"></div>
        <div class="fg"><label>Tên Công ty (VAT / B2B)</label><input name="company_name" value="${CRM.esc(c.company_name || '')}"></div>
        <div class="fg"><label>Mã số thuế (MST)</label><input name="tax_code" value="${CRM.esc(c.tax_code || '')}"></div>
        <div class="fg" style="grid-column:1/-1;"><label>Địa chỉ ĐKKD / Liên hệ</label><input name="company_address" value="${CRM.esc(c.company_address || '')}"></div>
        <div class="fg" style="grid-column:1/-1;"><label>Ghi chú chăm sóc khách hàng</label><textarea name="notes" rows="2">${CRM.esc(c.notes || '')}</textarea></div>
      </div>
      <div style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn" style="color:#0068FF;" onclick="window.openOneClickZalo('${CRM.esc(c.phone)}','CSKH','${CRM.esc(c.full_name)}')"><i class="fa-solid fa-comment-dots"></i> Nhắn Zalo khách</button>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" onclick="window.closeCrmModal()">Đóng</button>
          <button type="submit" class="btn btn-primary"><i class="fa-solid fa-floppy-disk"></i> Lưu Thông Tin Khách Hàng</button>
        </div>
      </div>
    </form>

    <div style="margin-top:18px;padding-top:14px;border-top:1px dashed var(--border);">
      <div style="font-weight:800;font-size:13.5px;margin-bottom:8px;"><i class="fa-solid fa-clock-rotate-left" style="color:var(--primary);"></i> Lịch Sử Đơn Hàng Của Khách (${ords.length} đơn • Tổng chi: ${CRM.fmt(c.total_spent)})</div>
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>Mã Đơn</th><th>Ngày Đặt</th><th>Địa Chỉ Giao</th><th>Giá Trị</th><th>Thanh Toán</th><th>Trạng Thái</th></tr></thead>
          <tbody>
            ${ords.length ? ords.map(o => `
              <tr>
                <td><a href="javascript:void(0)" onclick="window.openOrderDetailModal('${CRM.esc(o.order_code)}')" style="font-weight:800;color:var(--primary);">${CRM.esc(o.order_code)}</a></td>
                <td>${String(o.created_at || '').slice(0,10)}</td>
                <td>${CRM.esc(o.delivery_address)}</td>
                <td><strong>${CRM.fmt(o.total_amount)}</strong></td>
                <td>${o.payment_status==='paid'?'<span class="badge b-green">Đã thu</span>':'<span class="badge b-orange">Chưa thu</span>'}</td>
                <td>${window.statusBadge(o.status)}</td>
              </tr>
            `).join('') : '<tr><td colspan="6" style="text-align:center;color:#94A3B8;padding:16px;">Chưa có đơn hàng liên kết.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `, '880px');
};

window.saveCustomerEdit = async function (e, cid) {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(e.target).entries());
  const r = await fetch(`/api/crm/customers/${cid}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(x => x.json());
  if (r.success) {
    CRM.toast('Đã cập nhật thông tin khách hàng thành công!');
    window.closeCrmModal();
    window.renderCustomersView();
  } else CRM.toast(r.error || 'Lỗi lưu thông tin');
};

// =========================================================================
// 6. PRODUCT PRICE LIST & MARGIN WINDOW + QUICK EDIT (PRICE, IMAGE, INFO) (#3)
// =========================================================================
window.renderProductsPriceView = async function () {
  const r = await fetch('/api/products?limit=60').then(x => x.json());
  CRM.products = r.products || r || [];
  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title"><i class="fa-solid fa-tags" style="color:var(--primary);"></i> Bảng Giá Niêm Yết &amp; Biên Lợi Nhuận (${CRM.products.length} SKU)</div>
        <div class="page-sub">Nhấn vào từng dòng hoặc nút <strong>Sửa</strong> để điều chỉnh nhanh Giá niêm yết, Giá cốt NCC, Hình ảnh &amp; thông tin sản phẩm</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <input class="f-input" id="prodPriceSearch" placeholder="Tìm theo SKU hoặc tên mẫu hoa..." oninput="window.filterPriceTable()">
        <select class="f-select" id="prodPriceCat" onchange="window.filterPriceTable()">
          <option value="">Tất cả danh mục</option>
          <option value="vong-hoa">Vòng Hoa (vong-hoa)</option>
          <option value="ke-hoa">Kệ Hoa (ke-hoa)</option>
          <option value="chau-hoa">Chậu Hoa (chau-hoa)</option>
          <option value="lan-ho-diep">Lan Hồ Điệp (lan-ho-diep)</option>
          <option value="gio-trai-cay">Giỏ Trái Cây (gio-trai-cay)</option>
        </select>
      </div>
    </div>
    <div class="card">
      <div class="tbl-wrap" id="priceTableWrap"></div>
    </div>
  `;
  window.filterPriceTable();
};

window.filterPriceTable = function () {
  const q = (document.getElementById('prodPriceSearch')?.value || '').trim().toLowerCase();
  const cat = document.getElementById('prodPriceCat')?.value || '';
  const list = (CRM.products || []).filter(p => {
    const okQ = !q || String(p.name || '').toLowerCase().includes(q) || String(p.sku || '').toLowerCase().includes(q);
    const okC = !cat || p.category_id === cat;
    return okQ && okC;
  });
  const wrap = document.getElementById('priceTableWrap');
  if (!wrap) return;
  wrap.innerHTML = `
    <table>
      <thead><tr><th>SKU</th><th>Mẫu Hoa</th><th>Danh Mục</th><th>Giá Niêm Yết</th><th>Giá Cốt NCC</th><th>Lợi Nhuận Gộp</th><th>Đã Bán</th><th>Thao Tác</th></tr></thead>
      <tbody>
        ${list.map(p => {
          const cost = Number(p.cost_price) || Math.round(Number(p.price) * 0.62);
          const profit = Number(p.price) - cost;
          const pct = p.price ? Math.round((profit / p.price) * 100) : 0;
          return `
            <tr style="cursor:pointer;" onclick="window.openProductEditModal(${p.id})">
              <td><strong>${CRM.esc(p.sku || '#' + p.id)}</strong></td>
              <td style="display:flex;align-items:center;gap:10px;"><img src="${CRM.esc(p.image || '/uploads/sku_vong_hoa.jpg')}" onerror="this.src='/uploads/sku_vong_hoa.jpg'" style="width:42px;height:42px;border-radius:8px;object-fit:cover;border:1px solid var(--border);"><div><strong style="color:var(--primary);">${CRM.esc(p.name)}</strong><div style="font-size:11px;color:#64748B;">${CRM.esc((p.short_desc || '').slice(0,55))}</div></div></td>
              <td><span class="badge b-blue">${CRM.esc(p.category_id)}</span></td>
              <td><strong>${CRM.fmt(p.price)}</strong></td>
              <td>${CRM.fmt(cost)}</td>
              <td><span class="badge b-green">+${CRM.fmt(profit)} (${pct}%)</span></td>
              <td>${p.orders_count || 0} lượt</td>
              <td onclick="event.stopPropagation()">
                <button class="btn btn-sm btn-primary" onclick="window.openProductEditModal(${p.id})"><i class="fa-solid fa-pen-to-square"></i> Sửa</button>
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
};

window.openProductEditModal = function (pid) {
  const p = (CRM.products || []).find(x => Number(x.id) === Number(pid));
  if (!p) return CRM.toast('Không tìm thấy sản phẩm');
  const cost = Number(p.cost_price) || Math.round(Number(p.price) * 0.62);
  const presetImgs = [
    '/uploads/sku_vong_hoa.jpg', '/uploads/sku_thanh_gia.jpg', '/uploads/sku_chau_hoa.jpg',
    '/uploads/sku_chau_hoa_2.jpg', '/uploads/sku_lan_trang.jpg', '/uploads/sku_lan_tim.jpg',
    '/uploads/sku_lan_vang.jpg', '/uploads/sku_trai_cay.jpg'
  ];
  window.openCrmModal(`<i class="fa-solid fa-pen-to-square" style="color:var(--primary);"></i> Chỉnh Sửa Sản Phẩm &amp; Bảng Giá — ${CRM.esc(p.sku || '#' + p.id)}`, `
    <form id="crmProdEditForm" onsubmit="window.saveProductQuickEdit(event, ${p.id})">
      <div class="detail-2col" style="grid-template-columns:240px 1fr;">
        <div>
          <img id="peImgPreview" src="${CRM.esc(p.image || '/uploads/sku_vong_hoa.jpg')}" onerror="this.src='/uploads/sku_vong_hoa.jpg'" style="width:100%;height:220px;object-fit:cover;border-radius:10px;border:1px solid var(--border);margin-bottom:8px;">
          <div class="fg" style="margin-bottom:8px;">
            <label>Đường dẫn hình ảnh</label>
            <input name="image" id="peImgInput" value="${CRM.esc(p.image || '')}" oninput="document.getElementById('peImgPreview').src=this.value">
          </div>
          <label class="btn btn-sm" style="width:100%;justify-content:center;cursor:pointer;margin-bottom:8px;">
            <i class="fa-solid fa-upload"></i> Tải ảnh mới từ máy
            <input type="file" accept="image/*" style="display:none;" onchange="window.uploadCrmProdImg(this)">
          </label>
          <div style="font-size:11px;font-weight:700;color:#64748B;margin-bottom:4px;">Hoặc chọn nhanh ảnh SKU:</div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
            ${presetImgs.map(im => `<img src="${im}" style="width:100%;height:42px;object-fit:cover;border-radius:6px;cursor:pointer;border:1px solid var(--border);" onclick="document.getElementById('peImgInput').value='${im}';document.getElementById('peImgPreview').src='${im}';">`).join('')}
          </div>
        </div>
        <div>
          <div class="form-grid">
            <div class="fg"><label>Mã SKU *</label><input name="sku" required value="${CRM.esc(p.sku || '')}"></div>
            <div class="fg"><label>Danh mục</label>
              <select name="category_id">
                ${['vong-hoa','ke-hoa','chau-hoa','lan-ho-diep','gio-trai-cay'].map(c => `<option value="${c}" ${p.category_id===c?'selected':''}>${c}</option>`).join('')}
              </select>
            </div>
            <div class="fg" style="grid-column:1/-1;"><label>Tên mẫu hoa *</label><input name="name" required value="${CRM.esc(p.name)}"></div>
            <div class="fg"><label>Giá Niêm Yết (VNĐ) *</label><input type="number" name="price" id="pePrice" required value="${Number(p.price || 0)}" oninput="window.recalcProdMargin()"></div>
            <div class="fg"><label>Giá Cốt NCC (VNĐ) *</label><input type="number" name="cost_price" id="peCost" required value="${cost}" oninput="window.recalcProdMargin()"></div>
            <div class="fg"><label>Giá gốc trước Sale (tùy chọn)</label><input type="number" name="original_price" value="${p.original_price || ''}"></div>
            <div class="fg"><label>Tồn kho</label><input type="number" name="stock" value="${p.stock || 50}"></div>
          </div>
          <div id="peMarginPreview" style="margin:10px 0;padding:9px 12px;border-radius:8px;background:#ECFDF5;border:1px solid #A7F3D0;color:#065F46;font-size:12.5px;font-weight:700;"></div>
          <div class="fg"><label>Mô tả ngắn hiển thị</label><textarea name="short_desc" rows="2">${CRM.esc(p.short_desc || '')}</textarea></div>
          <div style="margin-top:12px;padding:12px;border-radius:10px;background:#F8FAFC;border:1px solid var(--border);">
            <div style="font-size:12px;font-weight:800;color:#1E293B;margin-bottom:8px;"><i class="fa-solid fa-list-check" style="color:var(--primary);"></i> Thông số &amp; Đặc điểm kỹ thuật chi tiết</div>
            <div class="form-grid">
              <div class="fg"><label>Hoa chủ đạo / Thành phần</label><input name="flowers_used" value="${CRM.esc(p.flowers_used || '')}" placeholder="VD: Lan hồ điệp trắng, cúc mẫu đơn..."></div>
              <div class="fg"><label>Kích thước tiêu chuẩn</label><input name="dimensions" value="${CRM.esc(p.dimensions || '')}" placeholder="VD: Cao ~180cm - Rộng ~90cm"></div>
              <div class="fg"><label>Phù hợp nghi thức</label>
                <select name="religion">
                  <option value="all" ${(p.religion||'all')==='all'?'selected':''}>Phù hợp mọi nghi thức</option>
                  <option value="phatgiao" ${p.religion==='phatgiao'||p.religion==='buddhism'?'selected':''}>Tang lễ Phật Giáo</option>
                  <option value="conggiao" ${p.religion==='conggiao'||p.religion==='catholic'?'selected':''}>Tang lễ Công Giáo</option>
                  <option value="chung" ${p.religion==='chung'?'selected':''}>Trang trọng hiện đại</option>
                </select>
              </div>
              <div class="fg"><label>Độ tươi bền hoa</label><input name="freshness_duration" value="${CRM.esc(p.freshness_duration || 'Cam kết giữ tươi trang trọng từ 3 đến 5 ngày trong tang lễ')}"></div>
              <div class="fg"><label>Thời gian hoàn thiện</label><input name="prep_time" value="${CRM.esc(p.prep_time || '45 – 60 phút cắm hoa và chụp ảnh duyệt trước khi xuất xưởng')}"></div>
              <div class="fg"><label>Bảo hành &amp; Đối soát</label><input name="warranty_policy" value="${CRM.esc(p.warranty_policy || 'Chụp ảnh QC 2 chiều trước khi đi và khi bàn giao tại tang lễ')}"></div>
            </div>
          </div>
          <label style="display:inline-flex;align-items:center;gap:6px;margin-top:8px;font-size:12.5px;font-weight:700;cursor:pointer;">
            <input type="checkbox" name="is_bestseller" ${p.is_bestseller ? 'checked' : ''}> Gắn nhãn 🔥 Đặt nhiều nhất (Ưu tiên Trang chủ)
          </label>
          <div style="margin-top:14px;display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn" onclick="window.closeCrmModal()">Hủy</button>
            <button type="submit" class="btn btn-primary"><i class="fa-solid fa-floppy-disk"></i> Lưu &amp; Đồng Bộ Website</button>
          </div>
        </div>
      </div>
    </form>
  `, '860px');
  window.recalcProdMargin();
};

window.recalcProdMargin = function () {
  const price = Number(document.getElementById('pePrice')?.value || 0);
  const cost = Number(document.getElementById('peCost')?.value || 0);
  const prof = price - cost;
  const pct = price > 0 ? Math.round((prof / price) * 100) : 0;
  const el = document.getElementById('peMarginPreview');
  if (el) el.innerHTML = `<i class="fa-solid fa-chart-line"></i> Lợi nhuận gộp dự kiến: <strong>${CRM.fmt(prof)}</strong> (${pct}% biên lợi nhuận)`;
};

window.uploadCrmProdImg = async function (input) {
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const r = await fetch('/api/cms/media', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: file.name, dataUrl: reader.result })
      }).then(x => x.json());
      if (r.success && r.url) {
        document.getElementById('peImgInput').value = r.url;
        document.getElementById('peImgPreview').src = r.url;
        CRM.toast('Đã tải ảnh mới lên thư viện!');
      } else CRM.toast('Không tải được ảnh, vui lòng thử lại.');
    } catch (e) { CRM.toast('Lỗi tải ảnh.'); }
  };
  reader.readAsDataURL(file);
};

window.saveProductQuickEdit = async function (e, pid) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const body = Object.fromEntries(fd.entries());
  body.is_bestseller = e.target.is_bestseller?.checked ? 1 : 0;
  const r = await fetch(`/api/crm/products/${pid}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(x => x.json());
  if (r.success) {
    CRM.toast('Đã cập nhật sản phẩm & đồng bộ giá/ảnh lên Website!');
    window.closeCrmModal();
    window.renderProductsPriceView();
  } else CRM.toast(r.error || 'Lỗi lưu sản phẩm');
};

// =========================================================================
// 7. 6 PARTNER SUPPLIERS (RANKING, SANCTIONS, FALLBACK #1 -> #2) (#6)
// =========================================================================
window.renderSuppliersView = async function () {
  const r = await fetch('/api/crm/suppliers').then(x => x.json());
  CRM.suppliers = r.suppliers || [];
  const penalties = r.penalties || [];

  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title"><i class="fa-solid fa-store" style="color:var(--primary);"></i> Quản Trị Nhà Cung Cấp Đối Tác (Ranking • Chế Tài • Công Nợ)</div>
        <div class="page-sub">Đánh giá tự động theo Tỷ lệ hoàn thành, khoảng cách vị trí &amp; xử phạt — Tự động đẩy sang NCC ưu tiên #2 khi NCC #1 từ chối</div>
      </div>
      <a href="/api/crm/export-csv?type=suppliers" class="btn"><i class="fa-solid fa-file-excel" style="color:#16A34A;"></i> Xuất bảng NCC</a>
    </div>

    <div class="card">
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>Hạng</th><th>Shop Hoa Đối Tác &amp; Vị Trí</th><th>Ranking</th><th>Hoàn Thành / Từ Chối</th><th>Phạt / Chế Tài</th><th>Công Nợ Chưa Quyết Toán</th><th>Thao Tác</th></tr></thead>
          <tbody>
            ${CRM.suppliers.map(s => `
              <tr>
                <td><span class="badge ${s.priority_rank<=2?'b-green':'b-blue'}">#${s.priority_rank}</span></td>
                <td>
                  <strong>${CRM.esc(s.name)}</strong> <span class="badge b-gray">${CRM.esc(s.hub_code)}</span>
                  <div style="font-size:11.5px;color:#475569;"><i class="fa-solid fa-location-dot" style="color:#EF4444;"></i> ${CRM.esc(s.district)} • ${CRM.esc(s.delivery_time_est)}</div>
                  <div style="font-size:11px;color:#64748B;">Khu vực: ${CRM.esc(s.assigned_areas)}</div>
                </td>
                <td><strong style="font-size:15px;color:${s.ranking_score>=92?'#16A34A':'#EA580C'};">${s.ranking_score}/100</strong><div style="font-size:11px;color:#64748B;">★ ${s.rating} • ${s.completion_rate}% đúng hẹn</div></td>
                <td><span class="badge b-green">${s.completed_orders} xong</span> <span class="badge b-red">${s.rejected_orders} từ chối</span></td>
                <td style="color:#DC2626;font-weight:700;">${CRM.fmt(s.penalty_total)}</td>
                <td><strong style="color:#EA580C;">${CRM.fmt(s.calculated_balance_due)}</strong><div style="font-size:11px;color:#16A34A;">Đã trả: ${CRM.fmt(s.total_settled)}</div></td>
                <td>
                  <div style="display:flex;gap:4px;flex-wrap:wrap;">
                    <a href="/admin.html?role=supplier&partner_id=${s.id}" target="_blank" class="btn btn-sm btn-primary" title="Mở Mini-Portal NCC"><i class="fa-solid fa-arrow-up-right-from-square"></i> Portal</a>
                    <button class="btn btn-sm btn-danger" onclick="window.addSupplierPenalty(${s.id},'${CRM.esc(s.name)}')">Phạt</button>
                    <button class="btn btn-sm btn-success" onclick="window.settleSupplierDebt(${s.id}, ${s.calculated_balance_due}, '${CRM.esc(s.name)}')">Quyết toán</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-title">Nhật Ký Xử Phạt &amp; Chế Tài Nhà Cung Cấp (${penalties.length})</div>
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>Ngày</th><th>NCC ID</th><th>Mã Đơn</th><th>Lý Do Xử Phạt / Chế Tài</th><th>Số Tiền Khấu Trừ</th></tr></thead>
          <tbody>
            ${penalties.map(p => `<tr><td>${String(p.created_at).slice(0,10)}</td><td>NCC #${p.partner_id}</td><td><strong>${CRM.esc(p.order_code || '—')}</strong></td><td>${CRM.esc(p.reason)}</td><td style="color:#DC2626;font-weight:700;">-${CRM.fmt(p.amount)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  window.renderCustomersTableRows();
};

window.addSupplierPenalty = async function (pid, name) {
  const reason = prompt(`Nhập lý do xử phạt / chế tài cho ${name}:`, 'Giao trễ SLA / Sai chữ dải băng rôn');
  if (!reason) return;
  const amount = Number(prompt('Số tiền phạt khấu trừ công nợ (VNĐ):', '200000') || 0);
  await fetch(`/api/crm/suppliers/${pid}/penalty`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason, amount }) });
  CRM.toast(`Đã ghi nhận chế tài -${CRM.fmt(amount)} cho ${name}!`);
  window.renderSuppliersView();
};

window.settleSupplierDebt = async function (pid, due, name) {
  if (!confirm(`Xác nhận Kế toán chuyển khoản quyết toán ${CRM.fmt(due)} cho ${name}?`)) return;
  await fetch(`/api/crm/suppliers/${pid}/settle`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: due }) });
  CRM.toast(`Đã chốt quyết toán ${CRM.fmt(due)} cho ${name}!`);
  window.navigateCrm(CRM.view);
};

// =========================================================================
// 8. DEDICATED SUPPLIER / SHIPPER RBAC PORTAL VIEW
// =========================================================================
window.renderSupplierPortalView = async function () {
  const pid = CRM.partnerId || 1;
  const [oRes, sRes] = await Promise.all([
    fetch(`/api/crm/orders?partner_id=${pid}`).then(r => r.json()),
    fetch('/api/crm/suppliers').then(r => r.json())
  ]);
  const orders = oRes.orders || [];
  const me = (sRes.suppliers || []).find(s => Number(s.id) === Number(pid)) || (sRes.suppliers || [])[0] || {};

  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title"><i class="fa-solid fa-truck-fast" style="color:#EA580C;"></i> Cổng Vận Hành Nhà Cung Cấp / Giao Vận — ${CRM.esc(me.name || 'NCC #' + pid)}</div>
        <div class="page-sub">Cập nhật trạng thái đơn trực tiếp: Xác nhận • Từ chối (5 lý do → tự đẩy NCC #2) • Đang cắm • Chụp ảnh QC • Giao Shipper • Hoàn thành</div>
      </div>
      ${CRM.role !== 'supplier' ? `<select class="f-select" onchange="CRM.partnerId=Number(this.value);window.renderSupplierPortalView()">${(sRes.suppliers||[]).map(s=>`<option value="${s.id}" ${Number(s.id)===Number(pid)?'selected':''}>Xem cổng: #${s.priority_rank} ${CRM.esc(s.name)}</option>`).join('')}</select>` : ''}
    </div>

    <div class="misa-kpi-grid">
      <div class="misa-kpi purple"><div class="misa-kpi-lbl">Đơn được giao</div><div class="misa-kpi-val">${orders.length}</div><div class="misa-kpi-sub">${me.active_orders || 0} đơn đang mở</div></div>
      <div class="misa-kpi blue"><div class="misa-kpi-lbl">Điểm Ranking Shop</div><div class="misa-kpi-val">${me.ranking_score || 96}/100</div><div class="misa-kpi-sub">Hạng ưu tiên #${me.priority_rank || 1}</div></div>
      <div class="misa-kpi cyan"><div class="misa-kpi-lbl">Công nợ chờ quyết toán</div><div class="misa-kpi-val">${CRM.fmt(me.calculated_balance_due || 0)}</div><div class="misa-kpi-sub">Đã nhận: ${CRM.fmt(me.total_settled || 0)}</div></div>
      <div class="misa-kpi orange"><div class="misa-kpi-lbl">Tổng chế tài / Phạt</div><div class="misa-kpi-val">${CRM.fmt(me.penalty_total || 0)}</div><div class="misa-kpi-sub">Tỷ lệ xong: ${me.completion_rate || 98}%</div></div>
    </div>

    <div class="card">
      <div class="card-title">Danh Sách Đơn Hàng Được Phân Bổ Cho Shop (${orders.length})</div>
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>Mã Đơn &amp; Hạn Giao</th><th>Mẫu Hoa &amp; Dải Băng</th><th>Điểm Giao</th><th>Trạng Thái Shop</th><th>Cập Nhật Tiến Độ Thực Hiện (1-Chạm)</th></tr></thead>
          <tbody>
            ${orders.map(o => `
              <tr>
                <td><strong>${CRM.esc(o.order_code)}</strong><div style="font-size:11.5px;color:#DC2626;font-weight:700;">${CRM.esc(o.delivery_date)} • ${CRM.esc(o.delivery_time_slot)}</div></td>
                <td><strong>${CRM.esc(o.items_summary || 'Kệ Hoa Viếng')}</strong><div style="font-size:11.5px;color:#854D0E;">Băng: "${CRM.esc(o.ribbon_text || o.item_ribbon || 'Thành Kính Phân Ưu')}"</div></td>
                <td style="max-width:200px;">${CRM.esc(o.delivery_address)}</td>
                <td>${window.supplierStatusBadge(o.supplier_status)}</td>
                <td>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;">
                    <button class="btn btn-sm btn-primary" onclick="window.supplierStepUpdate('${CRM.esc(o.order_code)}','confirmed')">1. Xác nhận</button>
                    <button class="btn btn-sm" style="background:#F3E8FF;color:#7E22CE;border-color:#DDD6FE;" onclick="window.supplierStepUpdate('${CRM.esc(o.order_code)}','crafting')">2. Đang cắm</button>
                    <button class="btn btn-sm btn-warning" onclick="window.supplierStepUpdate('${CRM.esc(o.order_code)}','qc_submitted')">3. Gửi ảnh QC</button>
                    <button class="btn btn-sm" style="background:#E0F2FE;color:#0369A1;" onclick="window.supplierStepUpdate('${CRM.esc(o.order_code)}','handed_to_shipper')">4. Giao Shipper</button>
                    <button class="btn btn-sm btn-success" onclick="window.supplierStepUpdate('${CRM.esc(o.order_code)}','delivered')">5. Hoàn thành</button>
                    <button class="btn btn-sm btn-danger" onclick="window.openDispatchFallbackModal('${CRM.esc(o.order_code)}', ${pid})">Từ chối (→ NCC #2)</button>
                  </div>
                </td>
              </tr>
            `).join('') || '<tr><td colspan="5" style="text-align:center;padding:30px;color:#94A3B8;">Hiện chưa có đơn nào được phân bổ cho nhà cung cấp này.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;
  window.renderCustomersTableRows();
};

window.supplierStepUpdate = async function (code, st) {
  let note = '';
  let driver = '';
  if (st === 'handed_to_shipper') driver = prompt('Nhập tên Tài xế / Shipper nhận hoa:', 'Anh Hùng — Ahamove Hoa Tươi') || '';
  if (st === 'qc_submitted') note = 'Shop đã cắm xong & đính kèm ảnh thực tế gửi Admin duyệt QC';
  await fetch(`/api/crm/orders/${encodeURIComponent(code)}/supplier-update`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ supplier_status: st, assigned_driver: driver, note, actor: `NCC #${CRM.partnerId || 1}` })
  });
  CRM.toast(`Đã cập nhật tiến độ đơn ${code} → ${st}!`);
  window.renderSupplierPortalView();
};

// =========================================================================
// 9. VAT INVOICES (NO MISA) + DRAFT INVOICE FILE + TAX PORTAL EXPORT (#7 & #13)
// =========================================================================
function numberToVietnameseWords(num) {
  num = Math.round(Number(num) || 0);
  if (num === 0) return 'Không đồng';
  const units = ['', 'nghìn', 'triệu', 'tỷ'];
  const digits = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  function readTriple(n) {
    const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), u = n % 10;
    let s = '';
    if (h > 0) s += digits[h] + ' trăm ';
    if (t > 1) s += digits[t] + ' mươi ' + (u === 1 ? 'mốt' : u === 5 ? 'lăm' : u > 0 ? digits[u] : '');
    else if (t === 1) s += 'mười ' + (u === 5 ? 'lăm' : u > 0 ? digits[u] : '');
    else if (t === 0 && u > 0) s += (h > 0 ? 'lẻ ' : '') + digits[u];
    return s.trim();
  }
  let res = '', i = 0;
  while (num > 0) {
    const g = num % 1000;
    if (g > 0) res = readTriple(g) + (units[i] ? ' ' + units[i] : '') + ' ' + res;
    num = Math.floor(num / 1000);
    i++;
  }
  res = res.trim();
  return res.charAt(0).toUpperCase() + res.slice(1) + ' đồng chẵn.';
}

window._selectedInvIdx = 0;
window.renderInvoicesView = async function () {
  const r = await fetch('/api/crm/invoices').then(x => x.json());
  CRM.invoices = r.invoices || [];
  const sel = CRM.invoices[window._selectedInvIdx] || CRM.invoices[0];
  let selDetail = null;
  if (sel) {
    try { selDetail = await fetch(`/api/crm/invoices/${sel.id}/detail`).then(x => x.json()); } catch (e) {}
  }
  const selItems = selDetail?.items || [];
  const selOrder = selDetail?.order || {};

  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title"><i class="fa-solid fa-file-invoice-dollar" style="color:var(--primary);"></i> Quản Lý Hóa Đơn VAT &amp; Xuất File Cổng Thuế (Kế Toán)</div>
        <div class="page-sub">Đầy đủ thông tin đơn hàng &amp; doanh nghiệp • Tạo file Hóa đơn mẫu gửi khách kiểm tra trước • Tải file CSV chuẩn Cổng Thuế Điện Tử</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <a href="/api/crm/export-csv?type=invoices" class="btn"><i class="fa-solid fa-file-excel" style="color:#16A34A;"></i> Tải DS Hóa đơn (Excel)</a>
        <button class="btn btn-primary" onclick="window.openNewInvoiceModal()"><i class="fa-solid fa-plus"></i> Tạo đề nghị xuất VAT</button>
      </div>
    </div>

    <div class="split-view" style="grid-template-columns:1fr 390px;">
      <div class="card" style="padding:12px;">
        <div class="tbl-wrap">
          <table>
            <thead><tr><th>Số Đề Nghị &amp; Đơn</th><th>Số Hóa Đơn</th><th>Mã Tra Cứu</th><th>Ngày Xuất</th><th>Tình Trạng</th><th>Doanh Nghiệp / MST</th><th>Tổng Tiền</th></tr></thead>
            <tbody>
              ${CRM.invoices.map((iv, idx) => `
                <tr style="cursor:pointer;${idx===window._selectedInvIdx?'background:#EFF6FF;':''}" onclick="window._selectedInvIdx=${idx};window.renderInvoicesView()">
                  <td><strong style="color:var(--primary);">${CRM.esc(iv.request_no)}</strong><div style="font-size:11px;color:#64748B;">${CRM.esc(iv.order_code)}</div></td>
                  <td>${CRM.esc(iv.invoice_no || '—')}</td>
                  <td><span style="font-family:monospace;font-size:11.5px;">${CRM.esc(iv.lookup_code || '—')}</span></td>
                  <td>${CRM.esc(iv.issued_date || '—')}</td>
                  <td>${iv.status==='issued'?'<span class="badge b-green">Đã phát hành</span>':'<span class="badge b-orange">Chờ xuất VAT</span>'}</td>
                  <td><strong>${CRM.esc(iv.customer_name)}</strong><div style="font-size:11px;color:#64748B;">MST: ${CRM.esc(iv.tax_code)}</div></td>
                  <td><strong>${CRM.fmt(iv.total_amount)}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>Hồ Sơ Xuất Hóa Đơn VAT</span>${sel ? (sel.status==='issued'?'<span class="badge b-green">Đã xuất</span>':'<span class="badge b-orange">Chờ xuất</span>') : ''}</div>
        ${sel ? `
          <div style="background:#F8FAFC;border:1px solid var(--border);border-radius:9px;padding:10px 12px;margin-bottom:10px;font-size:12px;line-height:1.6;">
            <div style="font-weight:800;color:#0F172A;margin-bottom:4px;"><i class="fa-solid fa-building" style="color:var(--primary);"></i> 1. Thông tin Doanh nghiệp mua</div>
            <div><strong>Đơn vị:</strong> ${CRM.esc(sel.customer_name)}</div>
            <div><strong>MST:</strong> <strong style="color:var(--primary);">${CRM.esc(sel.tax_code || 'Chưa nhập')}</strong></div>
            <div><strong>Địa chỉ ĐKKD:</strong> ${CRM.esc(sel.company_address)}</div>
            <div><strong>Email nhận HĐ:</strong> ${CRM.esc(sel.email || '—')}</div>
          </div>

          <div style="background:#F8FAFC;border:1px solid var(--border);border-radius:9px;padding:10px 12px;margin-bottom:10px;font-size:12px;line-height:1.6;">
            <div style="font-weight:800;color:#0F172A;margin-bottom:4px;"><i class="fa-solid fa-receipt" style="color:#EA580C;"></i> 2. Thông tin Đơn hàng gốc</div>
            <div><strong>Mã đơn:</strong> <a href="javascript:void(0)" onclick="window.openOrderDetailModal('${CRM.esc(sel.order_code)}')" style="color:var(--primary);font-weight:700;">${CRM.esc(sel.order_code)}</a> (${String(selOrder.created_at || sel.created_at || '').slice(0,10)})</div>
            <div><strong>Hình thức TT:</strong> ${selOrder.payment_method === 'cod' ? 'Tiền mặt / CK' : 'Chuyển khoản (PayOS / Ngân hàng)'}</div>
            <div><strong>Hàng hóa:</strong> ${selItems.length ? selItems.map(it => `${CRM.esc(it.product_name)} (x${it.quantity})`).join(', ') : 'Dịch vụ hoa viếng tang lễ'}</div>
          </div>

          <div style="font-size:12.5px;">
            <div style="display:flex;justify-content:space-between;margin:4px 0;"><span>Cộng tiền hàng (chưa thuế):</span><strong>${CRM.fmt(sel.subtotal)}</strong></div>
            <div style="display:flex;justify-content:space-between;margin:4px 0;"><span>Thuế suất GTGT (8%):</span><strong>${CRM.fmt(sel.vat_amount)}</strong></div>
            <div style="display:flex;justify-content:space-between;margin:6px 0;font-size:15px;"><strong>Tổng thanh toán:</strong><strong style="color:#16A34A;">${CRM.fmt(sel.total_amount)}</strong></div>
            <div style="font-size:11px;color:#64748B;font-style:italic;margin-bottom:10px;">Bằng chữ: ${numberToVietnameseWords(sel.total_amount)}</div>
          </div>

          <div style="display:grid;gap:7px;">
            <button class="btn btn-primary" style="justify-content:center;" onclick="window.openVatDraftPreview(${sel.id})"><i class="fa-solid fa-file-lines"></i> Xem &amp; Xuất File Hóa Đơn Mẫu (Gửi Khách Check)</button>
            <a href="/api/crm/invoices/${sel.id}/export-tax" class="btn btn-success" style="justify-content:center;"><i class="fa-solid fa-file-arrow-down"></i> Tải File Đơn/HĐ Xuất Thủ Công Cổng Thuế (.CSV)</a>
            ${sel.status !== 'issued' ? `<button class="btn" style="justify-content:center;" onclick="window.issueVatInvoice(${sel.id})"><i class="fa-solid fa-stamp"></i> Xác Nhận Đã Phát Hành (Nhập Số HĐ Cổng Thuế)</button>` : `<div style="background:#ECFDF5;border:1px solid #A7F3D0;padding:8px 10px;border-radius:8px;font-size:12px;color:#065F46;">Số HĐ: <strong>${CRM.esc(sel.invoice_no)}</strong> • Mã tra cứu: <strong>${CRM.esc(sel.lookup_code)}</strong></div>`}
          </div>
        ` : '<div style="color:#94A3B8;">Chọn 1 dòng hóa đơn bên trái.</div>'}
      </div>
    </div>
  `;
  window.renderCustomersTableRows();
};

window.buildVatDraftHtml = function (detail) {
  const iv = detail.invoice;
  const ord = detail.order || {};
  const s = detail.seller;
  const items = detail.items?.length ? detail.items : [{ product_name: 'Dịch vụ Hoa Viếng Tang Lễ Blackstones', quantity: 1, product_price: iv.total_amount }];
  const dt = iv.issued_date || new Date().toISOString().slice(0, 10);
  const [y, m, d] = dt.split('-');

  return `
    <div id="vatDraftSheet" style="background:#fff;border:1.5px solid #CBD5E1;padding:26px 28px;border-radius:10px;color:#0F172A;font-family:'Times New Roman',serif;line-height:1.5;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0F172A;padding-bottom:12px;margin-bottom:14px;">
        <div>
          <div style="font-size:16px;font-weight:700;text-transform:uppercase;color:#1E3A8A;">${CRM.esc(s.company_name)}</div>
          <div style="font-size:13px;">Mã số thuế: <strong>${CRM.esc(s.tax_code)}</strong></div>
          <div style="font-size:13px;">Địa chỉ: ${CRM.esc(s.address)}</div>
          <div style="font-size:13px;">Điện thoại: ${CRM.esc(s.phone)} • TK: ${CRM.esc(s.bank_account)}</div>
        </div>
        <div style="text-align:right;font-size:12.5px;">
          <div><strong>Mẫu số: 1C26TBB</strong></div>
          <div>Số đề nghị: <strong>${CRM.esc(iv.request_no)}</strong></div>
          <div>Số hóa đơn: <strong style="color:#DC2626;">${CRM.esc(iv.invoice_no || 'BẢN NHÁP KIỂM TRA')}</strong></div>
        </div>
      </div>

      <div style="text-align:center;margin-bottom:16px;">
        <div style="font-size:20px;font-weight:700;text-transform:uppercase;color:#B91C1C;">HÓA ĐƠN GIÁ TRỊ GIA TĂNG (BẢN MẪU KIỂM TRA)</div>
        <div style="font-size:13px;font-style:italic;">Ngày ${d || '26'} tháng ${m || '11'} năm ${y || '2026'} • Mã đơn hàng: ${CRM.esc(iv.order_code)}</div>
      </div>

      <div style="font-size:13.5px;margin-bottom:14px;background:#F8FAFC;padding:10px 14px;border:1px dashed #94A3B8;border-radius:6px;">
        <div>Họ tên người mua hàng: <strong>${CRM.esc(ord.customer_name || iv.customer_name)}</strong></div>
        <div>Tên đơn vị: <strong>${CRM.esc(iv.customer_name)}</strong></div>
        <div>Mã số thuế: <strong>${CRM.esc(iv.tax_code)}</strong></div>
        <div>Địa chỉ: ${CRM.esc(iv.company_address)}</div>
        <div>Email nhận hóa đơn: ${CRM.esc(iv.email || '—')} &nbsp;|&nbsp; Hình thức thanh toán: <strong>${ord.payment_method === 'cod' ? 'TM/CK' : 'Chuyển khoản'}</strong></div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:14px;">
        <thead>
          <tr style="background:#EFF6FF;">
            <th style="border:1px solid #94A3B8;padding:7px;text-align:center;">STT</th>
            <th style="border:1px solid #94A3B8;padding:7px;">Tên hàng hóa, dịch vụ</th>
            <th style="border:1px solid #94A3B8;padding:7px;text-align:center;">ĐVT</th>
            <th style="border:1px solid #94A3B8;padding:7px;text-align:center;">SL</th>
            <th style="border:1px solid #94A3B8;padding:7px;text-align:right;">Đơn giá chưa thuế</th>
            <th style="border:1px solid #94A3B8;padding:7px;text-align:right;">Thành tiền chưa thuế</th>
          </tr>
        </thead>
        <tbody>
          ${items.map((it, idx) => {
            const qty = Number(it.quantity || 1);
            const gross = Number(it.product_price || iv.total_amount) * qty;
            const net = Math.round(gross / 1.08);
            const unitNet = Math.round(net / qty);
            return `<tr>
              <td style="border:1px solid #94A3B8;padding:7px;text-align:center;">${idx+1}</td>
              <td style="border:1px solid #94A3B8;padding:7px;">${CRM.esc(it.product_name)}</td>
              <td style="border:1px solid #94A3B8;padding:7px;text-align:center;">Kệ/Vòng</td>
              <td style="border:1px solid #94A3B8;padding:7px;text-align:center;">${qty}</td>
              <td style="border:1px solid #94A3B8;padding:7px;text-align:right;">${unitNet.toLocaleString('vi-VN')}</td>
              <td style="border:1px solid #94A3B8;padding:7px;text-align:right;">${net.toLocaleString('vi-VN')}</td>
            </tr>`;
          }).join('')}
          <tr><td colspan="5" style="border:1px solid #94A3B8;padding:7px;text-align:right;font-weight:700;">Cộng tiền hàng (chưa gồm VAT):</td><td style="border:1px solid #94A3B8;padding:7px;text-align:right;font-weight:700;">${Number(iv.subtotal).toLocaleString('vi-VN')}</td></tr>
          <tr><td colspan="5" style="border:1px solid #94A3B8;padding:7px;text-align:right;">Thuế suất GTGT: <strong>8%</strong> &nbsp;—&nbsp; Tiền thuế GTGT:</td><td style="border:1px solid #94A3B8;padding:7px;text-align:right;">${Number(iv.vat_amount).toLocaleString('vi-VN')}</td></tr>
          <tr style="background:#FEFCE8;"><td colspan="5" style="border:1px solid #94A3B8;padding:8px;text-align:right;font-weight:700;font-size:14px;">Tổng cộng tiền thanh toán:</td><td style="border:1px solid #94A3B8;padding:8px;text-align:right;font-weight:700;font-size:14px;color:#B91C1C;">${Number(iv.total_amount).toLocaleString('vi-VN')} đ</td></tr>
        </tbody>
      </table>

      <div style="font-size:13.5px;margin-bottom:20px;">Số tiền viết bằng chữ: <strong><em>${numberToVietnameseWords(iv.total_amount)}</em></strong></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;text-align:center;font-size:13px;margin-top:16px;">
        <div><strong>Người mua hàng</strong><div style="font-style:italic;font-size:11.5px;">(Ký, ghi rõ họ tên / Kiểm tra đối chiếu)</div></div>
        <div><strong>Người bán hàng</strong><div style="font-style:italic;font-size:11.5px;">(Ký điện tử khi phát hành trên Cổng Thuế)</div></div>
      </div>
    </div>
  `;
  window.renderCustomersTableRows();
};

window.openVatDraftPreview = async function (id) {
  const detail = await fetch(`/api/crm/invoices/${id}/detail`).then(x => x.json());
  if (!detail.success) return CRM.toast('Không tải được chi tiết hóa đơn');
  window._lastVatDraftDetail = detail;
  const draftHtml = window.buildVatDraftHtml(detail);
  window.openCrmModal(`Hóa Đơn VAT Mẫu Kiểm Tra — ${CRM.esc(detail.invoice.request_no)} (${CRM.esc(detail.invoice.order_code)})`, `
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;justify-content:space-between;align-items:center;">
      <div style="font-size:12.5px;color:#475569;">Gửi bản mẫu này cho khách hàng kiểm tra MST &amp; địa chỉ trước khi Kế toán xuất chính thức trên Cổng Thuế Điện Tử.</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="window.printVatDraft()"><i class="fa-solid fa-print"></i> In / Lưu PDF</button>
        <button class="btn" onclick="window.downloadVatDraftFile()"><i class="fa-solid fa-download"></i> Tải File Mẫu (.HTML)</button>
        <a href="/api/crm/invoices/${id}/export-tax" class="btn btn-success"><i class="fa-solid fa-file-excel"></i> Tải CSV Cổng Thuế</a>
      </div>
    </div>
    ${draftHtml}
  `, '900px');
};

window.printVatDraft = function () {
  const sheet = document.getElementById('vatDraftSheet');
  if (!sheet) return;
  const w = window.open('', '_blank', 'width=900,height=750');
  w.document.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>Hóa Đơn VAT Mẫu - Hoa Viếng Blackstones</title></head><body style="padding:20px;">${sheet.outerHTML}</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
};

window.downloadVatDraftFile = function () {
  const sheet = document.getElementById('vatDraftSheet');
  const iv = window._lastVatDraftDetail?.invoice;
  if (!sheet || !iv) return;
  const fullHtml = `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>HoaDonMau-${iv.request_no}</title></head><body style="max-width:860px;margin:24px auto;background:#f8fafc;padding:16px;">${sheet.outerHTML}</body></html>`;
  const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `HoaDonVAT-Mau-${iv.request_no}-${iv.order_code}.html`;
  a.click();
  CRM.toast('Đã tải file Hóa đơn VAT mẫu (.HTML) để gửi khách kiểm tra!');
};

window.issueVatInvoice = async function (id) {
  const invNo = prompt('Nhập Số Hóa Đơn đã xuất trên Cổng Thuế Điện Tử (để trống để tự sinh mã):', '');
  if (invNo === null) return;
  const lookup = prompt('Nhập Mã tra cứu hóa đơn (từ Cổng Thuế):', '');
  if (lookup === null) return;
  const r = await fetch(`/api/crm/invoices/${id}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'issued', invoice_no: invNo.trim(), lookup_code: lookup.trim() })
  }).then(x => x.json());
  CRM.toast(`Đã cập nhật Hóa đơn VAT số ${r.invoice_no} (Mã tra cứu: ${r.lookup_code})!`);
  window.renderInvoicesView();
};

window.openNewInvoiceModal = function () {
  window.openCrmModal('Tạo Đề Nghị Xuất Hóa Đơn VAT', `
    <form onsubmit="window.submitNewInvoice(event)">
      <div class="form-grid">
        <div class="fg"><label>Mã đơn hàng *</label><input name="order_code" required placeholder="HV-..."></div>
        <div class="fg"><label>Tổng tiền gồm VAT (VNĐ) *</label><input type="number" name="total_amount" required value="2750000"></div>
        <div class="fg"><label>Tên Công ty / Đơn vị *</label><input name="customer_name" required></div>
        <div class="fg"><label>Mã số thuế *</label><input name="tax_code" required></div>
        <div class="fg"><label>Địa chỉ xuất hóa đơn</label><input name="company_address" value="TP. Hồ Chí Minh"></div>
        <div class="fg"><label>Email nhận HĐ điện tử</label><input name="email"></div>
      </div>
      <div style="margin-top:14px;text-align:right;"><button type="submit" class="btn btn-primary">Tạo đề nghị xuất HĐ</button></div>
    </form>
  `, '680px');
};

window.submitNewInvoice = async function (e) {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(e.target).entries());
  await fetch('/api/crm/invoices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  CRM.toast('Đã tạo đề nghị xuất hóa đơn VAT!');
  window.closeCrmModal();
  window.renderInvoicesView();
};

// =========================================================================
// 10. ACCOUNTING RECONCILIATION (PAYOS + P&L + SUPPLIER SETTLEMENT) (#13)
// =========================================================================
window.renderAccountingView = async function () {
  const [invRes, supRes, dashRes] = await Promise.all([
    fetch('/api/crm/invoices').then(r => r.json()),
    fetch('/api/crm/suppliers').then(r => r.json()),
    fetch('/api/crm/dashboard?period=all').then(r => r.json())
  ]);
  const payos = invRes.payos || [];
  const sups = supRes.suppliers || [];
  const k = dashRes.kpi || {};

  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title"><i class="fa-solid fa-scale-balanced" style="color:#047857;"></i> Đối Chiếu PayOS, Báo Cáo Lãi/Lỗ (P&amp;L) &amp; Quyết Toán Nhà Cung Cấp</div>
        <div class="page-sub">Phân hệ chuyên biệt cho Kế toán trưởng đối soát dòng tiền thu PayOS và chi quyết toán cho các đối tác</div>
      </div>
      <a href="/api/crm/export-csv?type=orders" class="btn btn-primary"><i class="fa-solid fa-download"></i> Tải Bảng Kê P&amp;L (CSV)</a>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-bottom:16px;">
      <div class="misa-kpi purple"><div class="misa-kpi-lbl">1. Doanh số gốc (GMV)</div><div class="misa-kpi-val" style="font-size:20px;">${CRM.fmt(k.gmvTotal ?? k.totalOrderValue)}</div><div class="misa-kpi-sub">Trước mã giảm • ${k.activeOrdersCount ?? k.totalOrders} đơn</div></div>
      <div class="misa-kpi" style="background:linear-gradient(135deg,#BE185D,#DB2777);color:#fff;border-radius:14px;padding:16px;"><div class="misa-kpi-lbl">2. Mã giảm / Chiết khấu</div><div class="misa-kpi-val" style="font-size:20px;">-${CRM.fmt(k.discountTotal || 0)}</div><div class="misa-kpi-sub">${k.discountedOrdersCount || 0} đơn áp mã (${k.discountRatePct || 0}% GMV)</div></div>
      <div class="misa-kpi blue"><div class="misa-kpi-lbl">3. Doanh thu thuần (Thực tế)</div><div class="misa-kpi-val" style="font-size:20px;">${CRM.fmt(k.netRevenue ?? k.totalOrderValue)}</div><div class="misa-kpi-sub">GMV trừ giảm giá</div></div>
      <div class="misa-kpi cyan"><div class="misa-kpi-lbl">4. Thực thu (PayOS + CK)</div><div class="misa-kpi-val" style="font-size:20px;">${CRM.fmt(k.actualCollected)}</div><div class="misa-kpi-sub">Còn phải thu: ${CRM.fmt(k.remainingReceivable)}</div></div>
      <div class="misa-kpi orange"><div class="misa-kpi-lbl">5. Tổng giá vốn NCC</div><div class="misa-kpi-val" style="font-size:20px;">${CRM.fmt(k.totalCogs)}</div><div class="misa-kpi-sub">Hoàn: -${CRM.fmt(k.totalRefunds)} • Phạt: +${CRM.fmt(k.totalPenalties)}</div></div>
      <div class="misa-kpi" style="background:linear-gradient(135deg,#047857,#10B981);color:#fff;border-radius:14px;padding:16px;"><div class="misa-kpi-lbl">6. Lợi nhuận ròng (Net P&amp;L)</div><div class="misa-kpi-val" style="font-size:20px;">${CRM.fmt(k.netProfit)}</div><div class="misa-kpi-sub">Biên gộp: ${k.grossMarginPct || 0}%</div></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">
          <span>Sổ Giao Dịch PayOS Live (${payos.length})</span>
          <button class="btn btn-sm btn-primary" onclick="window.syncPayosLiveNow()"><i class="fa-solid fa-rotate"></i> Đồng bộ PayOS Live</button>
        </div>
        <div style="display:flex;gap:6px;margin-bottom:10px;">
          <input id="payosLookupCode" class="f-input" style="flex:1;" placeholder="Nhập Mã GD PayOS (số) để kéo & đối chiếu trực tiếp từ PayOS...">
          <button class="btn btn-sm btn-success" onclick="window.syncPayosLiveNow(document.getElementById('payosLookupCode').value)">Kéo từ PayOS</button>
        </div>
        <div class="tbl-wrap">
          <table>
            <thead><tr><th>Mã PayOS</th><th>Mã Đơn</th><th>Số Tiền</th><th>Trạng Thái</th><th>Thao Tác</th></tr></thead>
            <tbody>
              ${payos.map(t => `
                <tr>
                  <td><strong>#${t.payos_order_code}</strong></td>
                  <td>${CRM.esc(t.order_code)}</td>
                  <td><strong>${CRM.fmt(t.amount)}</strong></td>
                  <td><span class="badge ${String(t.status).toUpperCase()==='PAID'?'b-green':'b-orange'}">${CRM.esc(t.status)}</span></td>
                  <td><button class="btn btn-sm" onclick="window.reconcilePayosOrder('${CRM.esc(t.order_code)}', false)">Đối chiếu</button></td>
                </tr>
              `).join('') || '<tr><td colspan="5" style="text-align:center;color:#94A3B8;padding:18px;font-size:12px;">Chưa có giao dịch PayOS trên máy chủ này. Nhập Mã GD PayOS phía trên để kéo trực tiếp từ cổng PayOS.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-title">Quyết Toán Công Nợ Shop Đối Tác</div>
        <div class="tbl-wrap">
          <table>
            <thead><tr><th>Đối Tác</th><th>Phạt</th><th>Còn Phải Trả</th><th>Thao Tác</th></tr></thead>
            <tbody>
              ${sups.map(s => `
                <tr>
                  <td><strong>${CRM.esc(s.name)}</strong></td>
                  <td style="color:#DC2626;">-${CRM.fmt(s.penalty_total)}</td>
                  <td><strong style="color:#EA580C;">${CRM.fmt(s.calculated_balance_due)}</strong></td>
                  <td><button class="btn btn-sm btn-success" onclick="window.settleSupplierDebt(${s.id},${s.calculated_balance_due},'${CRM.esc(s.name)}')">Chốt chi</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
  window.renderCustomersTableRows();
};

// =========================================================================
// 11. COMPLAINTS, COMPENSATION & REFUNDS (#11)
// =========================================================================
window.renderComplaintsView = async function () {
  const [cRes, sRes] = await Promise.all([
    fetch('/api/crm/complaints').then(r => r.json()),
    fetch('/api/crm/suppliers').then(r => r.json())
  ]);
  const list = cRes.complaints || [];
  CRM.suppliers = sRes.suppliers || [];

  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title"><i class="fa-solid fa-shield-halved" style="color:#DC2626;"></i> Xử Lý Khiếu Nại, Đền Bù &amp; Hoàn Tiền</div>
        <div class="page-sub">Ghi nhận sự cố hoa/băng rôn/giao trễ, tự động khấu trừ phạt NCC &amp; duyệt hoàn tiền cho khách</div>
      </div>
      <button class="btn btn-danger" onclick="window.openNewComplaintModal()"><i class="fa-solid fa-plus"></i> Tạo phiếu khiếu nại</button>
    </div>
    <div class="card">
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>Mã Đơn</th><th>Khách Hàng</th><th>Nhà Cung Cấp</th><th>Loại Sự Cố &amp; Mô Tả</th><th>Hoàn Khách / Phạt NCC</th><th>Trạng Thái</th><th>Thao Tác</th></tr></thead>
          <tbody>
            ${list.map(c => `
              <tr>
                <td><strong>${CRM.esc(c.order_code)}</strong></td>
                <td>${CRM.esc(c.customer_name)}<div style="font-size:11px;color:#64748B;">${CRM.esc(c.customer_phone)}</div></td>
                <td>${CRM.esc(c.partner_name || 'N/A')}</td>
                <td><span class="badge ${c.severity==='high'?'b-red':'b-orange'}">${CRM.esc(c.issue_type)}</span><div style="font-size:12px;margin-top:4px;">${CRM.esc(c.description)}</div><div style="font-size:11px;color:#16A34A;">${CRM.esc(c.resolution_note || '')}</div></td>
                <td><div>Hoàn: <strong style="color:#EA580C;">${CRM.fmt(c.refund_amount)}</strong></div><div>Phạt NCC: <strong style="color:#DC2626;">${CRM.fmt(c.penalty_amount)}</strong></div></td>
                <td><span class="badge ${c.status==='resolved'?'b-green':'b-red'}">${c.status==='resolved'?'Đã giải quyết':'Đang xử lý'}</span></td>
                <td>${c.status!=='resolved'?`<button class="btn btn-sm btn-success" onclick="window.resolveComplaint(${c.id},${c.refund_amount},${c.penalty_amount})">Chốt hoàn tất</button>`:'—'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  window.renderCustomersTableRows();
};

window.openNewComplaintModal = function () {
  window.openCrmModal('Tạo Phiếu Khiếu Nại / Đền Bù / Hoàn Tiền', `
    <form onsubmit="window.submitNewComplaint(event)">
      <div class="form-grid">
        <div class="fg"><label>Mã đơn hàng *</label><input name="order_code" required placeholder="HV-..."></div>
        <div class="fg"><label>Tên khách hàng *</label><input name="customer_name" required></div>
        <div class="fg"><label>SĐT khách</label><input name="customer_phone"></div>
        <div class="fg"><label>NCC liên quan</label><select name="partner_id">${CRM.suppliers.map(s=>`<option value="${s.id}">${CRM.esc(s.name)}</option>`).join('')}</select></div>
        <div class="fg"><label>Loại sự cố</label><select name="issue_type"><option>Sai chữ dải băng rôn</option><option>Giao trễ SLA</option><option>Hoa không đúng mẫu / Héo</option><option>Thiếu phụ kiện</option></select></div>
        <div class="fg"><label>Mức độ</label><select name="severity"><option value="high">Khẩn cấp (Cao)</option><option value="medium">Trung bình</option></select></div>
        <div class="fg"><label>Số tiền hoàn / đền bù khách (VNĐ)</label><input type="number" name="refund_amount" value="0"></div>
        <div class="fg"><label>Số tiền phạt khấu trừ NCC (VNĐ)</label><input type="number" name="penalty_amount" value="200000"></div>
      </div>
      <div class="fg" style="margin-top:10px;"><label>Mô tả chi tiết *</label><textarea name="description" rows="3" required></textarea></div>
      <div style="margin-top:14px;text-align:right;"><button type="submit" class="btn btn-danger">Lưu khiếu nại &amp; Áp phạt NCC</button></div>
    </form>
  `, '720px');
};

window.submitNewComplaint = async function (e) {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(e.target).entries());
  await fetch('/api/crm/complaints', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  CRM.toast('Đã ghi nhận phiếu khiếu nại & cập nhật chế tài NCC!');
  window.closeCrmModal();
  window.renderComplaintsView();
};

window.resolveComplaint = async function (id, ref, pen) {
  const note = prompt('Nhập kết quả xử lý cuối cùng:', 'Đã hoàn tiền cho khách & đối trừ công nợ NCC');
  if (note === null) return;
  await fetch(`/api/crm/complaints/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'resolved', refund_amount: ref, penalty_amount: pen, resolution_note: note }) });
  CRM.toast('Đã đóng phiếu khiếu nại!');
  window.renderComplaintsView();
};

// =========================================================================
// 12. VOUCHERS & PROMOTIONS (#8)
// =========================================================================
window.renderVouchersView = async function () {
  const r = await fetch('/api/crm/vouchers').then(x => x.json());
  const list = r.vouchers || [];
  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div><div class="page-title"><i class="fa-solid fa-ticket" style="color:var(--primary);"></i> Quản Lý Chương Trình Ưu Đãi &amp; Mã Giảm Giá</div><div class="page-sub">Tạo mã ưu đãi mới đồng bộ trực tiếp ra trang Thanh toán &amp; trang Ưu đãi</div></div>
      <button class="btn btn-primary" onclick="window.openNewVoucherModal()"><i class="fa-solid fa-plus"></i> Tạo ưu đãi mới</button>
    </div>
    <div class="card">
      <div class="tbl-wrap">
        <table>
          <thead><tr><th>Mã Voucher</th><th>Chương Trình</th><th>Mức Giảm</th><th>Đơn Tối Thiểu</th><th>Hạn Dùng</th><th>Trạng Thái</th><th>Thao Tác</th></tr></thead>
          <tbody>
            ${list.map(v => `
              <tr>
                <td><strong style="font-family:monospace;color:var(--primary);">${CRM.esc(v.code)}</strong></td>
                <td><strong>${CRM.esc(v.title)}</strong><div style="font-size:11.5px;color:#64748B;">${CRM.esc(v.description || '')}</div></td>
                <td><strong>${v.discount_type==='percent' ? v.discount_value + '%' : CRM.fmt(v.discount_value)}</strong></td>
                <td>${CRM.fmt(v.min_order_amount)}</td>
                <td>${CRM.esc(v.expiry_date || 'Không giới hạn')}</td>
                <td><span class="badge ${v.is_active?'b-green':'b-gray'}">${v.is_active?'Đang bật':'Tạm tắt'}</span></td>
                <td>
                  <button class="btn btn-sm" onclick="window.toggleVoucher(${v.id},${v.is_active?0:1})">${v.is_active?'Tắt':'Bật'}</button>
                  <button class="btn btn-sm btn-danger" onclick="window.deleteVoucher(${v.id})">Xóa</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  window.renderCustomersTableRows();
};

window.openNewVoucherModal = function () {
  window.openCrmModal('Tạo Mã Ưu Đãi Mới', `
    <form onsubmit="window.submitNewVoucher(event)">
      <div class="form-grid">
        <div class="fg"><label>Mã code *</label><input name="code" required placeholder="VD: B2B2026"></div>
        <div class="fg"><label>Tên chương trình *</label><input name="title" required placeholder="Ưu đãi doanh nghiệp -15%"></div>
        <div class="fg"><label>Loại giảm</label><select name="discount_type"><option value="percent">Theo phần trăm (%)</option><option value="fixed">Số tiền cố định (VNĐ)</option></select></div>
        <div class="fg"><label>Giá trị giảm *</label><input type="number" name="discount_value" required value="15"></div>
        <div class="fg"><label>Đơn tối thiểu (VNĐ)</label><input type="number" name="min_order_amount" value="1000000"></div>
        <div class="fg"><label>Ngày hết hạn</label><input type="date" name="expiry_date" value="2026-12-31"></div>
      </div>
      <div style="margin-top:14px;text-align:right;"><button type="submit" class="btn btn-primary">Lưu ưu đãi</button></div>
    </form>
  `, '640px');
};

window.submitNewVoucher = async function (e) {
  e.preventDefault();
  await fetch('/api/crm/vouchers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(e.target).entries())) });
  CRM.toast('Đã tạo mã ưu đãi mới!');
  window.closeCrmModal();
  window.renderVouchersView();
};
window.toggleVoucher = async function (id, act) { await fetch(`/api/crm/vouchers/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ is_active: act }) }); window.renderVouchersView(); };
window.deleteVoucher = async function (id) { if (!confirm('Xóa mã ưu đãi này?')) return; await fetch(`/api/crm/vouchers/${id}`, { method: 'DELETE' }); window.renderVouchersView(); };

// =========================================================================
// 13. SMS & ZALO OA AUTO-MESSAGING (#9)
// =========================================================================
window.renderMessagingView = async function () {
  const r = await fetch('/api/crm/messaging').then(x => x.json());
  const logs = r.logs || [];
  const sampleCode = (CRM.orders && CRM.orders[0]?.order_code) || 'HV-2026-42E7FB';
  const siteBase = window.location.origin;
  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title"><i class="fa-solid fa-comment-sms" style="color:#0068FF;"></i> Tự Động Gửi Tin Nhắn Zalo OA / ZNS &amp; SMS</div>
        <div class="page-sub">Chuẩn bị sẵn 2 kịch bản Zalo OA tự động (Xác nhận đơn + Track &amp; Hoàn tất đơn + Xác nhận/Đánh giá) — chỉ cần gắn Zalo OA Token là chạy live</div>
      </div>
      <span class="badge b-blue" style="padding:6px 12px;font-size:12px;"><i class="fa-solid fa-plug"></i> Sẵn sàng kết nối Zalo OA API</span>
    </div>

    <div class="grid-2" style="margin-bottom:16px;">
      <!-- Mẫu 1: Xác nhận đơn hàng + Nút Track -->
      <div class="card" style="border-top:3px solid #0068FF;">
        <div class="card-title">
          <span><i class="fa-solid fa-bell" style="color:#0068FF;"></i> Mẫu 1: Xác Nhận Đơn Hàng (Tự động khi đặt / thanh toán)</span>
          <button class="btn btn-sm btn-primary" onclick="window.testZaloOaTemplate('order_confirmed','${CRM.esc(sampleCode)}')"><i class="fa-solid fa-paper-plane"></i> Gửi thử mẫu 1</button>
        </div>
        <div style="background:#F0F7FF;border:1px solid #BFDBFE;border-radius:14px;padding:14px;font-size:12.5px;line-height:1.55;color:#1E293B;">
          <div style="font-weight:800;color:#0052CC;margin-bottom:6px;"><i class="fa-solid fa-circle-check"></i> HOA VIẾNG BLACKSTONES — XÁC NHẬN ĐƠN #${CRM.esc(sampleCode)}</div>
          <div>Kính chào Quý khách, đơn hàng hoa viếng đã được tiếp nhận &amp; xưởng hoa đang chuẩn bị hoa tươi loại 1. Quý khách bấm nút bên dưới để theo dõi ảnh QC &amp; tiến độ giao hoa trực tiếp.</div>
          <div style="margin-top:12px;">
            <a href="${siteBase}/tracking.html?code=${encodeURIComponent(sampleCode)}" target="_blank" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;width:100%;padding:9px 14px;border-radius:9px;background:#0068FF;color:#fff;font-weight:700;text-decoration:none;"><i class="fa-solid fa-truck-fast"></i> Theo dõi đơn hàng (Track)</a>
          </div>
        </div>
      </div>

      <!-- Mẫu 2: Hoàn tất đơn hàng + Nút Xác nhận & Đánh giá -->
      <div class="card" style="border-top:3px solid #16A34A;">
        <div class="card-title">
          <span><i class="fa-solid fa-circle-check" style="color:#16A34A;"></i> Mẫu 2: Hoàn Tất Giao Hoa (Tự động khi hoàn thành)</span>
          <button class="btn btn-sm btn-success" onclick="window.testZaloOaTemplate('order_completed','${CRM.esc(sampleCode)}')"><i class="fa-solid fa-paper-plane"></i> Gửi thử mẫu 2</button>
        </div>
        <div style="background:#F0FDF4;border:1px solid #BBF7D0;border-radius:14px;padding:14px;font-size:12.5px;line-height:1.55;color:#1E293B;">
          <div style="font-weight:800;color:#15803D;margin-bottom:6px;"><i class="fa-solid fa-award"></i> HOA VIẾNG BLACKSTONES — HOÀN TẤT ĐƠN #${CRM.esc(sampleCode)}</div>
          <div>Đơn hoa viếng của Quý khách đã được bàn giao trang trọng tại lễ viếng. Kính mời Quý khách bấm Xác nhận nhận hoa và gửi Đánh giá dịch vụ để Blackstones phục vụ ngày càng chu toàn.</div>
          <div style="margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <a href="${siteBase}/tracking.html?code=${encodeURIComponent(sampleCode)}#confirm" target="_blank" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 10px;border-radius:9px;background:#16A34A;color:#fff;font-weight:700;text-decoration:none;font-size:12px;"><i class="fa-solid fa-check-double"></i> Xác nhận nhận hoa</a>
            <a href="${siteBase}/?review_order=${encodeURIComponent(sampleCode)}#open-review" target="_blank" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:9px 10px;border-radius:9px;background:#84384B;color:#fff;font-weight:700;text-decoration:none;font-size:12px;"><i class="fa-solid fa-star" style="color:#F3E5AB;"></i> Đánh giá dịch vụ</a>
          </div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Gửi Tin Nhắn Thủ Công Theo Mẫu</div>
        <form onsubmit="window.sendCrmAutoMsg(event)">
          <div class="fg" style="margin-bottom:10px;"><label>Kênh gửi</label><select name="channel"><option value="Zalo OA">Zalo OA (ZNS Template)</option><option value="SMS Brandname">SMS Brandname (BLACKSTONES)</option><option value="Zalo Cá Nhân (1-Chạm)">Zalo Cá Nhân (1-Chạm)</option></select></div>
          <div class="fg" style="margin-bottom:10px;"><label>SĐT người nhận *</label><input name="recipient" required placeholder="0909xxxxxx"></div>
          <div class="fg" style="margin-bottom:10px;"><label>Mã đơn hàng liên kết</label><input name="order_code" placeholder="HV-..." value="${CRM.esc(sampleCode)}"></div>
          <div class="fg" style="margin-bottom:10px;"><label>Nội dung tin nhắn *</label><textarea name="message_body" rows="3" required>Hoa Viếng Blackstones xác nhận đơn hàng của Quý khách đã duyệt QC hoa tươi 100% và đang giao đến Nhà tang lễ ạ.</textarea></div>
          <button type="submit" class="btn btn-primary"><i class="fa-solid fa-paper-plane"></i> Gửi ngay &amp; Lưu nhật ký</button>
        </form>
      </div>
      <div class="card">
        <div class="card-title">Lịch Sử Gửi Zalo OA / SMS (${logs.length})</div>
        <div class="tbl-wrap">
          <table>
            <thead><tr><th>Kênh</th><th>Người Nhận</th><th>Nội Dung</th><th>Trạng Thái</th></tr></thead>
            <tbody>
              ${logs.map(l => {
                let bodyText = l.message_body || '';
                try { const parsed = JSON.parse(bodyText); if (parsed.text) bodyText = parsed.text; } catch {}
                return `<tr><td><span class="badge b-blue">${CRM.esc(l.channel)}</span></td><td><strong>${CRM.esc(l.recipient)}</strong><div style="font-size:11px;color:#64748B;">${CRM.esc(l.order_code)}</div></td><td style="font-size:12px;white-space:pre-line;max-width:340px;">${CRM.esc(bodyText.slice(0, 180))}</td><td><span class="badge b-green">${CRM.esc(l.status || 'Đã gửi')}</span></td></tr>`;
              }).join('') || '<tr><td colspan="4" style="text-align:center;color:#94A3B8;padding:18px;">Chưa có tin nhắn nào. Bấm "Gửi thử mẫu 1/2" để kiểm tra luồng Zalo OA.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
};

window.testZaloOaTemplate = async function (template, orderCode) {
  const r = await fetch('/api/zalo-oa/send-template', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ template, order_code: orderCode })
  }).then(x => x.json());
  if (r.success) {
    CRM.toast(`Đã ghi nhận gửi mẫu Zalo OA (${template === 'order_completed' ? 'Hoàn tất + Đánh giá' : 'Xác nhận + Track'}) cho đơn #${orderCode}!`);
    window.renderMessagingView();
  }
};

window.sendCrmAutoMsg = async function (e) {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(e.target).entries());
  const r = await fetch('/api/crm/messaging/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(x => x.json());
  CRM.toast(r.message || 'Đã gửi tin thành công!');
  window.renderMessagingView();
};

// =========================================================================
// 14. GOOGLE SHEETS SYNC & EXCEL EXPORT (#14)
// =========================================================================
window.renderSheetsView = async function () {
  const r = await fetch('/api/crm/sheets').then(x => x.json());
  const cfg = r.config || {};
  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div><div class="page-title"><i class="fa-solid fa-table" style="color:#16A34A;"></i> Liên Kết Google Sheets &amp; Xuất Báo Cáo Kế Toán (Excel/CSV)</div><div class="page-sub">Đồng bộ tự động đơn hàng, doanh thu PayOS &amp; công nợ Nhà cung cấp sang Google Sheets</div></div>
    </div>
    <div class="grid-2">
      <div class="card">
        <div class="card-title">Cấu Hình Kết Nối Google Sheets (Apps Script Webhook)</div>
        <form onsubmit="window.syncGoogleSheetsNow(event)">
          <div class="fg" style="margin-bottom:10px;"><label>Đường dẫn Google Sheet quản trị</label><input name="sheet_url" value="${CRM.esc(cfg.sheet_url || '')}"></div>
          <div class="fg" style="margin-bottom:10px;"><label>Google Apps Script Webhook URL (tùy chọn)</label><input name="webhook_url" value="${CRM.esc(cfg.webhook_url || '')}" placeholder="https://script.google.com/macros/s/.../exec"></div>
          <div style="font-size:12px;color:#16A34A;margin-bottom:12px;"><i class="fa-solid fa-circle-check"></i> Lần đồng bộ gần nhất: <strong>${cfg.last_sync || 'Vừa xong'}</strong> (${cfg.synced_rows || 0} dòng đơn hàng)</div>
          <div style="display:flex;gap:8px;">
            <button type="submit" class="btn btn-success"><i class="fa-solid fa-rotate"></i> Đồng Bộ Ngay Lên Google Sheets</button>
            ${cfg.sheet_url ? `<a href="${CRM.esc(cfg.sheet_url)}" target="_blank" class="btn">Mở Google Sheet</a>` : ''}
          </div>
        </form>
      </div>
      <div class="card">
        <div class="card-title">Xuất File Excel / CSV Nhanh (Chuẩn UTF-8 Tiếng Việt)</div>
        <div style="display:grid;gap:10px;">
          <a href="/api/crm/export-csv?type=orders" class="btn" style="justify-content:space-between;"><span><i class="fa-solid fa-cart-shopping" style="color:var(--primary);"></i> Bảng kê Đơn hàng, Doanh thu &amp; Lợi nhuận</span><i class="fa-solid fa-download"></i></a>
          <a href="/api/crm/export-csv?type=invoices" class="btn" style="justify-content:space-between;"><span><i class="fa-solid fa-file-invoice-dollar" style="color:#047857;"></i> Bảng kê Hóa đơn VAT (Kế toán)</span><i class="fa-solid fa-download"></i></a>
          <a href="/api/crm/export-csv?type=suppliers" class="btn" style="justify-content:space-between;"><span><i class="fa-solid fa-store" style="color:#EA580C;"></i> Bảng Ranking, Phạt &amp; Công nợ Nhà cung cấp</span><i class="fa-solid fa-download"></i></a>
          <a href="/api/crm/export-csv?type=customers" class="btn" style="justify-content:space-between;"><span><i class="fa-solid fa-users" style="color:#7C3AED;"></i> Danh sách Khách hàng CRM &amp; B2B</span><i class="fa-solid fa-download"></i></a>
        </div>
      </div>
    </div>
  `;
  window.renderCustomersTableRows();
};

window.syncGoogleSheetsNow = async function (e) {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(e.target).entries());
  const r = await fetch('/api/crm/sheets/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(x => x.json());
  CRM.toast(r.message || 'Đã đồng bộ Google Sheets!');
  window.renderSheetsView();
};

window.syncPayosLiveNow = async function (payosCode) {
  CRM.toast('Đang kết nối cổng PayOS Live để đối chiếu...');
  const r = await fetch('/api/crm/payos/sync-live', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payos_order_code: (payosCode || '').trim() })
  }).then(x => x.json());
  alert(r.message || 'Hoàn tất đối chiếu PayOS!');
  window.renderAccountingView();
};
