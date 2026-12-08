// crm-pro.js - Core State, RBAC Role Views, MISA Dashboard, Orders, PayOS Auto-Reconcile & 2-Col Order Detail
window.CRM = {
  user: null,
  role: 'crm_admin',
  partnerId: null,
  view: 'dashboard',
  period: 'all',
  orders: [],
  suppliers: [],
  products: [],
  customers: [],
  leads: [],
  invoices: [],
  payosTxns: [],
  complaints: [],
  vouchers: [],
  rejectReasons: {},
  fmt: (n) => Number(n || 0).toLocaleString('vi-VN') + 'đ',
  esc: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
  toast: (msg) => {
    const t = document.getElementById('crmToast');
    if (!t) return;
    t.textContent = msg;
    t.style.display = 'block';
    clearTimeout(window._crmT);
    window._crmT = setTimeout(() => { t.style.display = 'none'; }, 3200);
  }
};

window.openCrmModal = function (title, html, maxWidth) {
  document.getElementById('crmModalTitle').innerHTML = title;
  document.getElementById('crmModalBody').innerHTML = html;
  document.getElementById('crmModalBox').style.maxWidth = maxWidth || '980px';
  document.getElementById('crmModal').classList.add('open');
};
window.closeCrmModal = function () {
  document.getElementById('crmModal').classList.remove('open');
};

// =========================================================================
// RBAC INITIALIZATION & ROLE SWITCHING (Admin / Kế toán / Nhà cung cấp)
// =========================================================================
function initRoleFromSession() {
  try {
    const saved = JSON.parse(localStorage.getItem('bs_admin_session') || 'null');
    if (saved && saved.role) {
      CRM.user = saved;
      CRM.role = saved.role.toLowerCase();
      CRM.partnerId = saved.partner_id || (CRM.role === 'supplier' ? 1 : null);
    }
  } catch (e) {}

  // Allow URL ?supplier_token=... or ?role=... for Supplier Mini-Portal
  const sp = new URLSearchParams(window.location.search);
  if (sp.get('role') === 'accountant') { CRM.role = 'accountant'; }
  else if (sp.get('role') === 'supplier') { CRM.role = 'supplier'; CRM.partnerId = Number(sp.get('partner_id') || 1); }

  const sw = document.getElementById('rolePreviewSwitcher');
  if (CRM.user && ['accountant', 'supplier'].includes(CRM.user.role)) {
    // Locked RBAC accounts cannot switch to Admin view
    if (sw) sw.style.display = 'none';
    const wBtn = document.getElementById('btnToWebAdmin');
    if (wBtn) wBtn.style.display = 'none';
  }
  applyRoleUI();
}

window.switchRoleView = function (val) {
  if (val.startsWith('supplier:')) {
    CRM.role = 'supplier';
    CRM.partnerId = Number(val.split(':')[1] || 1);
  } else {
    CRM.role = val;
    CRM.partnerId = null;
  }
  applyRoleUI();
  const defaultView = CRM.role === 'supplier' ? 'supplier_portal' : (CRM.role === 'accountant' ? 'invoices' : 'dashboard');
  window.navigateCrm(defaultView);
};

function applyRoleUI() {
  const badge = document.getElementById('activeRoleBadge');
  const sub = document.getElementById('sidebarRoleSub');
  const btnNew = document.getElementById('btnTopNewOrder');
  if (CRM.role === 'accountant') {
    badge.className = 'role-chip acc';
    badge.innerHTML = '<i class="fa-solid fa-calculator"></i> Phân quyền: Kế Toán';
    sub.textContent = 'Kế toán & Quyết toán';
    if (btnNew) btnNew.style.display = 'none';
  } else if (CRM.role === 'supplier') {
    badge.className = 'role-chip sup';
    badge.innerHTML = `<i class="fa-solid fa-store"></i> Phân quyền: NCC #${CRM.partnerId || 1}`;
    sub.textContent = 'Cổng Shop Hoa & Giao Vận';
    if (btnNew) btnNew.style.display = 'none';
  } else {
    badge.className = 'role-chip';
    badge.innerHTML = `<i class="fa-solid fa-user-shield"></i> ${CRM.user?.full_name || 'CRM Admin Tổng'}`;
    sub.textContent = 'Vận Hành & Kinh Doanh';
    if (btnNew) btnNew.style.display = '';
  }

  document.querySelectorAll('#crmNav [data-roles]').forEach(el => {
    const allowed = el.getAttribute('data-roles').split(',');
    const ok = allowed.includes(CRM.role) || (CRM.role === 'super_admin');
    el.classList.toggle('hidden-role', !ok);
  });
}

window.navigateCrm = async function (view) {
  CRM.view = view;
  document.querySelectorAll('#crmNav .nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  const vp = document.getElementById('crmViewport');
  vp.innerHTML = '<div class="card" style="text-align:center;padding:36px;color:#64748B;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải dữ liệu...</div>';
  try {
    if (view === 'dashboard') await renderDashboardView();
    else if (view === 'orders') await renderOrdersView();
    else if (view === 'leads') await window.renderLeadsView();
    else if (view === 'dispatch') await window.renderDispatchQcView();
    else if (view === 'map') await window.renderMapView();
    else if (view === 'customers') await window.renderCustomersView();
    else if (view === 'products') await window.renderProductsPriceView();
    else if (view === 'suppliers') await window.renderSuppliersView();
    else if (view === 'supplier_portal') await window.renderSupplierPortalView();
    else if (view === 'invoices') await window.renderInvoicesView();
    else if (view === 'accounting') await window.renderAccountingView();
    else if (view === 'complaints') await window.renderComplaintsView();
    else if (view === 'vouchers') await window.renderVouchersView();
    else if (view === 'messaging') await window.renderMessagingView();
    else if (view === 'sheets') await window.renderSheetsView();
    else if (view === 'playbook') await window.renderPlaybookView();
  } catch (err) {
    vp.innerHTML = `<div class="card" style="color:#DC2626;">Lỗi tải phân hệ: ${CRM.esc(err.message)}</div>`;
  }
};

window.runGlobalSearch = function () {
  const q = document.getElementById('globalCrmSearch')?.value.trim() || '';
  if (CRM.role === 'supplier') { window.navigateCrm('supplier_portal'); return; }
  window.navigateCrm('orders').then(() => {
    const inp = document.getElementById('ordFilterQ');
    if (inp) { inp.value = q; window.reloadOrdersTable(); }
  });
};

// =========================================================================
// STATUS BADGE HELPERS
// =========================================================================
window.statusBadge = function (st) {
  const map = {
    pending_payment: ['Chờ thanh toán', 'b-orange'],
    confirmed: ['Đã xác nhận', 'b-blue'],
    crafting: ['NCC đang cắm', 'b-purple'],
    qc_pending: ['Chờ duyệt QC', 'b-orange'],
    delivering: ['Đang giao hoa', 'b-blue'],
    completed: ['Hoàn thành', 'b-green'],
    cancelled: ['Đã hủy', 'b-gray'],
    issue: ['Sự cố / Khiếu nại', 'b-red']
  };
  const [lbl, cls] = map[st] || [st || 'Mới', 'b-gray'];
  return `<span class="badge ${cls}">${lbl}</span>`;
};

window.supplierStatusBadge = function (st) {
  const map = {
    unassigned: ['Chưa giao NCC', 'b-gray'],
    assigned: ['Chờ NCC xác nhận', 'b-orange'],
    confirmed: ['NCC đã nhận đơn', 'b-blue'],
    crafting: ['Đang cắm hoa', 'b-purple'],
    qc_submitted: ['Đã chụp ảnh QC', 'b-orange'],
    handed_to_shipper: ['Đã giao Shipper', 'b-blue'],
    delivered: ['Giao thành công', 'b-green'],
    issue: ['Báo sự cố', 'b-red']
  };
  const [lbl, cls] = map[st] || [st || 'Chờ xử lý', 'b-gray'];
  return `<span class="badge ${cls}">${lbl}</span>`;
};

// =========================================================================
// 1. DASHBOARD VIEW (MULTI-FILTER + SVG CHARTS + ANALYTICS TABLES)
// =========================================================================
CRM.dashFilters = { period: 'all', date_from: '', date_to: '', partner_id: '', source: '', district: '', venue: '' };

function buildSvgColumnChart(items, labelKey, valKey, countKey, colorHex) {
  if (!items || !items.length) return '<div style="color:#94A3B8;padding:34px;text-align:center;">Chưa có dữ liệu trong bộ lọc này</div>';
  const maxVal = Math.max(1, ...items.map(x => Number(x[valKey] || 0)));
  const W = 520, H = 195, padL = 12, padR = 12, padT = 26, padB = 38;
  const chartW = W - padL - padR, chartH = H - padT - padB;
  const barW = Math.min(44, Math.max(18, Math.floor(chartW / items.length) - 12));
  const step = chartW / items.length;

  const bars = items.map((it, idx) => {
    const v = Number(it[valKey] || 0);
    const h = Math.max(6, Math.round((v / maxVal) * chartH));
    const x = Math.round(padL + idx * step + (step - barW) / 2);
    const y = padT + (chartH - h);
    const lbl = String(it[labelKey] || '').slice(0, 12);
    const shortVal = v >= 1000000 ? (v / 1000000).toFixed(1) + 'tr' : Math.round(v / 1000) + 'k';
    const ordCnt = countKey ? ` (${it[countKey]})` : '';
    return `
      <g>
        <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="6" fill="${colorHex}" opacity="0.92">
          <title>${CRM.esc(it[labelKey])}: ${CRM.fmt(v)}${ordCnt ? ' • ' + it[countKey] + ' đơn' : ''}</title>
        </rect>
        <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" font-size="10" font-weight="700" fill="#334155">${shortVal}</text>
        <text x="${x + barW / 2}" y="${H - 18}" text-anchor="middle" font-size="10" font-weight="600" fill="#64748B">${CRM.esc(lbl)}</text>
        ${countKey ? `<text x="${x + barW / 2}" y="${H - 5}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#2563EB">${it[countKey]} đơn</text>` : ''}
      </g>
    `;
  }).join('');

  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
    <line x1="${padL}" y1="${padT + chartH}" x2="${W - padR}" y2="${padT + chartH}" stroke="#E2E8F0" stroke-width="1"/>
    ${bars}
  </svg>`;
}

function buildSvgDonutChart(items, labelKey, valKey) {
  const palette = ['#2563EB', '#EA580C', '#16A34A', '#7C3AED', '#0EA5E9', '#EC4899'];
  const total = items.reduce((s, x) => s + Number(x[valKey] || 0), 0);
  if (!total) return '<div style="color:#94A3B8;padding:34px;text-align:center;">Chưa có dữ liệu nguồn đơn</div>';
  const r = 56, cx = 74, cy = 74, C = 2 * Math.PI * r;
  let offset = 0;
  const segs = items.map((it, idx) => {
    const val = Number(it[valKey] || 0);
    const len = (val / total) * C;
    const col = palette[idx % palette.length];
    const el = `<circle r="${r}" cx="${cx}" cy="${cy}" fill="transparent" stroke="${col}" stroke-width="22" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"><title>${CRM.esc(it[labelKey])}: ${CRM.fmt(val)} (${it.pct || 0}%)</title></circle>`;
    offset += len;
    return el;
  }).join('');

  const legend = items.map((it, idx) => `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;padding:4px 0;border-bottom:1px solid #F1F5F9;">
      <span style="display:flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;border-radius:3px;background:${palette[idx % palette.length]};display:inline-block;"></span><strong>${CRM.esc(it[labelKey])}</strong> (${it.orders || 0} đơn)</span>
      <span><strong>${CRM.fmt(it[valKey])}</strong> <span style="color:#64748B;">(${it.pct || 0}%)</span></span>
    </div>
  `).join('');

  return `<div style="display:grid;grid-template-columns:155px 1fr;gap:14px;align-items:center;">
    <svg viewBox="0 0 148 148" style="width:148px;height:148px;">
      ${segs}
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="11" fill="#64748B" font-weight="600">Tổng nguồn</text>
      <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="13" fill="#0F172A" font-weight="800">${items.length} kênh</text>
    </svg>
    <div>${legend}</div>
  </div>`;
}

window.resetDashFilters = function () {
  CRM.dashFilters = { period: 'all', date_from: '', date_to: '', partner_id: '', source: '', district: '', venue: '', rangeLabel: 'Từ trước đến nay' };
  CRM.period = 'all';
  window.navigateCrm('dashboard');
};

window.toggleGaDatePopover = function (e) {
  if (e) e.stopPropagation();
  const pop = document.getElementById('gaDatePopover');
  if (pop) pop.classList.toggle('open');
};

window.applyGaDatePreset = function (presetKey, label) {
  const today = new Date();
  const fmtIso = (d) => d.toISOString().slice(0, 10);
  const subDays = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return d; };
  let from = '', to = '', period = 'all';

  if (presetKey === 'today') { from = to = fmtIso(today); }
  else if (presetKey === 'yesterday') { from = to = fmtIso(subDays(1)); }
  else if (presetKey === 'this_week') {
    const day = today.getDay() || 7;
    from = fmtIso(subDays(day - 1)); to = fmtIso(today);
  } else if (presetKey === '7d') { from = fmtIso(subDays(6)); to = fmtIso(today); }
  else if (presetKey === '14d') { from = fmtIso(subDays(13)); to = fmtIso(today); }
  else if (presetKey === '30d') { from = fmtIso(subDays(29)); to = fmtIso(today); }
  else if (presetKey === 'this_month') {
    from = fmtIso(new Date(today.getFullYear(), today.getMonth(), 1)); to = fmtIso(today);
  } else if (presetKey === 'last_month') {
    from = fmtIso(new Date(today.getFullYear(), today.getMonth() - 1, 1));
    to = fmtIso(new Date(today.getFullYear(), today.getMonth(), 0));
  } else if (presetKey === 'custom_n') {
    const n = Math.max(1, Number(document.getElementById('gaCustomDaysN')?.value || 30));
    from = fmtIso(subDays(n - 1)); to = fmtIso(today);
    label = `${n} ngày tính đến hôm nay`;
  } else if (presetKey === 'custom_range') {
    from = document.getElementById('gaDateStart')?.value || '';
    to = document.getElementById('gaDateEnd')?.value || '';
    label = (from || to) ? `${from || '...'} → ${to || '...'}` : 'Tùy chỉnh';
  } else {
    from = ''; to = ''; period = 'all'; label = 'Từ trước đến nay';
  }

  CRM.dashFilters.period = period;
  CRM.dashFilters.date_from = from;
  CRM.dashFilters.date_to = to;
  CRM.dashFilters.rangeLabel = label;
  window.navigateCrm('dashboard');
};

document.addEventListener('click', (e) => {
  const pop = document.getElementById('gaDatePopover');
  if (pop && pop.classList.contains('open') && !e.target.closest('.ga-date-wrap')) {
    pop.classList.remove('open');
  }
});

async function renderDashboardView() {
  const f = CRM.dashFilters;
  const qs = new URLSearchParams({
    period: f.period || 'all',
    date_from: f.date_from || '',
    date_to: f.date_to || '',
    partner_id: f.partner_id || '',
    source: f.source || '',
    district: f.district || '',
    venue: f.venue || ''
  }).toString();

  const [dashRes, supRes, allOrdRes] = await Promise.all([
    fetch(`/api/crm/dashboard?${qs}`).then(r => r.json()),
    fetch('/api/crm/suppliers').then(r => r.json()),
    fetch('/api/crm/orders').then(r => r.json()).catch(() => ({ orders: [] }))
  ]);
  const allOrds = allOrdRes.orders || [];
  const cntNewPay = allOrds.filter(o => o.status === 'pending_payment' || o.status === 'new').length;
  const cntNeedProc = allOrds.filter(o => ['confirmed', 'crafting', 'qc_pending', 'processing'].includes(o.status)).length;
  const cntDeliv = allOrds.filter(o => o.status === 'delivering').length;
  const cntDone = allOrds.filter(o => o.status === 'completed').length;
  CRM.suppliers = supRes.suppliers || [];
  const k = dashRes.kpi || {};
  const ch = dashRes.charts || { byDate: [], byPartner: [], byCategory: [], bySource: [], byDistrict: [], byVenue: [] };
  const fOpts = dashRes.filters || { districts: [], venues: [] };

  document.getElementById('badgeOrders').textContent = k.totalOrders || 0;
  if (document.getElementById('badgeLeads')) document.getElementById('badgeLeads').textContent = k.newLeadsCount || 0;
  document.getElementById('badgeQc').textContent = k.pendingQcCount || 0;
  document.getElementById('badgeInv').textContent = k.pendingInvoices || 0;
  document.getElementById('badgeComp').textContent = k.openComplaints || 0;

  const maxDate = Math.max(1, ...ch.byDate.map(x => x.revenue));
  const maxPart = Math.max(1, ...ch.byPartner.map(x => x.revenue));
  const maxCat = Math.max(1, ...ch.byCategory.map(x => x.revenue));
  const topProds = ch.topProducts || [];
  const maxProd = Math.max(1, ...topProds.map(x => x.revenue));
  const custTypes = ch.byCustomerType || [];
  const maxCust = Math.max(1, ...custTypes.map(x => x.revenue));
  const activities = ch.activities || [];
  const maxAct = Math.max(1, ...activities.map(x => x.count));
  const topRankPartners = CRM.suppliers.slice().sort((a, b) => b.ranking_score - a.ranking_score).slice(0, 5);
  const nowTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title">Tình hình kinh doanh ${CRM.role === 'accountant' ? '• Góc nhìn Kế Toán' : ''}</div>
        <div class="page-sub">Số liệu kinh doanh, biểu đồ doanh thu/đơn hàng, thanh toán PayOS &amp; vận hành cập nhật tính đến ${nowTime}</div>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <button class="btn btn-ai" onclick="window.runAiBusinessAnalysis()"><i class="fa-solid fa-wand-magic-sparkles"></i> Phân tích với AI</button>
        <button class="btn btn-sm" onclick="window.resetDashFilters()"><i class="fa-solid fa-rotate-left"></i> Đặt lại bộ lọc</button>
      </div>
    </div>

    <!-- WORKSPACE PRIORITY STRIP: ĐƠN MỚI & VIỆC CẦN XỬ LÝ NGAY -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(165px, 1fr)); gap:10px; margin-bottom:14px;">
      <div onclick="window._presetOrderFilter='pending_payment';window.navigateCrm('orders')" style="cursor:pointer; background:#FFFBEB; border:1.5px solid #FDE68A; border-radius:12px; padding:12px 14px;">
        <div style="font-size:11.5px; font-weight:700; color:#B45309;"><i class="fa-solid fa-bell"></i> Đơn Mới / Chờ TT</div>
        <div style="font-size:22px; font-weight:800; color:#92400E; margin-top:4px;">${cntNewPay}</div>
        <div style="font-size:11px; color:#B45309;">Bấm để xử lý ngay →</div>
      </div>
      <div onclick="window._presetOrderFilter='qc_pending';window.navigateCrm('orders')" style="cursor:pointer; background:#EFF6FF; border:1.5px solid #BFDBFE; border-radius:12px; padding:12px 14px;">
        <div style="font-size:11.5px; font-weight:700; color:#1D4ED8;"><i class="fa-solid fa-list-check"></i> Cần Xử Lý / QC</div>
        <div style="font-size:22px; font-weight:800; color:#1E3A8A; margin-top:4px;">${cntNeedProc}</div>
        <div style="font-size:11px; color:#1D4ED8;">Đang cắm &amp; duyệt ảnh →</div>
      </div>
      <div onclick="window._presetOrderFilter='delivering';window.navigateCrm('orders')" style="cursor:pointer; background:#F0FDFA; border:1.5px solid #99F6E4; border-radius:12px; padding:12px 14px;">
        <div style="font-size:11.5px; font-weight:700; color:#0F766E;"><i class="fa-solid fa-truck-fast"></i> Đang Giao 120p</div>
        <div style="font-size:22px; font-weight:800; color:#115E59; margin-top:4px;">${cntDeliv}</div>
        <div style="font-size:11px; color:#0F766E;">Theo dõi giao hoa →</div>
      </div>
      <div onclick="window._presetOrderFilter='completed';window.navigateCrm('orders')" style="cursor:pointer; background:#F0FDF4; border:1.5px solid #BBF7D0; border-radius:12px; padding:12px 14px;">
        <div style="font-size:11.5px; font-weight:700; color:#15803D;"><i class="fa-solid fa-circle-check"></i> Đơn Hoàn Thành</div>
        <div style="font-size:22px; font-weight:800; color:#14532D; margin-top:4px;">${cntDone}</div>
        <div style="font-size:11px; color:#15803D;">Tổng đơn: ${allOrds.length} →</div>
      </div>
      <div onclick="window.navigateCrm('leads')" style="cursor:pointer; background:#FAF5FF; border:1.5px solid #E9D5FF; border-radius:12px; padding:12px 14px;">
        <div style="font-size:11.5px; font-weight:700; color:#7E22CE;"><i class="fa-solid fa-building"></i> Báo Giá B2B Mới</div>
        <div style="font-size:22px; font-weight:800; color:#581C87; margin-top:4px;">${k.newLeadsCount || 0}</div>
        <div style="font-size:11px; color:#7E22CE;">Yêu cầu thiết kế riêng →</div>
      </div>
      <div onclick="window.navigateCrm('invoices')" style="cursor:pointer; background:#FFF1F2; border:1.5px solid #FECDD3; border-radius:12px; padding:12px 14px;">
        <div style="font-size:11.5px; font-weight:700; color:#BE123C;"><i class="fa-solid fa-file-invoice-dollar"></i> Chờ Xuất VAT</div>
        <div style="font-size:22px; font-weight:800; color:#881337; margin-top:4px;">${k.pendingInvoices || 0}</div>
        <div style="font-size:11px; color:#BE123C;">Xuất HĐĐT MISA →</div>
      </div>
    </div>

    <!-- MULTI-DIMENSIONAL DASHBOARD FILTER BAR (THỜI GIAN • NGUỒN • KHU VỰC • ĐỊA ĐIỂM • NCC) -->
    <div class="card" style="padding:12px 14px;">
      <div class="filter-bar" style="margin-bottom:0;">
        <select class="f-select" onchange="CRM.dashFilters.period=this.value;CRM.dashFilters.date_from='';CRM.dashFilters.date_to='';window.navigateCrm('dashboard')">
          <option value="all" ${f.period==='all'?'selected':''}>Thời gian: Tất cả</option>
          <option value="today" ${f.period==='today'?'selected':''}>Hôm nay</option>
          <option value="7d" ${f.period==='7d'?'selected':''}>7 ngày gần nhất</option>
          <option value="month" ${f.period==='month'?'selected':''}>Tháng này</option>
          <option value="quarter" ${f.period==='quarter'?'selected':''}>Quý này</option>
        </select>
        <input type="date" class="f-input" title="Từ ngày" value="${CRM.esc(f.date_from)}" onchange="CRM.dashFilters.date_from=this.value;window.navigateCrm('dashboard')">
        <input type="date" class="f-input" title="Đến ngày" value="${CRM.esc(f.date_to)}" onchange="CRM.dashFilters.date_to=this.value;window.navigateCrm('dashboard')">
        <select class="f-select" onchange="CRM.dashFilters.source=this.value;window.navigateCrm('dashboard')">
          <option value="">Tất cả Nguồn đơn</option>
          <option value="Website" ${f.source==='Website'?'selected':''}>Đơn từ Website</option>
          <option value="Hotline / Zalo" ${f.source==='Hotline / Zalo'?'selected':''}>Hotline / Zalo</option>
          <option value="Facebook Ads" ${f.source==='Facebook Ads'?'selected':''}>Facebook Ads</option>
          <option value="Đối tác B2B" ${f.source==='Đối tác B2B'?'selected':''}>Đối tác B2B</option>
          <option value="Việt kiều" ${f.source==='Việt kiều'?'selected':''}>Việt kiều</option>
        </select>
        <select class="f-select" onchange="CRM.dashFilters.district=this.value;window.navigateCrm('dashboard')">
          <option value="">Tất cả Khu vực / Quận</option>
          ${(fOpts.districts || []).map(d => `<option value="${CRM.esc(d)}" ${f.district===d?'selected':''}>${CRM.esc(d)}</option>`).join('')}
        </select>
        <select class="f-select" style="max-width:220px;" onchange="CRM.dashFilters.venue=this.value;window.navigateCrm('dashboard')">
          <option value="">Tất cả Địa điểm / Nhà tang lễ</option>
          ${(fOpts.venues || []).map(v => `<option value="${CRM.esc(v)}" ${f.venue===v?'selected':''}>${CRM.esc(v)}</option>`).join('')}
        </select>
        <select class="f-select" onchange="CRM.dashFilters.partner_id=this.value;window.navigateCrm('dashboard')">
          <option value="">Tất cả Nhà cung cấp</option>
          ${CRM.suppliers.map(s => `<option value="${s.id}" ${String(f.partner_id)===String(s.id)?'selected':''}>${CRM.esc(s.name)}</option>`).join('')}
        </select>
      </div>
    </div>

    <!-- QUICK ACTION QUEUE -->
    <div class="card" style="background:linear-gradient(135deg,#FFFBEB,#FEF2F2);border-color:#FDE68A;padding:12px 16px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
        <div style="font-weight:800;font-size:13px;color:#92400E;"><i class="fa-solid fa-bolt" style="color:#EA580C;"></i> Hàng Đợi Xử Lý Nhanh:</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${CRM.role !== 'accountant' ? `<button class="btn btn-sm" style="background:#FDF2F8;color:#BE185D;border-color:#F472B6;font-weight:800;" onclick="window.navigateCrm('leads')"><i class="fa-solid fa-wand-magic-sparkles"></i> ${k.newLeadsCount || 0} Yêu cầu Báo giá / Leads</button>` : ''}
          <button class="btn btn-sm btn-danger" onclick="window.navigateCrm('orders')"><i class="fa-regular fa-clock"></i> ${k.urgentCount || 0} Đơn đang mở</button>
          <button class="btn btn-sm btn-warning" onclick="window.navigateCrm('dispatch')"><i class="fa-solid fa-camera"></i> ${k.pendingQcCount || 0} Ảnh chờ duyệt QC</button>
          <button class="btn btn-sm btn-primary" onclick="window.navigateCrm('accounting')"><i class="fa-solid fa-rotate"></i> Đối chiếu PayOS (${k.payosPaidCount || 0} khớp)</button>
          <button class="btn btn-sm" onclick="window.navigateCrm('invoices')"><i class="fa-solid fa-file-invoice"></i> ${k.pendingInvoices || 0} Chờ xuất VAT</button>
          <button class="btn btn-sm" style="color:#DC2626;" onclick="window.navigateCrm('complaints')"><i class="fa-solid fa-shield-halved"></i> ${k.openComplaints || 0} Khiếu nại</button>
          ${CRM.role !== 'accountant' ? '<button class="btn btn-sm btn-success" onclick="window.openManualOrderModal()"><i class="fa-solid fa-phone-volume"></i> Tiếp nhận cuộc gọi (15s)</button>' : ''}
        </div>
      </div>
    </div>

    ${(CRM.role !== 'accountant' && (ch.recentLeads || []).filter(l => !['converted','lost'].includes(l.status)).length > 0) ? `
      <div class="card" style="border:1.5px solid #F472B6;background:#FFFBFD;padding:14px 16px;">
        <div class="card-title" style="margin-bottom:10px;">
          <span style="color:#9D174D;"><i class="fa-solid fa-wand-magic-sparkles" style="color:#DB2777;"></i> Yêu Cầu Báo Giá Hoa Theo Yêu Cầu &amp; Leads Mới Nhất Chờ Liên Hệ (${k.newLeadsCount || 0})</span>
          <button class="btn btn-sm btn-primary" onclick="window.navigateCrm('leads')">Xem tất cả &amp; Báo giá →</button>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:10px;">
          ${(ch.recentLeads || []).filter(l => !['converted','lost'].includes(l.status)).slice(0, 3).map(l => `
            <div style="display:flex;gap:10px;align-items:center;background:#fff;border:1px solid #FBCFE8;border-radius:10px;padding:10px 12px;">
              ${l.image_url ? `<img src="${CRM.esc(l.image_url)}" onclick="window.openCrmLeadPhoto && window.openCrmLeadPhoto(this.src)" style="width:54px;height:54px;border-radius:8px;object-fit:cover;border:1px solid #FBCFE8;cursor:zoom-in;flex-shrink:0;" onerror="this.style.display='none'">` : `<div style="width:54px;height:54px;border-radius:8px;background:#FCE7F3;color:#BE185D;display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0;"><i class="fa-solid fa-flower-tulip"></i></div>`}
              <div style="min-width:0;flex:1;">
                <div style="font-weight:800;font-size:13px;color:#0F172A;">#YC-${l.id} • ${CRM.esc(l.customer_name)} <span style="color:#BE185D;">(${CRM.esc(l.phone)})</span></div>
                <div style="font-size:11.5px;color:#475569;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${CRM.esc(l.notes || l.demand)}">${CRM.esc(l.notes || l.demand)}</div>
                <div style="display:flex;gap:6px;margin-top:6px;">
                  <a href="tel:${CRM.esc(l.phone)}" class="btn btn-sm btn-success" style="padding:3px 8px;font-size:11px;"><i class="fa-solid fa-phone"></i> Gọi</a>
                  <button type="button" class="btn btn-sm" style="padding:3px 8px;font-size:11px;color:#0068FF;" onclick="window.openOneClickZalo('${CRM.esc(l.phone)}','YC-${l.id}','${CRM.esc(l.customer_name)}')"><i class="fa-solid fa-comment-dots"></i> Zalo</button>
                  <button type="button" class="btn btn-sm btn-primary" style="padding:3px 8px;font-size:11px;" onclick="window.navigateCrm('leads')">Xử lý</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    ` : ''}

    <!-- ROW 1: 6 CHUẨN TÀI CHÍNH TMĐT (DOANH SỐ GMV -> MÃ GIẢM -> DOANH THU THUẦN -> THỰC THU -> PHẢI THU -> LỢI NHUẬN) -->
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin-bottom:16px;">
      <div class="misa-kpi purple" style="padding:14px 16px;">
        <div class="misa-kpi-lbl"><i class="fa-solid fa-layer-group"></i> Doanh số gốc (GMV)</div>
        <div class="misa-kpi-val" style="font-size:21px;">${CRM.fmt(k.gmvTotal ?? k.totalOrderValue)}</div>
        <div class="misa-kpi-sub">${k.activeOrdersCount ?? k.totalOrders} đơn hiệu lực • AOV gốc: ${CRM.fmt(k.aovGmv || 0)}</div>
      </div>
      <div class="misa-kpi" style="padding:14px 16px;background:linear-gradient(135deg,#BE185D,#DB2777);color:#fff;border-radius:14px;">
        <div class="misa-kpi-lbl"><i class="fa-solid fa-ticket"></i> Chiết khấu &amp; Mã giảm</div>
        <div class="misa-kpi-val" style="font-size:21px;">-${CRM.fmt(k.discountTotal || 0)}</div>
        <div class="misa-kpi-sub">${k.discountedOrdersCount || 0} đơn áp mã • Tỷ lệ giảm: ${k.discountRatePct || 0}% GMV</div>
      </div>
      <div class="misa-kpi blue" style="padding:14px 16px;">
        <div class="misa-kpi-lbl"><i class="fa-solid fa-sack-dollar"></i> Doanh thu thuần (Thực tế)</div>
        <div class="misa-kpi-val" style="font-size:21px;">${CRM.fmt(k.netRevenue ?? k.totalOrderValue)}</div>
        <div class="misa-kpi-sub">Sau trừ giảm giá • AOV thực: ${CRM.fmt(k.aovNet || 0)}</div>
      </div>
      <div class="misa-kpi cyan" style="padding:14px 16px;">
        <div class="misa-kpi-lbl"><i class="fa-solid fa-circle-check"></i> Thực thu (PayOS / CK)</div>
        <div class="misa-kpi-val" style="font-size:21px;">${CRM.fmt(k.actualCollected)}</div>
        <div class="misa-kpi-sub">${k.payosPaidCount || 0} GD PayOS khớp • Đạt ${k.netRevenue ? Math.round((k.actualCollected / k.netRevenue) * 100) : 0}% DT thuần</div>
      </div>
      <div class="misa-kpi orange" style="padding:14px 16px;">
        <div class="misa-kpi-lbl"><i class="fa-solid fa-clock-rotate-left"></i> Công nợ còn phải thu</div>
        <div class="misa-kpi-val" style="font-size:21px;">${CRM.fmt(k.remainingReceivable)}</div>
        <div class="misa-kpi-sub">${k.cancelledOrdersCount ? `Đơn hủy (tách ngoài GMV): ${k.cancelledOrdersCount} đơn` : 'Đang đối soát thu hộ / B2B'}</div>
      </div>
      <div class="misa-kpi" style="padding:14px 16px;background:linear-gradient(135deg,#047857,#10B981);color:#fff;border-radius:14px;">
        <div class="misa-kpi-lbl"><i class="fa-solid fa-chart-line"></i> Lợi nhuận ròng (Net P&amp;L)</div>
        <div class="misa-kpi-val" style="font-size:21px;">${CRM.fmt(k.netProfit)}</div>
        <div class="misa-kpi-sub">Giá cốt NCC: ${CRM.fmt(k.totalCogs)} • Biên gộp: ${k.grossMarginPct || 0}%</div>
      </div>
    </div>

    <!-- BẢNG ĐỐI SOÁT GMV — CHIẾT KHẤU — DOANH THU THUẦN — LỢI NHUẬN THEO KÊNH -->
    <div class="card" style="margin-bottom:16px;">
      <div class="card-title" style="flex-wrap:wrap;gap:8px;">
        <span><i class="fa-solid fa-table-list" style="color:#2563EB;"></i> Bảng Phân Tích Doanh Số Gốc (GMV) • Mã Giảm Giá • Doanh Thu Thuần Thực Tế Theo Kênh</span>
        <span style="font-size:11.5px;color:#64748B;font-weight:600;">Công thức: <strong>Doanh thu thuần = Doanh số gốc (GMV) − Chiết khấu/Voucher</strong> | <strong>Lợi nhuận gộp = Doanh thu thuần − Giá cốt NCC</strong></span>
      </div>
      <div class="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th>Kênh / Nguồn Đơn</th>
              <th style="text-align:center;">Số Đơn</th>
              <th style="text-align:right;">Doanh Số Gốc (GMV)</th>
              <th style="text-align:right;">Mã Giảm / Chiết Khấu</th>
              <th style="text-align:right;">Doanh Thu Thuần (Thực Tế)</th>
              <th style="text-align:right;">Thực Thu Đã Nhận</th>
              <th style="text-align:right;">Giá Vốn NCC</th>
              <th style="text-align:right;">Lợi Nhuận Gộp</th>
            </tr>
          </thead>
          <tbody>
            ${(ch.bySource || []).map(s => `
              <tr>
                <td><strong>${CRM.esc(s.source)}</strong> <span class="badge b-gray">${s.pct}% DT</span></td>
                <td style="text-align:center;"><strong>${s.orders}</strong> ${s.discountedOrders ? `<span style="font-size:11px;color:#DB2777;">(${s.discountedOrders} KM)</span>` : ''}</td>
                <td style="text-align:right;font-weight:700;color:#334155;">${CRM.fmt(s.gmv ?? s.revenue)}</td>
                <td style="text-align:right;color:#DB2777;font-weight:700;">${(s.discount || 0) > 0 ? '-' + CRM.fmt(s.discount) : '0đ'}</td>
                <td style="text-align:right;font-weight:800;color:#1D4ED8;">${CRM.fmt(s.revenue)}</td>
                <td style="text-align:right;font-weight:700;color:#0891B2;">${CRM.fmt(s.collected)}</td>
                <td style="text-align:right;color:#64748B;">${CRM.fmt(s.cogs || 0)}</td>
                <td style="text-align:right;font-weight:800;color:#15803D;">+${CRM.fmt(s.grossProfit || 0)} <span style="font-size:11px;">(${s.marginPct || 0}%)</span></td>
              </tr>
            `).join('')}
            <tr style="background:#F8FAFC;font-weight:800;border-top:2px solid #CBD5E1;">
              <td>TỔNG CỘNG HỆ THỐNG</td>
              <td style="text-align:center;">${k.activeOrdersCount ?? k.totalOrders}</td>
              <td style="text-align:right;color:#0F172A;">${CRM.fmt(k.gmvTotal ?? k.totalOrderValue)}</td>
              <td style="text-align:right;color:#DB2777;">-${CRM.fmt(k.discountTotal || 0)}</td>
              <td style="text-align:right;color:#1D4ED8;">${CRM.fmt(k.netRevenue ?? k.totalOrderValue)}</td>
              <td style="text-align:right;color:#0891B2;">${CRM.fmt(k.actualCollected)}</td>
              <td style="text-align:right;color:#475569;">${CRM.fmt(k.totalCogs)}</td>
              <td style="text-align:right;color:#15803D;">+${CRM.fmt(k.grossProfit || 0)} (${k.grossMarginPct || 0}%)</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div id="aiAnalysisPanel" style="display:none;" class="card"></div>

    <!-- VISUAL SVG CHARTS ROW A: DOANH THU & ĐƠN HÀNG THEO THỜI GIAN + DONUT NGUỒN ĐƠN -->
    <div class="grid-2">
      <div class="card">
        <div class="card-title">
          <span><i class="fa-solid fa-chart-column" style="color:#2563EB;"></i> Biểu Đồ Doanh Thu &amp; Số Đơn Theo Thời Gian</span>
          <div class="ga-date-wrap">
            <button type="button" class="chart-pill-select" id="btnGaDatePicker" onclick="window.toggleGaDatePopover(event)">
              <i class="fa-regular fa-calendar"></i> ${CRM.esc(f.rangeLabel || (f.date_from || f.date_to ? `${f.date_from || '...'} → ${f.date_to || '...'}` : 'Từ trước đến nay'))} ▾
            </button>
            <div class="ga-date-popover" id="gaDatePopover" onclick="event.stopPropagation()">
              <div class="ga-date-presets">
                <button type="button" class="ga-date-preset" onclick="window.applyGaDatePreset('today','Hôm nay')">Hôm nay</button>
                <button type="button" class="ga-date-preset" onclick="window.applyGaDatePreset('yesterday','Hôm qua')">Hôm qua</button>
                <button type="button" class="ga-date-preset" onclick="window.applyGaDatePreset('this_week','Tuần này (T2 – Hôm nay)')">Tuần này (T2 – Hôm nay)</button>
                <button type="button" class="ga-date-preset" onclick="window.applyGaDatePreset('7d','7 ngày qua')">7 ngày qua</button>
                <button type="button" class="ga-date-preset" onclick="window.applyGaDatePreset('14d','14 ngày qua')">14 ngày qua</button>
                <button type="button" class="ga-date-preset" onclick="window.applyGaDatePreset('this_month','Tháng này')">Tháng này</button>
                <button type="button" class="ga-date-preset" onclick="window.applyGaDatePreset('30d','30 ngày qua')">30 ngày qua</button>
                <button type="button" class="ga-date-preset" onclick="window.applyGaDatePreset('last_month','Tháng trước')">Tháng trước</button>
                <button type="button" class="ga-date-preset ${!f.date_from&&!f.date_to?'active':''}" onclick="window.applyGaDatePreset('all','Từ trước đến nay')">Từ trước đến nay</button>
              </div>
              <div class="ga-date-custom">
                <div style="font-weight:800;font-size:12.5px;color:#0F172A;">Tùy chỉnh quãng thời gian</div>
                <div class="fg"><label>Ngày bắt đầu *</label><input type="date" id="gaDateStart" value="${CRM.esc(f.date_from)}"></div>
                <div class="fg"><label>Ngày kết thúc *</label><input type="date" id="gaDateEnd" value="${CRM.esc(f.date_to)}"></div>
                <div style="display:flex;align-items:center;gap:6px;padding-top:6px;border-top:1px dashed #E2E8F0;">
                  <input type="number" id="gaCustomDaysN" value="30" min="1" max="365" style="width:62px;height:30px;border:1px solid #CBD5E1;border-radius:6px;padding:0 8px;font-size:12px;">
                  <span style="font-size:11.5px;color:#475569;">ngày tính đến hôm nay</span>
                  <button type="button" class="btn btn-sm" onclick="window.applyGaDatePreset('custom_n')">Chọn</button>
                </div>
                <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:auto;padding-top:8px;border-top:1px solid #E2E8F0;">
                  <button type="button" class="btn btn-sm" onclick="window.toggleGaDatePopover()">Hủy</button>
                  <button type="button" class="btn btn-sm btn-primary" onclick="window.applyGaDatePreset('custom_range')">Áp dụng</button>
                </div>
              </div>
            </div>
          </div>
        </div>
        ${buildSvgColumnChart(ch.byDate.map(d => ({ ...d, shortDate: d.date.slice(5) })), 'shortDate', 'revenue', 'orders', '#2563EB')}
      </div>
      <div class="card">
        <div class="card-title">
          <span><i class="fa-solid fa-chart-pie" style="color:#EA580C;"></i> Biểu Đồ Cơ Cấu Doanh Thu Theo Nguồn Đơn</span>
          <select class="chart-pill-select orange" title="Chọn kênh bán hàng" onchange="CRM.dashFilters.source=this.value;window.navigateCrm('dashboard')">
            <option value="">Tất cả Kênh bán</option>
            <option value="Website" ${f.source==='Website'?'selected':''}>Website</option>
            <option value="Hotline / Zalo" ${f.source==='Hotline / Zalo'?'selected':''}>Hotline / Zalo</option>
            <option value="Facebook Ads" ${f.source==='Facebook Ads'?'selected':''}>Facebook Ads</option>
            <option value="Đối tác B2B" ${f.source==='Đối tác B2B'?'selected':''}>Đối tác B2B</option>
            <option value="Việt kiều" ${f.source==='Việt kiều'?'selected':''}>Việt kiều</option>
          </select>
        </div>
        ${buildSvgDonutChart(ch.bySource || [], 'source', 'revenue')}
      </div>
    </div>

    <!-- VISUAL SVG CHARTS ROW B: BIỂU ĐỒ KHU VỰC / QUẬN + BẢNG TOP ĐỊA ĐIỂM / NHÀ TANG LỄ -->
    <div class="grid-2">
      <div class="card">
        <div class="card-title">
          <span><i class="fa-solid fa-map-pin" style="color:#7C3AED;"></i> Biểu Đồ Doanh Thu &amp; Đơn Hàng Theo Khu Vực / Quận</span>
          <select class="chart-pill-select purple" title="Chọn khu vực / quận" onchange="CRM.dashFilters.district=this.value;window.navigateCrm('dashboard')">
            <option value="">Tất cả Khu vực TP.HCM</option>
            ${(fOpts.districts || []).map(d => `<option value="${CRM.esc(d)}" ${f.district===d?'selected':''}>${CRM.esc(d)}</option>`).join('')}
          </select>
        </div>
        ${buildSvgColumnChart((ch.byDistrict || []).slice(0, 7), 'district', 'revenue', 'orders', '#7C3AED')}
      </div>
      <div class="card">
        <div class="card-title">
          <span><i class="fa-solid fa-location-dot" style="color:#EF4444;"></i> Bảng Thống Kê Theo Địa Điểm / Nhà Tang Lễ</span>
          <select class="chart-pill-select green" title="Chọn địa điểm / nhà tang lễ" onchange="CRM.dashFilters.venue=this.value;window.navigateCrm('dashboard')">
            <option value="">Tất cả Địa điểm giao</option>
            ${(fOpts.venues || []).map(v => `<option value="${CRM.esc(v)}" ${f.venue===v?'selected':''}>${CRM.esc(v)}</option>`).join('')}
          </select>
        </div>
        <div class="tbl-wrap">
          <table>
            <thead><tr><th>Địa Điểm / Nhà Tang Lễ</th><th>Khu Vực</th><th>Số Đơn</th><th>Doanh Thu</th><th>Tỷ Trọng</th></tr></thead>
            <tbody>
              ${(ch.byVenue || []).length ? (ch.byVenue || []).map(v => `
                <tr>
                  <td><strong>${CRM.esc(v.venue)}</strong></td>
                  <td><span class="badge b-gray">${CRM.esc(v.district)}</span></td>
                  <td><strong>${v.orders}</strong></td>
                  <td style="color:#16A34A;font-weight:700;">${CRM.fmt(v.revenue)}</td>
                  <td><span class="badge b-blue">${v.pct}%</span></td>
                </tr>
              `).join('') : '<tr><td colspan="5" style="text-align:center;color:#94A3B8;padding:24px;">Không có dữ liệu địa điểm phù hợp bộ lọc.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ROW 2: 3 CHARTS (Mục tiêu doanh số theo thời gian | Doanh số theo đơn vị | Doanh số theo hàng hóa) -->
    <div class="grid-3">
      <div class="card">
        <div class="card-title"><span>Mục tiêu doanh số theo thời gian</span><span class="badge b-blue">2026</span></div>
        <div style="font-size:12px;color:#64748B;margin-bottom:8px;">Mục tiêu tháng: <strong>${CRM.fmt(k.monthlyTarget)}</strong> • Đạt <strong style="color:#16A34A;">${k.targetPct || 0}%</strong></div>
        <div class="bar-track" style="height:14px;margin-bottom:14px;"><div class="bar-fill" style="width:${k.targetPct || 0}%;background:linear-gradient(90deg,#16A34A,#4ADE80);"></div></div>
        ${ch.byDate.slice(-4).map(d => `
          <div class="bar-row">
            <span style="width:72px;color:#475569;font-weight:600;">${d.date.slice(5)}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.max(8, Math.round(d.revenue/maxDate*100))}%;"></div></div>
            <strong style="width:88px;text-align:right;">${CRM.fmt(d.revenue)}</strong>
          </div>
        `).join('')}
      </div>

      <div class="card">
        <div class="card-title"><span>Doanh số theo đơn vị</span><span class="badge b-purple">Khu vực</span></div>
        ${ch.byPartner.slice(0, 6).map(p => `
          <div class="bar-row">
            <span style="width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${CRM.esc(p.name)}">${CRM.esc(p.name)}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.max(6, Math.round(p.revenue/maxPart*100))}%;background:linear-gradient(90deg,#7C3AED,#A78BFA);"></div></div>
            <strong style="width:86px;text-align:right;">${CRM.fmt(p.revenue)}</strong>
          </div>
        `).join('')}
      </div>

      <div class="card">
        <div class="card-title"><span>Doanh số theo hàng hóa</span><span class="badge b-green">Danh mục</span></div>
        ${ch.byCategory.length ? ch.byCategory.map(c => `
          <div class="bar-row">
            <span style="width:95px;font-weight:600;">${CRM.esc(c.category)}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.max(8, Math.round(c.revenue/maxCat*100))}%;background:linear-gradient(90deg,#0EA5E9,#38BDF8);"></div></div>
            <strong style="width:90px;text-align:right;">${CRM.fmt(c.revenue)}</strong>
          </div>
        `).join('') : '<div style="color:#94A3B8;padding:24px;text-align:center;">Chưa có dữ liệu danh mục</div>'}
      </div>
    </div>

    <!-- ROW 3: 3 CHARTS (Mục tiêu theo đơn vị | Doanh số theo thời gian | Nhân viên / Đối tác xuất sắc) -->
    <div class="grid-3">
      <div class="card">
        <div class="card-title"><span>Mục tiêu doanh số theo đơn vị</span><span class="badge b-orange">KPI Shop</span></div>
        ${ch.byPartner.slice(0, 5).map(p => {
          const pct = Math.min(100, Math.round((p.revenue / 40000000) * 100));
          return `
            <div class="bar-row">
              <span style="width:115px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${CRM.esc(p.name)}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${Math.max(8,pct)}%;background:linear-gradient(90deg,#EA580C,#FB923C);"></div></div>
              <strong style="width:45px;text-align:right;">${pct}%</strong>
            </div>
          `;
        }).join('')}
      </div>

      <div class="card">
        <div class="card-title"><span>Doanh số theo thời gian</span><span class="badge b-blue">7 phiên</span></div>
        ${ch.byDate.map(d => `
          <div class="bar-row">
            <span style="width:72px;color:#475569;font-weight:600;">${d.date.slice(5)}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.max(8, Math.round(d.revenue/maxDate*100))}%;"></div></div>
            <strong style="width:88px;text-align:right;">${CRM.fmt(d.revenue)}</strong>
          </div>
        `).join('')}
      </div>

      <div class="card">
        <div class="card-title"><span>Đối tác / Nhân sự xuất sắc</span><span class="badge b-green">Top Ranking</span></div>
        ${topRankPartners.map((s, idx) => `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid #F1F5F9;font-size:12px;">
            <div><strong>#${idx+1} ${CRM.esc(s.name)}</strong><div style="font-size:11px;color:#64748B;">${s.completed_orders} đơn xong • ${s.completion_rate}% đúng hẹn</div></div>
            <span class="badge b-green">${s.ranking_score}/100</span>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- ROW 4: 2 COLS (2fr 1fr): Tình hình thực hiện mục tiêu doanh số | Hàng hóa bán chạy theo giá trị -->
    <div class="split-view" style="grid-template-columns:1.6fr 1fr;">
      <div class="card">
        <div class="card-title"><span>Tình hình thực hiện mục tiêu doanh số</span><span class="badge b-blue">${k.targetPct || 0}% hoàn thành</span></div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:12px;">
          <div style="background:#F8FAFC;padding:12px;border-radius:10px;border:1px solid var(--border);"><div style="font-size:11.5px;color:#64748B;">Mục tiêu kỳ</div><strong style="font-size:16px;">${CRM.fmt(k.monthlyTarget)}</strong></div>
          <div style="background:#EFF6FF;padding:12px;border-radius:10px;border:1px solid #BFDBFE;"><div style="font-size:11.5px;color:#1D4ED8;">Doanh số ghi nhận</div><strong style="font-size:16px;color:#1D4ED8;">${CRM.fmt(k.totalOrderValue)}</strong></div>
          <div style="background:#ECFDF5;padding:12px;border-radius:10px;border:1px solid #A7F3D0;"><div style="font-size:11.5px;color:#047857;">Thực thu về tài khoản</div><strong style="font-size:16px;color:#047857;">${CRM.fmt(k.actualCollected)}</strong></div>
        </div>
        <div style="font-size:12px;color:#475569;">Còn cách mục tiêu: <strong>${CRM.fmt(Math.max(0, (k.monthlyTarget || 0) - (k.totalOrderValue || 0)))}</strong> • Biên lợi nhuận gộp trung bình: <strong style="color:#16A34A;">38%</strong></div>
      </div>

      <div class="card">
        <div class="card-title"><span>Hàng hóa bán chạy theo giá trị</span><span class="badge b-purple">Top SKU</span></div>
        ${topProds.length ? topProds.map(p => `
          <div class="bar-row">
            <span style="width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${CRM.esc(p.name)}">${CRM.esc(p.name)}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.max(8, Math.round(p.revenue/maxProd*100))}%;background:linear-gradient(90deg,#2563EB,#38BDF8);"></div></div>
            <strong style="width:86px;text-align:right;">${CRM.fmt(p.revenue)}</strong>
          </div>
        `).join('') : '<div style="color:#94A3B8;text-align:center;padding:20px;">Chưa có dữ liệu bán chạy</div>'}
      </div>
    </div>

    <!-- ROW 5: FULL-WIDTH Tình hình thực hiện hoạt động -->
    <div class="card">
      <div class="card-title"><span>Tình hình thực hiện hoạt động</span><span class="badge b-blue">Cập nhật trực tiếp</span></div>
      <div class="grid-3">
        ${activities.map(a => `
          <div style="background:#F8FAFC;border:1px solid var(--border);border-radius:10px;padding:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <span style="font-size:12px;font-weight:700;color:#334155;">${CRM.esc(a.label)}</span>
              <strong style="font-size:16px;color:${a.color};">${a.count}</strong>
            </div>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.max(6, Math.round(a.count/maxAct*100))}%;background:${a.color};"></div></div>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- ROW 6: Doanh số theo loại khách hàng -->
    <div class="grid-2">
      <div class="card">
        <div class="card-title"><span>Doanh số theo loại khách hàng</span><span class="badge b-green">Phân khúc CRM</span></div>
        ${custTypes.map(ct => `
          <div class="bar-row">
            <span style="width:130px;font-weight:700;">${CRM.esc(ct.type)}</span>
            <div class="bar-track"><div class="bar-fill" style="width:${Math.max(5, Math.round(ct.revenue/maxCust*100))}%;background:linear-gradient(90deg,#0284C7,#22D3EE);"></div></div>
            <strong style="width:95px;text-align:right;">${CRM.fmt(ct.revenue)}</strong>
          </div>
        `).join('')}
      </div>
      <div class="card">
        <div class="card-title"><span>Thao tác nhanh</span><span class="badge b-orange">1-Chạm</span></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button class="btn btn-primary" onclick="window.openManualOrderModal()"><i class="fa-solid fa-phone-volume"></i> Tạo đơn nhận cuộc gọi</button>
          <button class="btn btn-warning" onclick="window.navigateCrm('dispatch')"><i class="fa-solid fa-camera"></i> Duyệt ảnh QC nhanh</button>
          <button class="btn btn-success" onclick="window.navigateCrm('accounting')"><i class="fa-solid fa-rotate"></i> Đồng bộ PayOS Live</button>
          <button class="btn" onclick="window.navigateCrm('invoices')"><i class="fa-solid fa-file-invoice"></i> Tạo HĐ VAT mẫu</button>
        </div>
      </div>
    </div>
  `;
}

window.runAiBusinessAnalysis = async function () {
  const box = document.getElementById('aiAnalysisPanel');
  box.style.display = 'block';
  box.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Trợ lý AI đang quét số liệu kinh doanh, PayOS &amp; nhà cung cấp...';
  const r = await fetch('/api/crm/ai-analyze', { method: 'POST' }).then(x => x.json());
  box.innerHTML = `
    <div class="card-title"><span><i class="fa-solid fa-wand-magic-sparkles" style="color:#4F46E5;"></i> Báo Cáo Phân Tích Kinh Doanh Tự Động (AI Executive Insights)</span><button class="btn btn-sm" onclick="document.getElementById('aiAnalysisPanel').style.display='none'">Ẩn</button></div>
    <div style="display:grid;gap:8px;">
      ${(r.insights || []).map(txt => `<div style="background:#F8FAFC;border-left:3px solid #4F46E5;padding:9px 12px;border-radius:6px;line-height:1.5;">${txt.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</div>`).join('')}
    </div>
  `;
};

// =========================================================================
// 2. ORDERS TABLE + MULTI-FILTER + SORT + PAYOS AUTO-RECONCILE
// =========================================================================
async function renderOrdersView() {
  const supRes = await fetch('/api/crm/suppliers').then(r => r.json());
  CRM.suppliers = supRes.suppliers || [];
  document.getElementById('crmViewport').innerHTML = `
    <div class="page-header">
      <div>
        <div class="page-title"><i class="fa-solid fa-cart-shopping" style="color:var(--primary);"></i> Quản Trị Đơn Hàng &amp; Đối Chiếu PayOS</div>
        <div class="page-sub">Bấm vào mã đơn hàng để mở màn hình Chi tiết 2 cột (Hàng hóa • PayOS • Điều phối NCC • Ảnh QC • Hóa đơn)</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${CRM.role !== 'accountant' ? '<button class="btn btn-primary" onclick="window.openManualOrderModal()"><i class="fa-solid fa-plus"></i> Nhập đơn thủ công</button>' : ''}
        <a href="/api/crm/export-csv?type=orders" class="btn"><i class="fa-solid fa-file-excel" style="color:#16A34A;"></i> Xuất Excel/CSV</a>
      </div>
    </div>

    <!-- ORDER STATUS SUMMARY CARDS -->
    <div id="ordersSummaryStrip" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(135px, 1fr)); gap:10px; margin-bottom:14px;">
      <div onclick="window.filterOrdersByCard('')" style="cursor:pointer; background:#fff; border:1.5px solid #CBD5E1; border-radius:12px; padding:10px 12px;">
        <div style="font-size:11.5px; font-weight:700; color:#475569;">Tổng số đơn</div>
        <div id="ordStatAll" style="font-size:20px; font-weight:800; color:#0F172A; margin-top:2px;">0</div>
      </div>
      <div onclick="window.filterOrdersByCard('pending_payment')" style="cursor:pointer; background:#FFFBEB; border:1.5px solid #FDE68A; border-radius:12px; padding:10px 12px;">
        <div style="font-size:11.5px; font-weight:700; color:#B45309;">Chờ thanh toán</div>
        <div id="ordStatPending" style="font-size:20px; font-weight:800; color:#92400E; margin-top:2px;">0</div>
      </div>
      <div onclick="window.filterOrdersByCard('confirmed')" style="cursor:pointer; background:#EFF6FF; border:1.5px solid #BFDBFE; border-radius:12px; padding:10px 12px;">
        <div style="font-size:11.5px; font-weight:700; color:#1D4ED8;">Đã xác nhận</div>
        <div id="ordStatConfirmed" style="font-size:20px; font-weight:800; color:#1E3A8A; margin-top:2px;">0</div>
      </div>
      <div onclick="window.filterOrdersByCard('crafting')" style="cursor:pointer; background:#FAF5FF; border:1.5px solid #E9D5FF; border-radius:12px; padding:10px 12px;">
        <div style="font-size:11.5px; font-weight:700; color:#7E22CE;">Đang cắm hoa</div>
        <div id="ordStatCrafting" style="font-size:20px; font-weight:800; color:#581C87; margin-top:2px;">0</div>
      </div>
      <div onclick="window.filterOrdersByCard('qc_pending')" style="cursor:pointer; background:#FFF7ED; border:1.5px solid #FED7AA; border-radius:12px; padding:10px 12px;">
        <div style="font-size:11.5px; font-weight:700; color:#C2410C;">Chờ duyệt QC</div>
        <div id="ordStatQc" style="font-size:20px; font-weight:800; color:#9A3412; margin-top:2px;">0</div>
      </div>
      <div onclick="window.filterOrdersByCard('delivering')" style="cursor:pointer; background:#F0FDFA; border:1.5px solid #99F6E4; border-radius:12px; padding:10px 12px;">
        <div style="font-size:11.5px; font-weight:700; color:#0F766E;">Đang giao hoa</div>
        <div id="ordStatDelivering" style="font-size:20px; font-weight:800; color:#115E59; margin-top:2px;">0</div>
      </div>
      <div onclick="window.filterOrdersByCard('completed')" style="cursor:pointer; background:#F0FDF4; border:1.5px solid #BBF7D0; border-radius:12px; padding:10px 12px;">
        <div style="font-size:11.5px; font-weight:700; color:#15803D;">Hoàn thành</div>
        <div id="ordStatCompleted" style="font-size:20px; font-weight:800; color:#14532D; margin-top:2px;">0</div>
      </div>
    </div>

    <div class="card">
      <div class="filter-bar">
        <input class="f-input" id="ordFilterQ" placeholder="Tìm mã đơn, khách, SĐT, địa chỉ..." style="min-width:220px;" oninput="window.reloadOrdersTable()">
        <select class="f-select" id="ordFilterStatus" onchange="window.reloadOrdersTable()">
          <option value="">Tất cả trạng thái</option>
          <option value="pending_payment">Chờ thanh toán</option>
          <option value="confirmed">Đã xác nhận</option>
          <option value="crafting">NCC đang cắm</option>
          <option value="qc_pending">Chờ duyệt QC</option>
          <option value="delivering">Đang giao hoa</option>
          <option value="completed">Hoàn thành</option>
          <option value="issue">Sự cố / Khiếu nại</option>
        </select>
        <select class="f-select" id="ordFilterPay" onchange="window.reloadOrdersTable()">
          <option value="">Tất cả thanh toán</option>
          <option value="paid">Đã thanh toán</option>
          <option value="unpaid">Chưa thanh toán</option>
        </select>
        <select class="f-select" id="ordFilterOrigin" onchange="window.reloadOrdersTable()">
          <option value="">Tất cả loại nguồn</option>
          <option value="website">Đơn từ Website</option>
          <option value="manual">Đơn nhập thủ công</option>
        </select>
        <select class="f-select" id="ordFilterPartner" onchange="window.reloadOrdersTable()">
          <option value="">Tất cả Nhà cung cấp</option>
          ${CRM.suppliers.map(s => `<option value="${s.id}">${CRM.esc(s.name)}</option>`).join('')}
        </select>
        <select class="f-select" id="ordSortBy" onchange="window.reloadOrdersTable()">
          <option value="id:desc">Mới nhất trước</option>
          <option value="total_amount:desc">Giá trị cao → thấp</option>
          <option value="total_amount:asc">Giá trị thấp → cao</option>
          <option value="delivery_date:asc">Ngày giao sớm nhất</option>
        </select>
      </div>
      <div class="tbl-wrap" id="ordersTableWrap">Đang tải danh sách đơn hàng...</div>
    </div>
  `;
  if (window._presetOrderFilter !== undefined) {
    const sel = document.getElementById('ordFilterStatus');
    if (sel) sel.value = window._presetOrderFilter;
    delete window._presetOrderFilter;
  }
  await window.reloadOrdersTable();
}

window.filterOrdersByCard = function (statusVal) {
  const sel = document.getElementById('ordFilterStatus');
  if (sel) sel.value = statusVal;
  window.reloadOrdersTable();
};

window.reloadOrdersTable = async function () {
  fetch('/api/crm/orders').then(r => r.json()).then(allRes => {
    const all = allRes.orders || [];
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    setTxt('ordStatAll', all.length);
    setTxt('ordStatPending', all.filter(o => o.status === 'pending_payment' || o.status === 'new').length);
    setTxt('ordStatConfirmed', all.filter(o => o.status === 'confirmed' || o.status === 'processing').length);
    setTxt('ordStatCrafting', all.filter(o => o.status === 'crafting').length);
    setTxt('ordStatQc', all.filter(o => o.status === 'qc_pending').length);
    setTxt('ordStatDelivering', all.filter(o => o.status === 'delivering').length);
    setTxt('ordStatCompleted', all.filter(o => o.status === 'completed').length);
  }).catch(() => {});
  const q = document.getElementById('ordFilterQ')?.value || '';
  const st = document.getElementById('ordFilterStatus')?.value || '';
  const pay = document.getElementById('ordFilterPay')?.value || '';
  const origin = document.getElementById('ordFilterOrigin')?.value || '';
  const pid = document.getElementById('ordFilterPartner')?.value || '';
  const [sortBy, sortDir] = (document.getElementById('ordSortBy')?.value || 'id:desc').split(':');

  const res = await fetch(`/api/crm/orders?q=${encodeURIComponent(q)}&status=${st}&payment_status=${pay}&partner_id=${pid}&sort_by=${sortBy}&sort_dir=${sortDir}`).then(r => r.json());
  let list = res.orders || [];
  if (origin === 'website') list = list.filter(o => !o.source || String(o.source).toLowerCase() === 'website');
  else if (origin === 'manual') list = list.filter(o => o.source && String(o.source).toLowerCase() !== 'website');
  CRM.orders = list;
  CRM.rejectReasons = res.rejectReasons || {};
  document.getElementById('badgeOrders').textContent = CRM.orders.length;

  const wrap = document.getElementById('ordersTableWrap');
  if (!wrap) return;
  if (!CRM.orders.length) {
    wrap.innerHTML = '<div style="padding:30px;text-align:center;color:#94A3B8;">Không có đơn hàng phù hợp bộ lọc.</div>';
    return;
  }
  wrap.innerHTML = `
    <table style="min-width:1080px;">
      <thead>
        <tr>
          <th style="min-width:155px;">Mã Đơn &amp; Nguồn</th>
          <th style="min-width:190px;">Khách Hàng &amp; Điểm Giao</th>
          <th style="min-width:210px;">Sản Phẩm &amp; Dải Băng</th>
          <th style="min-width:125px;">Giá Trị / Lãi Gộp</th>
          <th style="min-width:135px;">Thanh Toán &amp; PayOS</th>
          <th style="min-width:165px;">NCC &amp; Trạng Thái Shop</th>
          <th style="min-width:115px;">Trạng Thái</th>
          <th style="min-width:115px;">Thao Tác</th>
        </tr>
      </thead>
      <tbody>
        ${CRM.orders.map(o => {
          const isWeb = !o.source || String(o.source).toLowerCase() === 'website';
          const originBadge = isWeb
            ? '<span class="badge b-blue" style="margin-top:4px;"><i class="fa-solid fa-globe"></i> Đơn từ Website</span>'
            : `<span class="badge b-orange" style="margin-top:4px;"><i class="fa-solid fa-pen-to-square"></i> Nhập thủ công (${CRM.esc(o.source)})</span>`;
          return `
          <tr>
            <td>
              <a href="javascript:void(0)" onclick="window.openOrderDetailModal('${CRM.esc(o.order_code)}')" style="font-weight:800;color:var(--primary);text-decoration:none;font-size:13px;">${CRM.esc(o.order_code)}</a>
              <div>${originBadge}</div>
              <div style="font-size:11px;color:#64748B;margin-top:4px;">${String(o.created_at || '').slice(0, 10)} ${!['completed','cancelled'].includes(o.status) ? `<span class="sla-urgent" style="margin-left:4px;"><i class="fa-regular fa-clock"></i> ${CRM.esc(o.delivery_time_slot || 'Giao gấp')}</span>` : ''}</div>
            </td>
            <td>
              <div style="font-weight:700;color:#0F172A;">${CRM.esc(o.customer_name)} <span style="color:#64748B;font-weight:500;">(${CRM.esc(o.customer_phone)})</span></div>
              <div style="font-size:11.5px;color:#475569;margin-top:4px;max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${CRM.esc(o.delivery_address)}"><i class="fa-solid fa-location-dot" style="color:#EF4444;"></i> ${CRM.esc(o.delivery_address)}</div>
            </td>
            <td>
              <div style="font-weight:700;max-width:230px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${CRM.esc(o.items_summary || '')}">${CRM.esc(o.items_summary || 'Kệ Hoa Viếng Blackstones')}</div>
              <div style="font-size:11.5px;color:#854D0E;margin-top:4px;max-width:230px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${CRM.esc(o.ribbon_text || o.item_ribbon || '')}">Băng: "${CRM.esc(o.ribbon_text || o.item_ribbon || 'Thành Kính Phân Ưu')}"</div>
            </td>
            <td>
              <strong style="font-size:13.5px;">${CRM.fmt(o.total_amount)}</strong>
              <div style="font-size:11.5px;color:#16A34A;margin-top:3px;">Lãi: ${CRM.fmt(o.gross_profit || Math.round(o.total_amount * 0.38))}</div>
            </td>
            <td>
              ${o.payment_status === 'paid' ? '<span class="badge b-green"><i class="fa-solid fa-check"></i> Đã thu đủ</span>' : '<span class="badge b-orange">Chưa thu</span>'}
              ${o.payos_code ? `<div style="font-size:10.5px;color:#2563EB;margin-top:3px;">PayOS #${o.payos_code} (${o.payos_status})</div>` : ''}
              ${o.payment_status !== 'paid' ? `<div style="margin-top:5px;"><button class="btn btn-sm" onclick="window.reconcilePayosOrder('${CRM.esc(o.order_code)}', false)">Đối chiếu PayOS</button></div>` : ''}
            </td>
            <td>
              <div style="font-weight:700;font-size:12px;">${CRM.esc(o.partner_name || 'Chưa gán NCC')}</div>
              <div style="margin-top:5px;">${window.supplierStatusBadge(o.supplier_status)}</div>
            </td>
            <td>${window.statusBadge(o.status)}</td>
            <td>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <button class="btn btn-sm btn-primary" onclick="window.openOrderDetailModal('${CRM.esc(o.order_code)}')" title="Chi tiết 2 cột"><i class="fa-solid fa-eye"></i></button>
                <button class="btn btn-sm" onclick="window.printSingleOrderSlip('${CRM.esc(o.order_code)}')" title="In 1 phiếu giao hàng"><i class="fa-solid fa-print"></i></button>
                ${CRM.role !== 'accountant' ? `<button class="btn btn-sm" onclick="window.openDispatchFallbackModal('${CRM.esc(o.order_code)}', ${o.partner_id || 1})" title="Điều phối / Chuyển NCC #2"><i class="fa-solid fa-arrows-rotate"></i></button>` : ''}
                <button class="btn btn-sm" style="color:#0068FF;" onclick="window.openOneClickZalo('${CRM.esc(o.customer_phone)}','${CRM.esc(o.order_code)}','${CRM.esc(o.customer_name)}')" title="1-Chạm Zalo cá nhân"><i class="fa-solid fa-comment-dots"></i></button>
              </div>
            </td>
          </tr>
        `;
        }).join('')}
      </tbody>
    </table>
  `;
};

window.reconcilePayosOrder = async function (code, forceConfirm) {
  const r = await fetch(`/api/crm/orders/${encodeURIComponent(code)}/reconcile-payos`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ force_confirm: forceConfirm })
  }).then(x => x.json());
  if (!r.matched && !forceConfirm) {
    if (confirm(r.message + '\n\nBạn có muốn Kế toán xác nhận đã nhận tiền chuyển khoản thủ công cho đơn này không?')) {
      return window.reconcilePayosOrder(code, true);
    }
    return;
  }
  CRM.toast(r.message || 'Đã đối chiếu PayOS!');
  if (CRM.view === 'orders') window.reloadOrdersTable();
  else window.navigateCrm(CRM.view);
};

// =========================================================================
// MISA 2-COLUMN MULTI-TAB ORDER DETAIL MODAL (Matches Reference Image 3)
// =========================================================================
window.openOrderDetailModal = async function (code) {
  const r = await fetch(`/api/crm/orders/${encodeURIComponent(code)}`).then(x => x.json());
  if (!r.success) return CRM.toast(r.error || 'Không tìm thấy đơn');
  const o = r.order;
  const paid = o.payment_status === 'paid' ? o.total_amount : Number(o.paid_amount || 0);
  const remain = Math.max(0, o.total_amount - paid);
  const supLink = `${window.location.origin}/admin.html?role=supplier&partner_id=${o.partner_id || 1}`;

  const html = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px;flex-wrap:wrap;background:#F8FAFC;padding:10px 14px;border-radius:10px;border:1px solid var(--border);">
      <div>
        <span style="font-size:16px;font-weight:800;color:#0F172A;">${CRM.esc(o.order_code)}</span> • <strong style="color:#16A34A;font-size:15px;">${CRM.fmt(o.total_amount)}</strong>
        <div style="font-size:12px;color:#64748B;">Đơn hàng bán cho <strong>${CRM.esc(o.customer_name)}</strong> • Nguồn: ${CRM.esc(o.source || 'Website')}</div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-sm" onclick="window.printSingleOrderSlip('${CRM.esc(o.order_code)}')"><i class="fa-solid fa-print"></i> In 1 phiếu giao hàng</button>
        <button class="btn btn-sm btn-success" onclick="window.reconcilePayosOrder('${CRM.esc(o.order_code)}', false)"><i class="fa-solid fa-rotate"></i> Đối chiếu PayOS</button>
        <button class="btn btn-sm btn-primary" onclick="window.openOneClickZalo('${CRM.esc(o.customer_phone)}','${CRM.esc(o.order_code)}','${CRM.esc(o.customer_name)}')"><i class="fa-solid fa-paper-plane"></i> 1-Chạm Zalo</button>
      </div>
    </div>

    <div class="detail-2col">
      <!-- LEFT SUMMARY RAIL (MISA STYLE) -->
      <div style="display:grid;gap:12px;">
        <div class="card" style="margin:0;padding:12px;">
          <div style="font-weight:800;font-size:12.5px;margin-bottom:6px;"><i class="fa-solid fa-building" style="color:var(--primary);"></i> Khách hàng</div>
          <div style="font-weight:700;">${CRM.esc(o.customer_name)}</div>
          <div style="font-size:12px;color:#475569;">SĐT: ${CRM.esc(o.customer_phone)}</div>
          <div style="font-size:12px;color:#475569;">Email: ${CRM.esc(o.customer_email || '—')}</div>
        </div>
        <div class="card" style="margin:0;padding:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:12.5px;"><i class="fa-solid fa-wallet" style="color:#EA580C;"></i> Thanh toán</strong>
            ${o.payment_status === 'paid' ? '<span class="badge b-green">Đã thu đủ</span>' : '<span class="badge b-orange">Còn phải thu</span>'}
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin:4px 0;"><span>Tổng tiền:</span><strong>${CRM.fmt(o.total_amount)}</strong></div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin:4px 0;"><span>Thực thu:</span><strong style="color:#16A34A;">${CRM.fmt(paid)}</strong></div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin:4px 0;"><span>Còn phải thu:</span><strong style="color:#DC2626;">${CRM.fmt(remain)}</strong></div>
        </div>
        <div class="card" style="margin:0;padding:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:12.5px;"><i class="fa-solid fa-truck" style="color:#0284C7;"></i> Giao hàng &amp; NCC</strong>
            ${window.statusBadge(o.status)}
          </div>
          <div style="font-size:12px;line-height:1.55;color:#334155;">
            <div><strong>Hạn giao:</strong> ${CRM.esc(o.delivery_date)} (${CRM.esc(o.delivery_time_slot)})</div>
            <div><strong>Người nhận:</strong> ${CRM.esc(o.recipient_name)}</div>
            <div><strong>Địa chỉ:</strong> ${CRM.esc(o.delivery_address)}</div>
            <div><strong>Shop NCC:</strong> ${CRM.esc(o.partner_name || 'Chưa phân bổ')}</div>
            <div><strong>Shipper:</strong> ${CRM.esc(o.assigned_driver || 'Chưa gán')}</div>
          </div>
          <div style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--border);font-size:11.5px;">
            <a href="${supLink}" target="_blank" style="color:var(--primary);font-weight:700;"><i class="fa-solid fa-link"></i> Mở Mini-Portal cho NCC này</a>
          </div>
        </div>
      </div>

      <!-- RIGHT MULTI-TAB WORKSPACE -->
      <div>
        <div class="tab-bar" id="ordDetailTabs">
          <button class="tab-btn active" onclick="window.switchDetailTab(this,'dtItems')">Hàng hóa (${r.items.length})</button>
          <button class="tab-btn" onclick="window.switchDetailTab(this,'dtDispatch')">Điều phối &amp; QC</button>
          <button class="tab-btn" onclick="window.switchDetailTab(this,'dtFinance')">Thu chi &amp; PayOS</button>
          <button class="tab-btn" onclick="window.switchDetailTab(this,'dtLogs')">Lịch sử (${r.logs.length})</button>
        </div>

        <div id="dtItems" class="dt-pane">
          <div class="tbl-wrap">
            <table>
              <thead><tr><th>STT</th><th>Tên mẫu hoa / SKU</th><th>SL</th><th>Đơn giá</th><th>Giá cốt NCC</th><th>Dải băng rôn</th></tr></thead>
              <tbody>
                ${r.items.map((it, idx) => `<tr><td>${idx+1}</td><td><strong>${CRM.esc(it.product_name)}</strong></td><td>${it.quantity}</td><td>${CRM.fmt(it.product_price)}</td><td>${CRM.fmt(it.cost_price)}</td><td style="color:#854D0E;">${CRM.esc(it.ribbon_text || o.ribbon_text)}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div style="margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="fg"><label>Cập nhật trạng thái đơn</label>
              <select id="dtEditStatus">
                ${['pending_payment','confirmed','crafting','qc_pending','delivering','completed','issue','cancelled'].map(s => `<option value="${s}" ${o.status===s?'selected':''}>${s}</option>`).join('')}
              </select>
            </div>
            <div class="fg"><label>Tên Tài xế / Đơn vị vận chuyển</label>
              <input id="dtEditDriver" value="${CRM.esc(o.assigned_driver || '')}" placeholder="VD: Nguyễn Văn A (Ahamove / Xe tải hoa)">
            </div>
          </div>
          <div style="margin-top:10px;text-align:right;">
            <button class="btn btn-primary" onclick="window.saveOrderQuickEdit('${CRM.esc(o.order_code)}')"><i class="fa-solid fa-floppy-disk"></i> Lưu thay đổi đơn hàng</button>
          </div>
        </div>

        <div id="dtDispatch" class="dt-pane" style="display:none;">
          <div class="qc-photos" style="margin-top:0;">
            <div class="qc-photo-box"><div style="font-size:11px;font-weight:700;margin-bottom:4px;">ẢNH THỰC TẾ SHOP CẮM (QC)</div><img src="${CRM.esc(o.qc_photo_before || '/uploads/sku_vong_hoa.jpg')}"></div>
            <div class="qc-photo-box"><div style="font-size:11px;font-weight:700;margin-bottom:4px;">ẢNH GIAO TẠI LINH ĐƯỜNG</div><img src="${CRM.esc(o.qc_photo_delivered || o.qc_photo_before || '/uploads/sku_chau_hoa.jpg')}"></div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-success" onclick="window.submitQcDecision('${CRM.esc(o.order_code)}','approve')"><i class="fa-solid fa-check"></i> Duyệt QC Cho Giao Ngay</button>
            <button class="btn btn-danger" onclick="window.submitQcDecision('${CRM.esc(o.order_code)}','reject')"><i class="fa-solid fa-triangle-exclamation"></i> Bắt Sửa (Lỗi Hoa/Băng Rôn)</button>
            <button class="btn" onclick="window.openDispatchFallbackModal('${CRM.esc(o.order_code)}', ${o.partner_id || 1})"><i class="fa-solid fa-arrows-rotate"></i> Đổi NCC / Fallback #2</button>
          </div>
        </div>

        <div id="dtFinance" class="dt-pane" style="display:none;">
          <div style="margin-bottom:10px;font-weight:700;">Giao dịch PayOS liên kết (${r.payos.length})</div>
          ${r.payos.length ? r.payos.map(p => `<div style="padding:8px 10px;border:1px solid var(--border);border-radius:8px;margin-bottom:6px;font-size:12px;">Mã PayOS: <strong>#${p.payos_order_code}</strong> • Số tiền: <strong>${CRM.fmt(p.amount)}</strong> • Trạng thái: <span class="badge b-blue">${p.status}</span></div>`).join('') : '<div style="color:#94A3B8;font-size:12px;margin-bottom:10px;">Chưa có giao dịch PayOS cho đơn này.</div>'}
          <div style="margin-top:10px;font-weight:700;">Hóa đơn VAT (${r.invoices.length})</div>
          ${r.invoices.length ? r.invoices.map(iv => `<div style="padding:8px 10px;border:1px solid var(--border);border-radius:8px;margin-top:6px;font-size:12px;">Đề nghị: <strong>${iv.request_no}</strong> • Số HĐ: <strong>${iv.invoice_no || 'Chưa xuất'}</strong> • MST: ${CRM.esc(iv.tax_code)}</div>`).join('') : '<div style="color:#94A3B8;font-size:12px;">Chưa có đề nghị xuất hóa đơn VAT.</div>'}
        </div>

        <div id="dtLogs" class="dt-pane" style="display:none;">
          ${r.logs.length ? r.logs.map(l => `<div style="padding:8px 10px;border-left:3px solid var(--primary);background:#F8FAFC;margin-bottom:6px;border-radius:4px;font-size:12px;"><strong>${CRM.esc(l.action)}</strong> — ${CRM.esc(l.reason)}<div style="font-size:11px;color:#64748B;">Bởi: ${CRM.esc(l.actor)} • ${l.created_at}</div></div>`).join('') : '<div style="color:#94A3B8;">Chưa có nhật ký hoạt động.</div>'}
        </div>
      </div>
    </div>
  `;
  window.openCrmModal(`Chi Tiết Đơn Hàng ${CRM.esc(o.order_code)}`, html, '1040px');
};

window.switchDetailTab = function (btn, paneId) {
  document.querySelectorAll('#ordDetailTabs .tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.dt-pane').forEach(p => p.style.display = p.id === paneId ? 'block' : 'none');
};

window.saveOrderQuickEdit = async function (code) {
  await fetch(`/api/crm/orders/${encodeURIComponent(code)}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      status: document.getElementById('dtEditStatus').value,
      assigned_driver: document.getElementById('dtEditDriver').value
    })
  });
  CRM.toast('Đã cập nhật đơn hàng ' + code);
  window.closeCrmModal();
  window.navigateCrm(CRM.view);
};

// =========================================================================
// MANUAL ORDER CREATION MODAL (#12)
// =========================================================================
window.openManualOrderModal = async function () {
  const [pRes, sRes] = await Promise.all([
    fetch('/api/products?limit=60').then(r => r.json()),
    fetch('/api/crm/suppliers').then(r => r.json())
  ]);
  const prods = pRes.products || pRes || [];
  const sups = sRes.suppliers || [];
  window.openCrmModal('<i class="fa-solid fa-plus-circle" style="color:var(--primary);"></i> Tạo Đơn Hàng Thủ Công (Hotline / Zalo / B2B)', `
    <form id="manualOrderForm" onsubmit="window.submitManualOrder(event)">
      <div class="form-grid">
        <div class="fg"><label>Tên khách hàng / Người đặt *</label><input name="customer_name" required placeholder="VD: Công Ty CP Minh Phú"></div>
        <div class="fg"><label>Số điện thoại khách *</label><input name="customer_phone" required placeholder="0909xxxxxx"></div>
        <div class="fg"><label>Chọn mẫu hoa (40 SKU)</label>
          <select name="product_id" id="moProdSel" onchange="const opt=this.selectedOptions[0];document.getElementById('moPrice').value=opt.dataset.price||1500000;">
            ${prods.map(p => `<option value="${p.id}" data-price="${p.price}">${CRM.esc(p.sku || '')} - ${CRM.esc(p.name)} (${CRM.fmt(p.price)})</option>`).join('')}
          </select>
        </div>
        <div class="fg"><label>Đơn giá bán (VNĐ)</label><input type="number" name="unit_price" id="moPrice" value="${prods[0]?.price || 1500000}"></div>
        <div class="fg"><label>Số lượng</label><input type="number" name="quantity" value="1" min="1"></div>
        <div class="fg"><label>Nguồn đơn hàng</label>
          <select name="source">
            <option value="Hotline / Zalo">Hotline / Zalo</option>
            <option value="Website">Website</option>
            <option value="Facebook Ads">Facebook Ads</option>
            <option value="Đối tác B2B">Đối tác B2B</option>
            <option value="Việt kiều">Khách Việt kiều</option>
          </select>
        </div>
        <div class="fg"><label>Địa chỉ giao (Nhà tang lễ / Tư gia) *</label><input name="delivery_address" required placeholder="Nhà Tang Lễ Chùa Vĩnh Nghiêm, Q.3"></div>
        <div class="fg"><label>Khung giờ giao (SLA)</label><input name="delivery_time_slot" value="Giao gấp 90 phút"></div>
        <div class="fg"><label>Nội dung Dải Băng Rôn</label><input name="ribbon_text" value="Ban Giám Đốc & Tập Thể CBNV — Thành Kính Phân Ưu"></div>
        <div class="fg"><label>Phân bổ Shop Đối tác (Ưu tiên #1)</label>
          <select name="partner_id">
            ${sups.map(s => `<option value="${s.id}">#${s.priority_rank} ${CRM.esc(s.name)} (${CRM.esc(s.district)} • ${s.ranking_score}đ)</option>`).join('')}
          </select>
        </div>
        <div class="fg"><label>Trạng thái thanh toán</label>
          <select name="payment_status"><option value="unpaid">Chưa thanh toán (Chờ PayOS/CK)</option><option value="paid">Đã thanh toán đủ</option></select>
        </div>
        <div class="fg"><label>Xuất hóa đơn VAT?</label>
          <select name="is_vat_invoice"><option value="0">Không</option><option value="1">Có — Tạo đề nghị xuất VAT cho Kế toán</option></select>
        </div>
        <div class="fg"><label>Tên Công ty (nếu xuất VAT)</label><input name="vat_company_name" placeholder="Công ty TNHH..."></div>
        <div class="fg"><label>Mã số thuế (nếu xuất VAT)</label><input name="vat_tax_code" placeholder="031xxxxxxx"></div>
      </div>
      <div style="margin-top:16px;text-align:right;display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn" onclick="window.closeCrmModal()">Hủy</button>
        <button type="submit" class="btn btn-primary"><i class="fa-solid fa-check"></i> Lưu &amp; Điều Phối Đơn Hàng</button>
      </div>
    </form>
  `, '820px');
};

window.submitManualOrder = async function (e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const body = Object.fromEntries(fd.entries());
  body.is_vat_invoice = body.is_vat_invoice === '1';
  const r = await fetch('/api/crm/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(x => x.json());
  if (r.success) {
    CRM.toast('Đã tạo đơn hàng thủ công ' + r.order_code + ' thành công!');
    window.closeCrmModal();
    window.navigateCrm('orders');
  } else CRM.toast(r.error || 'Lỗi tạo đơn');
};

// =========================================================================
// DISPATCH & PRIORITY #1 -> #2 AUTO-FALLBACK MODAL (5 REASONS)
// =========================================================================
window.openDispatchFallbackModal = async function (orderCode, currentPartnerId) {
  if (!CRM.suppliers.length) {
    const sRes = await fetch('/api/crm/suppliers').then(r => r.json());
    CRM.suppliers = sRes.suppliers || [];
  }
  window.openCrmModal(`Điều Phối &amp; Chuyển NCC Dự Phòng — ${CRM.esc(orderCode)}`, `
    <div class="grid-2">
      <div class="card" style="margin:0;">
        <div class="card-title">1. Gán / Đổi Nhà cung cấp trực tiếp</div>
        <div class="fg" style="margin-bottom:10px;"><label>Chọn Shop Hoa Đối Tác (xếp theo Ranking)</label>
          <select id="dispAssignPid">
            ${CRM.suppliers.map(s => `<option value="${s.id}" ${Number(s.id)===Number(currentPartnerId)?'selected':''}>#${s.priority_rank} ${CRM.esc(s.name)} — ${CRM.esc(s.district)} (Ranking ${s.ranking_score}/100)</option>`).join('')}
          </select>
        </div>
        <button class="btn btn-primary" onclick="window.execDirectAssign('${CRM.esc(orderCode)}')"><i class="fa-solid fa-paper-plane"></i> Giao đơn cho NCC này</button>
      </div>

      <div class="card" style="margin:0;border-color:#FECACA;background:#FFFBFB;">
        <div class="card-title" style="color:#B91C1C;">2. NCC Ưu Tiên #1 Từ Chối → Đẩy Tự Động Sang NCC #2</div>
        <div class="fg" style="margin-bottom:10px;"><label>Chọn Lý do từ chối (1–5)</label>
          <select id="dispRejectReason">
            <option value="1">1. Quá tải đơn trong khung giờ</option>
            <option value="2">2. Hết nguyên liệu hoa tươi đúng mẫu</option>
            <option value="3">3. Khoảng cách quá xa điểm giao hàng</option>
            <option value="4">4. Ngoài khung giờ hoạt động của shop</option>
            <option value="5">5. Giá cốt / Yêu cầu thiết kế không phù hợp</option>
          </select>
        </div>
        <button class="btn btn-danger" onclick="window.execRejectFallback('${CRM.esc(orderCode)}', ${currentPartnerId || 1})"><i class="fa-solid fa-arrows-turn-right"></i> Ghi nhận từ chối &amp; Đẩy sang NCC #2</button>
      </div>
    </div>
  `, '780px');
};

window.execDirectAssign = async function (code) {
  const pid = Number(document.getElementById('dispAssignPid').value);
  await fetch(`/api/crm/orders/${encodeURIComponent(code)}/dispatch`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ partner_id: pid })
  });
  CRM.toast('Đã điều phối đơn ' + code + ' sang NCC mới!');
  window.closeCrmModal();
  window.navigateCrm(CRM.view);
};

window.execRejectFallback = async function (code, currentPid) {
  const reasonCode = document.getElementById('dispRejectReason').value;
  const r = await fetch(`/api/crm/orders/${encodeURIComponent(code)}/dispatch`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'reject_and_fallback', partner_id: currentPid, reason_code: reasonCode })
  }).then(x => x.json());
  CRM.toast(r.message || 'Đã chuyển sang NCC ưu tiên #2!');
  window.closeCrmModal();
  window.navigateCrm(CRM.view);
};

window.printSingleOrderSlip = async function (code) {
  const r = await fetch(`/api/crm/orders/${encodeURIComponent(code)}`).then(x => x.json());
  if (!r.success || !r.order) return CRM.toast('Không tải được phiếu đơn hàng để in.');
  const o = r.order;
  const items = r.items || [];
  const isWeb = !o.source || String(o.source).toLowerCase() === 'website';
  const originLabel = isWeb ? 'Đơn từ Website' : `Nhập thủ công (${o.source})`;
  const paid = o.payment_status === 'paid' ? o.total_amount : Number(o.paid_amount || 0);
  const remain = Math.max(0, Number(o.total_amount || 0) - paid);

  const w = window.open('', '_blank', 'width=840,height=920');
  if (!w) return CRM.toast('Trình duyệt đang chặn cửa sổ in popup, vui lòng cho phép popup.');
  w.document.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <title>Phiếu Đơn Hàng ${CRM.esc(o.order_code)} — Hoa Viếng Blackstones</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0F172A; font-size: 13px; line-height: 1.5; background: #fff; }
    .slip { max-width: 760px; margin: 0 auto; border: 1.5px solid #0F172A; padding: 20px 24px; border-radius: 6px; page-break-inside: avoid; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0F172A; padding-bottom: 10px; margin-bottom: 14px; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 14px; }
    .box { border: 1px solid #CBD5E1; border-radius: 6px; padding: 10px 12px; }
    .ribbon { background: #FEFCE8; border: 2px dashed #CA8A04; padding: 10px 14px; border-radius: 6px; margin-bottom: 14px; text-align: center; font-size: 15px; font-weight: 700; color: #713F12; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th, td { border: 1px solid #94A3B8; padding: 7px 9px; text-align: left; }
    th { background: #F1F5F9; }
    .signs { display: grid; grid-template-columns: repeat(3, 1fr); text-align: center; margin-top: 22px; font-size: 12.5px; }
  </style>
</head>
<body>
  <div class="slip">
    <div class="head">
      <div>
        <div style="font-size:17px;font-weight:800;">HOA VIẾNG BLACKSTONES</div>
        <div style="font-size:12px;">123 Nguyễn Văn Cừ, Quận 1, TP.HCM • Hotline 24/7: 0868 57 67 77</div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:16px;font-weight:800;">PHIẾU GIAO HOA #${CRM.esc(o.order_code)}</div>
        <div style="font-size:12px;">Nguồn: <strong>${CRM.esc(originLabel)}</strong> • Ngày: ${String(o.created_at || '').slice(0, 10)}</div>
      </div>
    </div>

    <div class="grid2">
      <div class="box">
        <div style="font-weight:800;margin-bottom:4px;">THÔNG TIN NGƯỜI ĐẶT</div>
        <div>Họ tên: <strong>${CRM.esc(o.customer_name)}</strong></div>
        <div>SĐT: <strong>${CRM.esc(o.customer_phone)}</strong></div>
        <div>Thanh toán: <strong>${o.payment_status === 'paid' ? 'Đã thanh toán đủ' : 'Còn phải thu ' + CRM.fmt(remain)}</strong></div>
      </div>
      <div class="box">
        <div style="font-weight:800;margin-bottom:4px;">THÔNG TIN GIAO HOA (SLA)</div>
        <div>Người nhận: <strong>${CRM.esc(o.recipient_name || o.customer_name)}</strong> (${CRM.esc(o.recipient_phone || o.customer_phone)})</div>
        <div>Địa chỉ: <strong>${CRM.esc(o.delivery_address)}</strong></div>
        <div>Hạn giao: <strong>${CRM.esc(o.delivery_date)} — ${CRM.esc(o.delivery_time_slot)}</strong></div>
      </div>
    </div>

    <div class="ribbon">
      NỘI DUNG DẢI BĂNG RÔN: "${CRM.esc(o.ribbon_text || (items[0] && items[0].ribbon_text) || 'Thành Kính Phân Ưu')}"
    </div>

    <table>
      <thead><tr><th style="width:40px;text-align:center;">STT</th><th>Tên mẫu hoa / Sản phẩm</th><th style="width:55px;text-align:center;">SL</th><th style="width:115px;text-align:right;">Đơn giá</th><th style="width:120px;text-align:right;">Thành tiền</th></tr></thead>
      <tbody>
        ${items.map((it, i) => `<tr>
          <td style="text-align:center;">${i+1}</td>
          <td><strong>${CRM.esc(it.product_name)}</strong></td>
          <td style="text-align:center;">${it.quantity}</td>
          <td style="text-align:right;">${CRM.fmt(it.product_price)}</td>
          <td style="text-align:right;">${CRM.fmt(Number(it.product_price) * Number(it.quantity))}</td>
        </tr>`).join('')}
        <tr><td colspan="4" style="text-align:right;font-weight:800;">Tổng cộng thanh toán:</td><td style="text-align:right;font-weight:800;">${CRM.fmt(o.total_amount)}</td></tr>
      </tbody>
    </table>

    <div style="font-size:12px;color:#334155;">
      <strong>Shop đối tác thực hiện:</strong> ${CRM.esc(o.partner_name || 'Chưa phân bổ')} &nbsp;|&nbsp;
      <strong>Shipper:</strong> ${CRM.esc(o.assigned_driver || '....................')} &nbsp;|&nbsp;
      <strong>Ghi chú:</strong> ${CRM.esc(o.delivery_notes || 'Chụp ảnh 2 chiều trước & sau khi giao')}
    </div>

    <div class="signs">
      <div><strong>Điều phối Blackstones</strong><br><span style="font-size:11px;color:#64748B;">(Ký, ghi rõ họ tên)</span></div>
      <div><strong>Shop / Shipper giao hoa</strong><br><span style="font-size:11px;color:#64748B;">(Đã kiểm tra hoa &amp; băng rôn)</span></div>
      <div><strong>Đại diện Gia quyến nhận</strong><br><span style="font-size:11px;color:#64748B;">(Ký xác nhận đủ &amp; đúng mẫu)</span></div>
    </div>
  </div>
</body>
</html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 250);
};

window.openOneClickZalo = function (phone, code, name) {
  const cleanPhone = String(phone || '0868576777').replace(/[^0-9]/g, '');
  const msg = `Dạ Hoa Viếng Blackstones kính chào ${name || 'Quý khách'}! Đơn hàng ${code} của Quý khách đã được duyệt QC hoa tươi 100% và đang chuẩn bị giao đến linh đường. Theo dõi đơn tại: ${window.location.origin}/tracking.html?code=${code}`;
  navigator.clipboard?.writeText(msg).catch(() => {});
  CRM.toast('Đã chép sẵn mẫu tin nhắn QC & mở Zalo cá nhân!');
  window.open(`https://zalo.me/${cleanPhone}`, '_blank');
};

document.addEventListener('DOMContentLoaded', () => {
  initRoleFromSession();
  document.querySelectorAll('#crmNav .nav-item').forEach(btn => {
    btn.addEventListener('click', () => window.navigateCrm(btn.dataset.view));
  });
  const spView = new URLSearchParams(window.location.search).get('view');
  const startView = spView || (CRM.role === 'supplier' ? 'supplier_portal' : (CRM.role === 'accountant' ? 'invoices' : 'dashboard'));
  window.navigateCrm(startView);
});
