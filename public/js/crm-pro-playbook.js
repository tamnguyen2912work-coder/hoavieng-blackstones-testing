// crm-pro-playbook.js - Sơ Đồ Tổ Chức, Ma Trận Phân Quyền, Quy Trình SOP, Roleplay Đào Tạo & Hướng Dẫn Sử Dụng
// Tự động phân quyền hiển thị: super_admin & crm_admin xem toàn bộ; các vai trò dưới (accountant, supplier, web_admin, editor) chỉ xem đúng phạm vi vị trí của mình.

window._playbookTab = 'org';
window._playbookHostId = 'crmViewport';

function getActivePlaybookRole() {
  if (window.CRM && window.CRM.role) return String(window.CRM.role).toLowerCase();
  try {
    const saved = JSON.parse(localStorage.getItem('bs_admin_session') || 'null');
    if (saved && saved.role) return String(saved.role).toLowerCase();
  } catch (e) {}
  return 'super_admin';
}

function isFullPlaybookRole(role) {
  return role === 'super_admin' || role === 'crm_admin';
}

function ensurePlaybookStyles() {
  if (document.getElementById('pb-shared-css')) return;
  const st = document.createElement('style');
  st.id = 'pb-shared-css';
  st.textContent = `
    .pb-root .card { background:#fff; border:1px solid #E2E8F0; border-radius:12px; box-shadow:0 2px 10px rgba(15,23,42,0.04); padding:16px; margin-bottom:16px; }
    .pb-root .card-title { font-size:14.5px; font-weight:800; color:#0F172A; margin-bottom:12px; display:flex; align-items:center; justify-content:space-between; gap:8px; }
    .pb-root .page-header { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom:14px; flex-wrap:wrap; }
    .pb-root .page-title { font-size:18px; font-weight:800; color:#0F172A; display:flex; align-items:center; gap:8px; }
    .pb-root .page-sub { font-size:12.5px; color:#64748B; margin-top:2px; }
    .pb-root .tab-bar { display:flex; gap:6px; overflow-x:auto; flex-wrap:wrap; }
    .pb-root .tab-btn { padding:8px 13px; border:1px solid #E2E8F0; background:#F8FAFC; border-radius:8px; font-weight:700; font-size:12.5px; color:#475569; cursor:pointer; white-space:nowrap; font-family:inherit; transition:all 0.15s; }
    .pb-root .tab-btn.active { background:#2563EB; color:#fff; border-color:#2563EB; }
    .pb-root .grid-2 { display:grid; grid-template-columns:repeat(2, 1fr); gap:14px; }
    .pb-root .tbl-wrap { overflow-x:auto; border:1px solid #E2E8F0; border-radius:10px; }
    .pb-root table { width:100%; border-collapse:collapse; font-size:12.5px; }
    .pb-root th { background:#F8FAFC; color:#475569; font-weight:700; text-align:left; padding:10px 12px; border-bottom:1px solid #E2E8F0; white-space:nowrap; }
    .pb-root td { padding:10px 12px; border-bottom:1px solid #F1F5F9; vertical-align:middle; line-height:1.5; }
    .pb-root .badge { display:inline-flex; align-items:center; gap:4px; padding:3px 8px; border-radius:99px; font-size:11px; font-weight:700; white-space:nowrap; }
    .pb-root .b-green { background:#DCFCE7; color:#15803D; }
    .pb-root .b-blue { background:#DBEAFE; color:#1D4ED8; }
    .pb-root .b-orange { background:#FFEDD5; color:#C2410C; }
    .pb-root .b-red { background:#FEE2E2; color:#B91C1C; }
    .pb-root .b-purple { background:#F3E8FF; color:#7E22CE; }
    .pb-root .b-gray { background:#F1F5F9; color:#475569; }
    .pb-root .btn { display:inline-flex; align-items:center; gap:6px; padding:8px 14px; border-radius:8px; border:1px solid #2563EB; background:#2563EB; color:#fff; font-size:12.5px; font-weight:700; cursor:pointer; font-family:inherit; }
    .pb-docs-layout { display:grid; grid-template-columns:270px minmax(0,1fr); gap:18px; align-items:start; }
    .pb-docs-toc { position:sticky; top:14px; background:#fff; border:1px solid #E2E8F0; border-radius:12px; padding:14px 12px; max-height:calc(100vh - 110px); overflow-y:auto; box-shadow:0 4px 14px rgba(15,23,42,0.04); }
    .pb-docs-search { width:100%; height:36px; border-radius:8px; border:1.5px solid #CBD5E1; padding:0 10px 0 32px; font-size:12.5px; font-family:inherit; outline:none; background:#F8FAFC; }
    .pb-docs-search:focus { border-color:#2563EB; background:#fff; }
    .pb-toc-link { display:flex; align-items:center; gap:8px; padding:8px 10px; border-radius:8px; text-decoration:none; color:#334155; font-size:12.5px; font-weight:600; cursor:pointer; border:none; background:transparent; width:100%; text-align:left; font-family:inherit; transition:all 0.15s; line-height:1.35; }
    .pb-toc-link:hover { background:#EFF6FF; color:#1D4ED8; }
    .pb-toc-link.active { background:#DBEAFE; color:#1E40AF; font-weight:800; border-left:3px solid #2563EB; }
    .pb-doc-card { background:#fff; border:1px solid #E2E8F0; border-radius:14px; padding:20px 22px; margin-bottom:16px; box-shadow:0 3px 12px rgba(15,23,42,0.03); scroll-margin-top:18px; }
    .pb-doc-h2 { font-size:16.5px; font-weight:800; color:#0F172A; margin:0 0 8px; display:flex; align-items:center; gap:9px; padding-bottom:10px; border-bottom:1px solid #F1F5F9; }
    .pb-doc-num { display:inline-flex; align-items:center; justify-content:center; width:26px; height:26px; border-radius:7px; color:#fff; font-size:12.5px; font-weight:800; flex-shrink:0; }
    .pb-doc-steps { list-style:none; padding:0; margin:12px 0; display:flex; flex-direction:column; gap:8px; }
    .pb-doc-steps li { display:flex; align-items:flex-start; gap:9px; font-size:13px; line-height:1.55; color:#1E293B; background:#F8FAFC; border:1px solid #E2E8F0; border-radius:9px; padding:9px 12px; }
    .pb-step-tag { background:#1E3A8A; color:#fff; font-size:10.5px; font-weight:800; padding:2px 7px; border-radius:5px; white-space:nowrap; flex-shrink:0; margin-top:2px; }
    .pb-doc-fig { margin:12px 0 4px; border-radius:11px; overflow:hidden; border:1.5px solid #E2E8F0; background:#F8FAFC; }
    .pb-doc-fig img { width:100%; height:auto; display:block; cursor:zoom-in; }
    .pb-doc-fig figcaption { padding:8px 12px; font-size:12px; color:#475569; font-weight:600; border-top:1px solid #E2E8F0; display:flex; align-items:center; justify-content:space-between; gap:8px; }
    .pb-lightbox { display:none; position:fixed; inset:0; z-index:999999; background:rgba(15,23,42,0.88); backdrop-filter:blur(4px); align-items:center; justify-content:center; padding:20px; cursor:zoom-out; }
    .pb-lightbox.open { display:flex; }
    .pb-lightbox img { max-width:94vw; max-height:92vh; border-radius:12px; box-shadow:0 20px 60px rgba(0,0,0,0.5); }
    @media (max-width: 960px) {
      .pb-root .grid-2 { grid-template-columns:1fr; }
      .pb-docs-layout { grid-template-columns:1fr; }
      .pb-docs-toc { position:static; max-height:260px; }
    }
  `;
  document.head.appendChild(st);
}

const ROLE_LABELS = {
  super_admin: 'Super Admin (Toàn hệ thống)',
  crm_admin: 'CRM Admin (Toàn hệ thống)',
  accountant: 'Kế Toán & Quyết Toán',
  supplier: 'Nhà Cung Cấp / Shop Hoa & Giao Vận',
  web_admin: 'Web-Admin & SEO',
  editor: 'Editor SEO & Nội Dung'
};

window.renderPlaybookInto = function (containerId) {
  ensurePlaybookStyles();
  window._playbookHostId = containerId || 'crmViewport';
  const tab = window._playbookTab || 'org';
  const role = getActivePlaybookRole();
  const isFull = isFullPlaybookRole(role);
  const vp = document.getElementById(window._playbookHostId);
  if (!vp) return;

  const titleTxt = isFull
    ? 'Sơ Đồ Phân Quyền, Playbook Vận Hành &amp; Tài Liệu Đào Tạo Nhân Sự'
    : `Phân Quyền &amp; Playbook Hướng Dẫn — Vị Trí: ${ROLE_LABELS[role] || role}`;
  const subTxt = isFull
    ? 'Hệ thống hóa cơ cấu nhân sự, quyền hạn từng vai trò, kịch bản Roleplay thực chiến &amp; hướng dẫn sử dụng chi tiết theo danh mục'
    : 'Tài liệu hướng dẫn công việc, quyền hạn, quy trình SOP và kịch bản xử lý dành riêng cho vị trí của bạn (ẩn dữ liệu phân quyền khác)';

  vp.innerHTML = `
    <div class="pb-root">
      <div class="page-header">
        <div>
          <div class="page-title"><i class="fa-solid fa-book-open-reader" style="color:#2563EB;"></i> ${titleTxt}</div>
          <div class="page-sub">${subTxt}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn" onclick="window.printPlaybookHandbook()"><i class="fa-solid fa-print"></i> In / Lưu PDF Tài Liệu ${isFull ? 'Đào Tạo' : 'Vị Trí Này'}</button>
        </div>
      </div>

      <div class="card" style="padding:10px 14px;">
        <div class="tab-bar">
          <button type="button" class="tab-btn ${tab==='org'?'active':''}" onclick="window._playbookTab='org';window.renderPlaybookInto('${window._playbookHostId}')"><i class="fa-solid fa-sitemap"></i> 1. ${isFull ? 'Sơ Đồ Nhân Sự &amp; Ma Trận Phân Quyền' : 'Vai Trò &amp; Quyền Hạn Của Bạn'}</button>
          <button type="button" class="tab-btn ${tab==='sop'?'active':''}" onclick="window._playbookTab='sop';window.renderPlaybookInto('${window._playbookHostId}')"><i class="fa-solid fa-route"></i> 2. Luồng Vận Hành Chuẩn (SOP)</button>
          <button type="button" class="tab-btn ${tab==='roleplay'?'active':''}" onclick="window._playbookTab='roleplay';window.renderPlaybookInto('${window._playbookHostId}')"><i class="fa-solid fa-masks-theater"></i> 3. Roleplay Đào Tạo Thực Chiến</button>
          <button type="button" class="tab-btn ${tab==='manual'?'active':''}" onclick="window._playbookTab='manual';window.renderPlaybookInto('${window._playbookHostId}')"><i class="fa-solid fa-list-check"></i> 4. Hướng Dẫn Sử Dụng Chi Tiết</button>
        </div>
      </div>

      <div id="playbookPrintArea">
        ${tab === 'org' ? renderPlaybookOrgTab(role) : tab === 'sop' ? renderPlaybookSopTab(role) : tab === 'roleplay' ? renderPlaybookRoleplayTab(role) : renderPlaybookManualTab(role)}
      </div>
    </div>
  `;
};

window.renderPlaybookView = async function () {
  window.renderPlaybookInto('crmViewport');
};

function renderPlaybookOrgTab(role) {
  const isFull = isFullPlaybookRole(role);
  const allRoles = [
    {
      key: 'super_admin', badge: 'TOÀN QUYỀN 2 CỔNG', cls: 'b-purple', icon: 'fa-crown', color: '#6D28D9',
      title: '1. Super Admin (Ban Giám Đốc / Chủ Doanh Nghiệp)',
      account: 'superadmin / Blackstones@2026 — Truy cập cả Web-Admin & CRM-Admin',
      mission: 'Giám sát tổng thể doanh thu, biên lợi nhuận P&L, hiệu suất nhà cung cấp, phân quyền nhân sự và phê duyệt chiến lược.',
      powers: ['Toàn quyền truy cập Web-Admin (Giao diện, SEO, Chatbot AI) và CRM-Admin (Kinh doanh, Điều phối, Kế toán)', 'Xem báo cáo AI Executive Insights & Nhật ký thao tác (Audit Trail)', 'Chuyển nhanh góc nhìn giữa Admin Tổng • Kế toán • Nhà cung cấp để kiểm tra vận hành', 'Cấp/thu hồi tài khoản và ma trận phân quyền nhân sự']
    },
    {
      key: 'crm_admin', badge: 'VẬN HÀNH & KINH DOANH', cls: 'b-blue', icon: 'fa-headset', color: '#2563EB',
      title: '2. CRM Admin (Điều Phối Viên / Sales & CSKH)',
      account: 'crmadmin / CrmAdmin@2026 — Cổng CRM (/admin.html)',
      mission: 'Tiếp nhận cuộc gọi/Zalo, tạo đơn 15 giây, điều phối Shop đối tác, duyệt ảnh QC 1-Phím, theo dõi giao hàng Google Map và chăm sóc khách hàng.',
      powers: ['Quản trị Đơn hàng, nhập đơn thủ công (tự tách tin Zalo), in phiếu giao hàng 1 trang', 'Điều phối đơn sang NCC ưu tiên #1, kích hoạt Fallback NCC #2 khi từ chối hoặc quá hạn 10 phút', 'Duyệt ảnh QC (Ảnh mẫu vs Ảnh thực tế + Dải băng rôn), dùng chế độ 1-Phím (A/R)', 'Quản lý Khách hàng, Leads, Ưu đãi, SMS/Zalo OA và tiếp nhận Khiếu nại']
    },
    {
      key: 'accountant', badge: 'TÀI CHÍNH & THUẾ', cls: 'b-green', icon: 'fa-calculator', color: '#047857',
      title: '3. Kế Toán & Quyết Toán (Accountant)',
      account: 'Cổng Kế toán & Quyết toán (/admin.html)',
      mission: 'Đối chiếu dòng tiền PayOS/Chuyển khoản, lập bản mẫu Hóa đơn VAT gửi khách kiểm tra, xuất file đẩy Cổng Thuế và quyết toán công nợ Shop đối tác.',
      powers: ['Xem Dashboard tài chính, Đơn hàng & PayOS, Bảng giá cốt NCC', 'Đối chiếu PayOS Live & xác nhận thu tiền đơn hàng', 'Xuất file Hóa đơn VAT mẫu (.HTML/PDF) gửi khách duyệt & Tải file CSV chuẩn Cổng Thuế', 'Theo dõi báo cáo Lãi/Lỗ (P&L), khấu trừ tiền phạt NCC, duyệt hoàn tiền & chốt quyết toán định kỳ', 'Khóa quyền chỉnh sửa điều phối giao vận, Marketing & cấu hình website']
    },
    {
      key: 'supplier', badge: 'SẢN XUẤT & GIAO VẬN', cls: 'b-orange', icon: 'fa-store', color: '#C2410C',
      title: '4. Nhà Cung Cấp / Shop Hoa & Shipper (Supplier)',
      account: 'Cổng Vận Hành Nhà Cung Cấp / Mini-Portal (/admin.html)',
      mission: 'Nhận đơn được phân bổ, cắm hoa đúng mẫu & dải băng rôn, chụp ảnh gửi duyệt QC, bàn giao Shipper và cập nhật hoàn thành.',
      powers: ['Chỉ nhìn thấy danh sách đơn hàng được phân bổ riêng cho Shop của mình (bảo mật khách hàng toàn hệ thống)', 'Bấm 1 chạm 5 bước tiến độ: Xác nhận → Đang cắm → Gửi ảnh QC → Giao Shipper → Hoàn thành', 'Từ chối đơn theo 5 lý do chuẩn (hệ thống tự động đẩy sang NCC ưu tiên #2)', 'Xem điểm Ranking, lịch sử chế tài/phạt, công nợ chờ quyết toán & bản đồ điểm giao']
    },
    {
      key: 'web_admin', badge: 'NỘI DUNG & WEBSITE', cls: 'b-gray', icon: 'fa-brands fa-wordpress', color: '#334155',
      title: '5. Web-Admin & Editor SEO',
      account: 'Cổng Quản Trị Website (/web-admin.html)',
      mission: 'Quản trị giao diện trực quan (UX Builder), cập nhật 40+ mẫu hoa, bài viết chuẩn SEO Rank Math, kịch bản Chatbot AI 2 Cấp và đo lường GA4/GSC.',
      powers: ['Chỉnh sửa bố cục trang chủ trực quan kéo-thả (UX Builder), Menu, Flatsome Options', 'Thêm/sửa sản phẩm, bật Sale/Bestseller, viết bài SEO & duyệt bình luận khách hàng', 'Đào tạo Chatbot AI 2 Cấp (Kịch bản Cấp 1 + Cơ sở tri thức Cấp 2)', 'Không can thiệp dữ liệu tài chính, công nợ NCC hay xuất hóa đơn VAT']
    }
  ];

  const matchKey = role === 'editor' ? 'web_admin' : role;
  const visibleRoles = isFull ? allRoles : allRoles.filter(r => r.key === matchKey);

  const matrix = [
    ['Bàn làm việc (Dashboard & AI Insights)', '✅ Toàn quyền', '✅ Toàn quyền', '✅ Tài chính', '🔒 Khóa', '🔒 Khóa'],
    ['Đơn hàng, Nhập thủ công & In phiếu', '✅ Toàn quyền', '✅ Toàn quyền', '👁️ Xem & PayOS', '🔒 Khóa', '🔒 Khóa'],
    ['Điều phối NCC, Kanban & Duyệt QC 1-Phím', '✅ Toàn quyền', '✅ Toàn quyền', '🔒 Khóa', '🔒 Khóa', '🔒 Khóa'],
    ['Cổng Nhà Cung Cấp (5 bước & Fallback)', '✅ Xem tất cả', '✅ Giám sát', '🔒 Khóa', '✅ Shop mình', '🔒 Khóa'],
    ['Bản đồ Giao hàng (Google Maps)', '✅ Toàn quyền', '✅ Toàn quyền', '🔒 Khóa', '✅ Đơn mình', '🔒 Khóa'],
    ['Khách hàng CRM, Leads & Ưu đãi', '✅ Toàn quyền', '✅ Toàn quyền', '🔒 Khóa', '🔒 Khóa', '🔒 Khóa'],
    ['Hóa đơn VAT mẫu & Tải file Cổng Thuế', '✅ Toàn quyền', '👁️ Tạo đề nghị', '✅ Toàn quyền', '🔒 Khóa', '🔒 Khóa'],
    ['Đối chiếu PayOS, P&L & Quyết toán NCC', '✅ Toàn quyền', '👁️ Xem', '✅ Toàn quyền', '👁️ Công nợ mình', '🔒 Khóa'],
    ['Khiếu nại, Đền bù & Chế tài phạt', '✅ Toàn quyền', '✅ Tiếp nhận', '✅ Duyệt hoàn/phạt', '👁️ Liên quan', '🔒 Khóa'],
    ['Web-Admin (UX Builder, SEO, Chatbot AI)', '✅ Toàn quyền', '🔒 Khóa', '🔒 Khóa', '🔒 Khóa', '✅ Toàn quyền']
  ];

  const colIndexMap = { accountant: 3, supplier: 4, web_admin: 5, editor: 5 };
  const myColIdx = colIndexMap[role];

  return `
    ${isFull ? `
      <div class="card">
        <div class="card-title"><span>Sơ Đồ Cơ Cấu Nhân Sự &amp; Luồng Phối Hợp</span><span class="badge b-purple">5 Vai Trò Chuẩn</span></div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:12px;padding:10px 0;">
          <div style="background:linear-gradient(135deg,#4F46E5,#7C3AED);color:#fff;padding:12px 24px;border-radius:12px;text-align:center;min-width:280px;box-shadow:0 6px 16px rgba(79,70,229,0.22);">
            <div style="font-weight:800;font-size:14px;"><i class="fa-solid fa-crown"></i> SUPER ADMIN (BAN GIÁM ĐỐC)</div>
            <div style="font-size:11.5px;opacity:0.9;">Giám sát 2 cổng Web-Admin &amp; CRM-Admin • P&amp;L • Phân quyền</div>
          </div>
          <div style="width:2px;height:18px;background:#CBD5E1;"></div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;width:100%;">
            <div style="background:#EFF6FF;border:1.5px solid #93C5FD;border-radius:10px;padding:12px;text-align:center;">
              <div style="font-weight:800;color:#1D4ED8;font-size:13px;"><i class="fa-solid fa-headset"></i> CRM Admin / Điều Phối</div>
              <div style="font-size:11.5px;color:#475569;margin-top:4px;">Nhận đơn • Điều phối • Duyệt QC • CSKH</div>
            </div>
            <div style="background:#ECFDF5;border:1.5px solid #6EE7B7;border-radius:10px;padding:12px;text-align:center;">
              <div style="font-weight:800;color:#047857;font-size:13px;"><i class="fa-solid fa-calculator"></i> Kế Toán &amp; Thuế</div>
              <div style="font-size:11.5px;color:#475569;margin-top:4px;">PayOS • Hóa đơn VAT • P&amp;L • Quyết toán</div>
            </div>
            <div style="background:#FFF7ED;border:1.5px solid #FDBA74;border-radius:10px;padding:12px;text-align:center;">
              <div style="font-weight:800;color:#C2410C;font-size:13px;"><i class="fa-solid fa-store"></i> Nhà Cung Cấp &amp; Shipper</div>
              <div style="font-size:11.5px;color:#475569;margin-top:4px;">Cắm hoa • Chụp QC • Giao hàng • Fallback</div>
            </div>
            <div style="background:#F8FAFC;border:1.5px solid #CBD5E1;border-radius:10px;padding:12px;text-align:center;">
              <div style="font-weight:800;color:#334155;font-size:13px;"><i class="fa-brands fa-wordpress"></i> Web-Admin &amp; SEO</div>
              <div style="font-size:11.5px;color:#475569;margin-top:4px;">UX Builder • 40 SKU • Blog SEO • Chatbot AI</div>
            </div>
          </div>
        </div>
      </div>
    ` : ''}

    <div class="${isFull ? 'grid-2' : ''}">
      ${visibleRoles.map(r => `
        <div class="card" style="margin-bottom:${isFull ? '0' : '16px'};">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
            <div style="font-weight:800;font-size:14.5px;color:${r.color};"><i class="fa-solid ${r.icon}"></i> ${r.title}</div>
            <span class="badge ${r.cls}">${r.badge}</span>
          </div>
          <div style="font-size:12px;background:#F8FAFC;padding:6px 10px;border-radius:6px;margin-bottom:8px;color:#334155;"><strong>Phạm vi cổng truy cập:</strong> ${r.account}</div>
          <div style="font-size:12.5px;color:#475569;margin-bottom:8px;"><strong>Chức năng &amp; nhiệm vụ chính:</strong> ${r.mission}</div>
          <ul style="padding-left:18px;font-size:12.5px;color:#334155;line-height:1.7;">
            ${r.powers.map(p => `<li>${p}</li>`).join('')}
          </ul>
        </div>
      `).join('')}
    </div>

    <div class="card" style="margin-top:16px;">
      <div class="card-title"><span>${isFull ? 'Ma Trận Quyền Hạn Chi Tiết Theo Phân Hệ' : 'Phạm Vi Quyền Hạn Của Vị Trí ' + (ROLE_LABELS[role] || role)}</span><span class="badge b-blue">RBAC chuẩn</span></div>
      <div class="tbl-wrap">
        <table>
          <thead>
            ${isFull
              ? '<tr><th>Phân Hệ / Tính Năng</th><th>Super Admin</th><th>CRM Điều Phối</th><th>Kế Toán</th><th>Nhà Cung Cấp</th><th>Web-Admin / SEO</th></tr>'
              : `<tr><th>Phân Hệ / Tính Năng</th><th>Quyền Hạn Của Bạn (${ROLE_LABELS[role] || role})</th></tr>`}
          </thead>
          <tbody>
            ${isFull
              ? matrix.map(row => `<tr><td><strong>${row[0]}</strong></td>${row.slice(1).map(c => `<td>${c}</td>`).join('')}</tr>`).join('')
              : matrix.filter(row => !row[myColIdx].includes('Khóa')).map(row => `<tr><td><strong>${row[0]}</strong></td><td>${row[myColIdx]}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderPlaybookSopTab(role) {
  const isFull = isFullPlaybookRole(role);
  const flows = [
    {
      roles: ['super_admin', 'crm_admin'],
      title: 'LUỒNG 1: ĐƠN HÀNG TỪ WEBSITE (TỰ ĐỘNG HÓA TỪ ĐẦU ĐẾN CUỐI)',
      color: '#2563EB',
      steps: [
        'Khách chọn mẫu hoa trên Website → Nhập thông tin giao hàng, câu dải băng rôn & tích xuất VAT (nếu cần).',
        'Khách quét mã VietQR qua cổng PayOS → Hệ thống tự nhận Webhook xác nhận PAID trong 3–5 giây và chuyển trạng thái Đã xác nhận.',
        'Đơn xuất hiện trong CRM với nhãn xanh [Đơn từ Website] → Điều phối kiểm tra và giao cho Shop NCC gần Nhà tang lễ nhất.',
        'NCC nhận đơn trên Cổng NCC → Bấm Xác nhận → Đang cắm → Chụp ảnh hoa & băng rôn gửi lên QC Gallery Grid.',
        'Điều phối mở Chế độ Duyệt QC 1-Phím (bấm A) → Gửi ảnh qua Zalo cho khách duyệt 2 chiều → Chuyển Shipper giao.',
        'Shipper giao tới linh đường, chụp ảnh hoàn tất → Đơn chuyển Hoàn thành → Tự động cộng doanh thu & công nợ NCC.'
      ]
    },
    {
      roles: ['super_admin', 'crm_admin'],
      title: 'LUỒNG 2: ĐƠN NHẬP THỦ CÔNG TỪ HOTLINE / ZALO (QUY TRÌNH 15 GIÂY)',
      color: '#EA580C',
      steps: [
        'Nhân sự nghe điện thoại hoặc nhận tin nhắn Zalo khách gửi → Bấm [+ Tạo đơn thủ công] trên thanh đầu trang CRM.',
        'Dán nguyên đoạn tin nhắn khách vào khung [Tiếp Nhận Cuộc Gọi / Dán Tin Nhắn Zalo] → Bấm [Tự Tách Dữ Liệu & Chọn NCC Gần Nhất].',
        'Kiểm tra nhanh SĐT, Nhà tang lễ, Dải băng rôn, MST xuất VAT → Bấm Lưu. Đơn mang nhãn cam [Nhập thủ công (Hotline/Zalo)].',
        'Bấm [1-Chạm Zalo] để gửi thông tin xác nhận đơn & số tài khoản / PayOS cho khách. Bấm [In 1 phiếu giao hàng] nếu cần bản giấy.'
      ]
    },
    {
      roles: ['super_admin', 'crm_admin', 'supplier'],
      title: 'LUỒNG 3: QUY TRÌNH NHÀ CUNG CẤP THỰC HIỆN ĐƠN & TỪ CHỐI FALLBACK (NCC #1 → NCC #2)',
      color: '#DC2626',
      steps: [
        'Khi có đơn mới được phân bổ, NCC kiểm tra mẫu hoa, dải băng rôn & hạn giao trong vòng 10 phút → Bấm [1. Xác nhận] hoặc [Từ chối] chọn đúng 1 trong 5 lý do chuẩn (Quá tải / Hết hoa / Quá xa / Ngoài giờ / Giá cốt).',
        'Nếu quá 10 phút NCC chưa bấm xác nhận, hệ thống Auto-Escalation sẽ tự động đẩy đơn sang NCC dự phòng để đảm bảo không trễ giờ khâm liệm.',
        'Sau khi xác nhận: Bấm [2. Đang cắm] → Cắm xong chụp ảnh rõ hoa & dải băng rôn bấm [3. Gửi ảnh QC] → Chờ Điều phối duyệt.',
        'Khi QC đã duyệt: Bàn giao tài xế bấm [4. Giao Shipper] (ghi tên shipper) → Giao tại linh đường xong bấm [5. Hoàn thành].'
      ]
    },
    {
      roles: ['super_admin', 'crm_admin', 'accountant'],
      title: 'LUỒNG 4: QUY TRÌNH KẾ TOÁN, XUẤT HÓA ĐƠN VAT & QUYẾT TOÁN NCC',
      color: '#047857',
      steps: [
        'Kế toán vào [Đối chiếu PayOS & P&L] → Bấm [Đồng bộ PayOS Live] hoặc nhập Mã GD PayOS để khớp 100% tiền về tài khoản.',
        'Vào [Hóa đơn VAT & Quyết toán] → Chọn đề nghị xuất HĐ → Bấm [Xem & Xuất File Hóa Đơn Mẫu] gửi file .HTML/PDF cho khách check MST & địa chỉ.',
        'Sau khi khách chốt đúng → Bấm [Tải File Đơn/HĐ Xuất Thủ Công Cổng Thuế (.CSV)] để đẩy lên Cổng Thuế Điện Tử.',
        'Nhập Số hóa đơn & Mã tra cứu từ Cổng Thuế vào hệ thống để chuyển trạng thái [Đã phát hành].',
        'Cuối tuần/tháng: Kiểm tra mục [Quyết Toán Công Nợ Shop Đối Tác] (đã tự trừ tiền phạt chế tài) → Bấm [Chốt chi] & xuất Excel lưu sổ.'
      ]
    },
    {
      roles: ['web_admin', 'editor'],
      title: 'LUỒNG QUẢN TRỊ WEBSITE, SẢN PHẨM, SEO & CHATBOT AI',
      color: '#334155',
      steps: [
        'Cập nhật giao diện trang chủ trực quan bằng [UX Builder (Kéo thả)] hoặc cấu hình màu/logo/hotline tại [Flatsome Options].',
        'Thêm/sửa sản phẩm 40 SKU, bật trạng thái Đang Sale / Đặt nhiều nhất tại [Sản phẩm & Danh mục].',
        'Viết bài cẩm nang chuẩn SEO với chấm điểm Rank Math & SERP Preview tại [Bài viết], kiểm duyệt bình luận khách tại [Bình luận].',
        'Bổ sung kịch bản Cấp 1 & cơ sở tri thức Cấp 2 tại [Chatbot AI (2 Cấp)] để trợ lý tự động tư vấn chính xác ngoài trang chủ.'
      ]
    }
  ];

  const visible = isFull ? flows.filter(f => f.roles.includes('super_admin')) : flows.filter(f => f.roles.includes(role));
  return `
    <div style="display:grid;gap:14px;">
      ${visible.map(f => `
        <div class="card" style="margin-bottom:0;border-left:4px solid ${f.color};">
          <div style="font-weight:800;font-size:14px;color:${f.color};margin-bottom:10px;">${f.title}</div>
          <ol style="padding-left:20px;font-size:13px;line-height:1.75;color:#1E293B;">
            ${f.steps.map(s => `<li>${s}</li>`).join('')}
          </ol>
        </div>
      `).join('')}
    </div>
  `;
}

function renderPlaybookRoleplayTab(role) {
  const isFull = isFullPlaybookRole(role);
  const plays = [
    {
      roles: ['super_admin', 'crm_admin'],
      role: 'Roleplay 1 • Điều Phối & CSKH', badge: 'b-blue',
      scenario: 'Khách doanh nghiệp gọi gấp lúc 11:30 trưa: "Anh cần gấp 1 kệ hoa 2 tầng lan trắng giao Chùa Vĩnh Nghiêm trước 13:30, ghi băng rôn Công Ty CP Nam Á Thành Kính Phân Ưu, xuất hóa đơn VAT MST 0316891234."',
      actions: [
        'Bước 1: Mở [+ Tạo đơn thủ công] → Dán nhanh thông tin vào ô Tự tách Zalo → Hệ thống tự chọn Shop Q.3 (cách Chùa Vĩnh Nghiêm 5 phút) & bật xuất VAT.',
        'Bước 2: Bấm Lưu đơn → Bấm nút [1-Chạm Zalo] gửi xác nhận + thông tin thanh toán cho anh khách.',
        'Bước 3: Sau 40 phút Shop Q.3 gửi ảnh lên [Điều phối & QC Grid] → Bấm [Duyệt QC 1-Phím] kiểm tra kỹ chữ "Công Ty CP Nam Á" → Bấm phím A để duyệt giao.'
      ],
      script: '"Dạ Blackstones đã tiếp nhận đơn kệ hoa 2 tầng giao Chùa Vĩnh Nghiêm trước 13h30 cho Công Ty CP Nam Á ạ. Xưởng Q.3 đang cắm ngay, khoảng 40 phút nữa em gửi ảnh hoa kèm dải băng rôn qua Zalo để anh duyệt trước khi xuất xưởng, hóa đơn VAT em gửi bản mẫu anh kiểm tra trong hôm nay ạ."'
    },
    {
      roles: ['super_admin', 'crm_admin'],
      role: 'Roleplay 2 • Xử Lý Sự Cố & Fallback', badge: 'b-red',
      scenario: 'Shop ưu tiên #1 báo hết hoa lan trắng (Lý do #2) khi chỉ còn 75 phút tới giờ viếng — hoặc ảnh QC gửi lên bị in sai chính tả tên công ty trên dải băng rôn.',
      actions: [
        'Tình huống hết hoa: Mở nút [Điều phối / Chuyển NCC #2] trên dòng đơn → Chọn lý do "2. Hết nguyên liệu hoa" → Bấm [Đẩy sang NCC #2]. Hệ thống lập tức giao Xưởng Gò Vấp / Showroom Q.1.',
        'Tình huống sai băng rôn: Trên [QC Gallery Grid] bấm nút đỏ [Bắt Sửa (Lỗi Hoa/Băng Rôn)] → Nhập rõ chữ cần sửa → Nếu shop làm trễ SLA, tạo phiếu tại [Khiếu nại & Đền bù] để áp chế tài phạt tự động trừ vào công nợ shop.'
      ],
      script: '"Dạ em đã kiểm tra ảnh thực tế trước khi giao và phát hiện dải băng rôn in thiếu chữ, em đã yêu cầu xưởng in lại ngay trong 10 phút để đảm bảo trang trọng tuyệt đối cho quý công ty ạ."'
    },
    {
      roles: ['super_admin', 'crm_admin', 'accountant'],
      role: 'Roleplay 3 • Kế Toán & Quyết Toán', badge: 'b-green',
      scenario: 'Cuối ngày có 12 đơn đã chuyển khoản PayOS, 5 doanh nghiệp yêu cầu xuất hóa đơn VAT và 1 khách được duyệt hoàn 150.000đ phí ship do giao trễ.',
      actions: [
        'Bước 1: Vào [Đơn hàng & PayOS] → Tích chọn các đơn cần đối chiếu → Bấm [Đối chiếu PayOS hàng loạt] trên thanh Bulk Actions.',
        'Bước 2: Vào [Hóa đơn VAT & Quyết toán] → Mở từng hồ sơ bấm [Xem & Xuất File Hóa Đơn Mẫu] gửi khách xác nhận → Tải file [.CSV Cổng Thuế] (hoặc chọn nhiều đơn xuất CSV hàng loạt) để đẩy lên Cổng Thuế Điện Tử.',
        'Bước 3: Vào [Đối chiếu PayOS & P&L] kiểm tra Lợi nhuận ròng sau khi trừ khoản hoàn 150k & cộng khoản phạt NCC → Chốt quyết toán & bấm [Đồng bộ Google Sheets].'
      ],
      script: '"Dạ phòng Kế toán Blackstones gửi anh/chị bản mẫu Hóa đơn VAT để kiểm tra lại MST và địa chỉ công ty. Anh/chị xác nhận giúp em để bên em phát hành chính thức lên Cổng Thuế ngay ạ."'
    },
    {
      roles: ['super_admin', 'crm_admin', 'supplier'],
      role: 'Roleplay 4 • Nhà Cung Cấp / Giao Vận', badge: 'b-orange',
      scenario: 'Chủ Shop hoa đối tác nhận link Cổng NCC trên điện thoại khi có đơn mới từ Điều phối Blackstones.',
      actions: [
        'Bước 1: Mở link Cổng NCC → Kiểm tra mẫu hoa, dải băng rôn & giờ giao → Trong vòng 10 phút bấm [1. Xác nhận] (nếu không làm được bấm [Từ chối] chọn đúng lý do để không bị phạt).',
        'Bước 2: Khi bắt đầu cắm bấm [2. Đang cắm] → Cắm xong chụp ảnh rõ mặt hoa & chữ băng rôn bấm [3. Gửi ảnh QC].',
        'Bước 3: Khi Điều phối duyệt QC → Bàn giao shipper bấm [4. Giao Shipper] (nhập tên tài xế) → Giao tại linh đường xong bấm [5. Hoàn thành].'
      ],
      script: '"Shop đã xác nhận đơn trên hệ thống, đang lên khung lan trắng và sẽ tải ảnh QC trước 12h15 để Điều phối duyệt cho xe đi giao đúng giờ."'
    },
    {
      roles: ['web_admin', 'editor'],
      role: 'Roleplay • Web-Admin & Editor SEO', badge: 'b-gray',
      scenario: 'Cần đăng 1 bài cẩm nang hoa viếng mới đạt chuẩn SEO trên 85 điểm, bật ưu đãi Sale cho 3 mẫu Lan Hồ Điệp và bổ sung 1 kịch bản hỏi giá vào Chatbot AI.',
      actions: [
        'Bước 1: Vào [Bài viết → Thêm Bài Viết], nhập Focus Keyword và tối ưu Meta Title/Description cho đến khi điểm Rank Math chuyển xanh (≥ 80/100).',
        'Bước 2: Vào [Sản phẩm & Danh mục] → Bật nút [Đang Sale] trực tiếp trên 3 mẫu Lan Hồ Điệp.',
        'Bước 3: Vào [Chatbot AI (2 Cấp)] → Thêm kịch bản từ khóa mới & test thử ngay ở khung Live Tester.'
      ],
      script: '"Đã xuất bản bài viết SEO đạt 88/100 điểm Rank Math, cập nhật nhãn Sale trên trang chủ và đồng bộ kịch bản Chatbot mới."'
    }
  ];

  const visible = isFull ? plays.filter(p => p.roles.includes('super_admin')) : plays.filter(p => p.roles.includes(role));
  return `
    <div style="display:grid;gap:14px;">
      ${visible.map(p => `
        <div class="card" style="margin-bottom:0;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <strong style="font-size:14.5px;color:#0F172A;">${p.role}</strong>
            <span class="badge ${p.badge}">Kịch bản Roleplay</span>
          </div>
          <div style="background:#F8FAFC;border:1px solid #E2E8F0;padding:10px 12px;border-radius:8px;margin-bottom:10px;font-size:12.5px;">
            <strong>Tình huống thực tế:</strong> ${p.scenario}
          </div>
          <div style="font-size:12.5px;margin-bottom:10px;">
            <strong>Thao tác chuẩn trên hệ thống:</strong>
            <ul style="padding-left:18px;margin-top:4px;line-height:1.65;">${p.actions.map(a => `<li>${a}</li>`).join('')}</ul>
          </div>
          <div style="background:#FEFCE8;border-left:3px solid #EAB308;padding:9px 12px;border-radius:6px;font-size:12.5px;color:#713F12;">
            <strong>Câu thoại mẫu chuẩn mực:</strong> <em>${p.script}</em>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function renderPlaybookManualTab(role) {
  const isFull = isFullPlaybookRole(role);
  const docs = [
    {
      id: 'pb-doc-1',
      roles: ['super_admin', 'crm_admin', 'accountant'],
      num: '1',
      title: 'Dashboard KPI, Biểu Đồ Doanh Thu & Hàng Chờ',
      icon: 'fa-chart-line',
      color: '#2563EB',
      lead: 'Trung tâm theo dõi tình hình kinh doanh thời gian thực dành cho Ban Giám Đốc, Điều phối và Kế toán.',
      steps: [
        'Xem 4 thẻ KPI tổng quan: Số lượng đơn hàng, Giá trị đơn hàng, Thực thu (PayOS/CK) và Công nợ còn phải thu.',
        'Dùng bộ lọc đa chiều (Hôm nay / 7 ngày / Tháng / Quý / Tùy chọn ngày) để cập nhật biểu đồ doanh thu & cơ cấu nguồn đơn tức thì.',
        'Xử lý nhanh các nút cảnh báo đầu trang: Đơn chưa gán NCC, Ảnh chờ duyệt QC, Đối chiếu PayOS và Chờ xuất hóa đơn VAT.'
      ],
      img: '/uploads/guide/guide_07_crm_admin.png',
      caption: 'Hình 1: Dashboard CRM Admin với 4 thẻ KPI tài chính, biểu đồ doanh thu và hàng chờ điều phối'
    },
    {
      id: 'pb-doc-2',
      roles: ['super_admin', 'crm_admin'],
      num: '2',
      title: 'Quản Lý Đơn Hàng, Điều Phối NCC & Duyệt Ảnh QC',
      icon: 'fa-diagram-project',
      color: '#4F46E5',
      lead: 'Quy trình tiếp nhận đơn từ Website / nhập thủ công, gán Xưởng đối tác, duyệt ảnh QC thành phẩm và in phiếu giao hàng.',
      steps: [
        'Vào mục [Đơn hàng & Điều phối]: Phân biệt rõ nhãn [Đơn từ Website] và [Nhập thủ công]; bấm [+ Tạo đơn thủ công] hỗ trợ dán tin nhắn Zalo tách tự động.',
        'Mở chi tiết đơn để gán Xưởng NCC gần Nhà tang lễ nhất, gán Shipper và bấm [In 1 phiếu giao hàng] chuẩn A4.',
        'Tại [QC Gallery Grid]: So sánh Ảnh mẫu web vs Ảnh thực tế shop cắm + kiểm tra nội dung Dải băng rôn. Bấm [Duyệt QC] để mở khóa giao hàng.'
      ]
    },
    {
      id: 'pb-doc-3',
      roles: ['super_admin', 'crm_admin', 'supplier'],
      num: '3',
      title: 'Cổng Nhà Cung Cấp, Ranking & Bản Đồ Giao Hoa',
      icon: 'fa-store',
      color: '#EA580C',
      lead: 'Hướng dẫn thao tác 5 bước cho Xưởng hoa đối tác & kiểm soát chất lượng SLA giao nhận.',
      steps: [
        'Cập nhật tuần tự 5 chặng tiến độ: 1. Xác nhận nhận đơn → 2. Đang cắm hoa → 3. Tải ảnh QC duyệt → 4. Bàn giao Shipper → 5. Hoàn tất.',
        'Nếu quá tải không nhận được đơn: Bấm [Từ chối (→ NCC #2)] và chọn lý do chuẩn để hệ thống lập tức chuyển đơn cho đối tác dự phòng.',
        'Theo dõi điểm Ranking (/100), tỷ lệ đúng giờ, công nợ chờ quyết toán và mở Google Maps chỉ đường tới Nhà tang lễ.'
      ]
    },
    {
      id: 'pb-doc-4',
      roles: ['super_admin', 'crm_admin', 'accountant'],
      num: '4',
      title: 'Thanh Toán PayOS Live (App Ngân Hàng / MoMo / ZaloPay) & Kế Toán VAT',
      icon: 'fa-qrcode',
      color: '#047857',
      lead: 'Cách khách hàng thanh toán 1 chạm qua App Ngân hàng / MoMo / ZaloPay và cách Kế toán đối chiếu PayOS, xuất VAT.',
      steps: [
        'Khách chọn 1 trong 3 nút trên cổng thanh toán: App Ngân Hàng (chọn nhanh 8 ngân hàng lớn) | Ví MoMo | Ví ZaloPay — tự động mở app với STK, số tiền và nội dung điền sẵn, hoặc bấm [Lưu Mã QR Về Máy].',
        'Khi tiền vào tài khoản, PayOS Webhook tự khớp lệnh sang [Đã thu đủ] và đếm ngược 5 giây chuyển khách sang trang theo dõi đơn.',
        'Trong CRM Kế toán: Bấm [Đối chiếu PayOS] để kiểm tra trạng thái PAID, tải file CSV 16 cột Cổng Thuế và xem báo cáo Lợi nhuận ròng P&L.'
      ],
      img: '/uploads/guide/guide_04_payos_checkout.png',
      caption: 'Hình 2: Cổng thanh toán PayOS với 3 nút App Ngân Hàng / Ví MoMo / Ví ZaloPay và nút Lưu mã QR'
    },
    {
      id: 'pb-doc-5',
      roles: ['super_admin', 'crm_admin'],
      num: '5',
      title: 'Tra Cứu Tiến Độ Đơn Hàng & Xác Nhận Bàn Giao 2 Chiều',
      icon: 'fa-truck-fast',
      color: '#0284C7',
      lead: 'Cơ chế minh bạch 5 chặng giúp khách hàng giám sát đơn và xác nhận nhận hoa để mở khóa giải ngân NCC.',
      steps: [
        'Mỗi đơn hàng có đường dẫn theo dõi riêng (/tracking.html?code=MÃ_ĐƠN) gửi kèm trong tin nhắn xác nhận Zalo OA.',
        'Khách hàng xem tiến độ 5 bước, ảnh QC tại xưởng và ảnh bàn giao tận lễ viếng.',
        'Khi khách bấm [Xác Nhận Đã Nhận Hoa], hệ thống cập nhật trạng thái hoàn tất 2 chiều và tự mở form đánh giá dịch vụ.'
      ],
      img: '/uploads/guide/guide_05_tracking.png',
      caption: 'Hình 3: Màn hình tra cứu đơn hàng 5 chặng và nút Xác Nhận Đã Nhận Hoa 2 chiều'
    },
    {
      id: 'pb-doc-6',
      roles: ['super_admin', 'crm_admin'],
      num: '6',
      title: 'Quản Trị Khách Hàng, Tài Khoản SĐT + PIN 6 Số & Lưu VAT HR',
      icon: 'fa-user-shield',
      color: '#7C3AED',
      lead: 'Quản lý danh sách khách hàng nâng cao (tìm kiếm, sắp xếp 6 chế độ) và cơ chế tự tạo tài khoản cho khách doanh nghiệp HR.',
      steps: [
        'Khách từng đặt hoa được tự động tạo tài khoản theo SĐT (lần đầu đăng nhập nhận OTP 6 số và đặt mật khẩu 6 số). Khách mới chưa đăng ký sẽ có nút [Đăng ký tài khoản mới].',
        'Khách HR doanh nghiệp lưu sẵn Tên công ty, MST, Địa chỉ, Email VAT trong tài khoản để tự động điền cho mọi lần đặt sau.',
        'Trong CRM tab [Khách hàng & Leads]: Tìm nhanh theo Tên/SĐT và sắp xếp theo 6 chế độ (Chi tiêu cao→thấp, thấp→cao, A→Z, Z→A, Mới→Cũ, Cũ→Mới).'
      ],
      img: '/uploads/guide/guide_06_customer_auth.png',
      caption: 'Hình 4: Popup đăng nhập / đăng ký tài khoản khách hàng bằng SĐT & mật khẩu 6 chữ số'
    },
    {
      id: 'pb-doc-7',
      roles: ['super_admin', 'crm_admin', 'web_admin', 'editor'],
      num: '7',
      title: 'Danh Mục Trang Chủ & Studio Hoa Theo Yêu Cầu (AI Tạo Ảnh)',
      icon: 'fa-wand-magic-sparkles',
      color: '#84384B',
      lead: 'Cách tiếp nhận và báo giá các đơn thiết kế độc bản từ trang Hoa Theo Yêu Cầu (/hoa-theo-yeu-cau.html).',
      steps: [
        'Trên trang chủ, danh mục thứ 7 [HOA THEO YÊU CẦU (AI • Giá: Liên hệ)] dẫn vào Studio thiết kế riêng.',
        'Khách có thể chọn tiêu chí (bố cục, phong cách, tone màu, loại hoa, tôn giáo) để AI dựng ảnh mẫu trực tiếp, hoặc tải lên ảnh mẫu có sẵn.',
        'Khi khách bấm gửi báo giá, yêu cầu lập tức đổ về tab [Khách hàng & Leads] với nguồn [Hoa Theo Yêu Cầu] kèm đầy đủ thông số để Sale gọi chốt trong 5 phút.'
      ],
      img: '/uploads/guide/guide_01_home_categories.png',
      caption: 'Hình 5: Khu vực Danh mục trang chủ tích hợp mục Hoa Theo Yêu Cầu (AI • Giá: Liên hệ)',
      img2: '/uploads/guide/guide_02_custom_ai_flower.png',
      caption2: 'Hình 6: Studio Hoa Theo Yêu Cầu — chọn tiêu chí, AI tạo ảnh mẫu và form gửi báo giá'
    },
    {
      id: 'pb-doc-8',
      roles: ['super_admin', 'crm_admin', 'web_admin', 'editor'],
      num: '8',
      title: 'Chi Tiết Sản Phẩm, 7 Thông Số Kỹ Thuật & Web-Admin CMS',
      icon: 'fa-sliders',
      color: '#334155',
      lead: 'Cập nhật sản phẩm, 7 trường thông số kỹ thuật, banner 3 kích thước và bài viết chuẩn SEO trên /web-admin.html.',
      steps: [
        'Vào cổng [Web-Admin] (/web-admin.html) → mục [Sản phẩm] → Sửa hoặc Thêm mới để cập nhật giá bán, giá cốt, ảnh gallery và 7 thông số kỹ thuật (Loại hoa, Kích thước, Độ tươi, Thời gian chuẩn bị, Giao hàng, Băng rôn, Bảo hành).',
        'Trang chi tiết sản phẩm tự động hiển thị bảng thông số kỹ thuật, 4 nút chọn nhanh câu viếng chuẩn ngoại giao và nút Đặt Hỏa Tốc.',
        'Dùng mục [Bài viết SEO] & [UX Builder] để xuất bản nội dung cẩm nang và chỉnh sửa giao diện trực quan.'
      ],
      img: '/uploads/guide/guide_03_product_detail.png',
      caption: 'Hình 7: Trang chi tiết sản phẩm hiển thị thư viện ảnh, câu viếng mẫu và thông số kỹ thuật'
    },
    {
      id: 'pb-doc-9',
      roles: ['super_admin', 'crm_admin', 'accountant'],
      num: '9',
      title: 'Dữ Liệu Cloud Độc Lập & Đồng Bộ Google Sheets Live',
      icon: 'fa-cloud-arrow-up',
      color: '#0D9488',
      lead: 'Cơ chế bảo vệ dữ liệu 2 lớp giúp cập nhật mã nguồn từ GitHub lên Render không bao giờ mất đơn hàng.',
      steps: [
        'Lớp 1 — Cloud Data Private: Mọi đơn hàng, khách hàng và giao dịch PayOS tự đồng bộ sau 2,5 giây lên kho riêng (hoa-vieng-blackstones-data) và tự khôi phục 100% khi server khởi động lại.',
        'Lớp 2 — Google Sheets Live: Dữ liệu tự động cập nhật sang 2 tab [DonHangLive] và [KhachHangLive] trên Google Drive công ty để Kế toán theo dõi song song.',
        'Tải nhanh file CSV bất cứ lúc nào tại /api/admin/cloud-data/export-csv (Đơn hàng) hoặc /api/admin/cloud-data/export-customers-csv (Khách hàng), kiểm tra trạng thái đồng bộ tại /api/admin/cloud-data/status.'
      ]
    }
  ];

  const visible = isFull ? docs : docs.filter(d => d.roles.includes(role));

  if (!document.getElementById('pbDocLightbox')) {
    const lb = document.createElement('div');
    lb.id = 'pbDocLightbox';
    lb.className = 'pb-lightbox';
    lb.onclick = () => lb.classList.remove('open');
    lb.innerHTML = '<img id="pbDocLightboxImg" src="" alt="Phóng to ảnh hướng dẫn">';
    document.body.appendChild(lb);
  }

  window.pbOpenDocLightbox = function (src) {
    const lb = document.getElementById('pbDocLightbox');
    const im = document.getElementById('pbDocLightboxImg');
    if (lb && im) { im.src = src; lb.classList.add('open'); }
  };

  window.pbScrollToDoc = function (docId, btnEl) {
    document.querySelectorAll('.pb-toc-link').forEach(b => b.classList.remove('active'));
    if (btnEl) btnEl.classList.add('active');
    const el = document.getElementById(docId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  window.pbFilterDocToc = function (q) {
    const kw = String(q || '').toLowerCase().trim();
    document.querySelectorAll('.pb-toc-link').forEach(btn => {
      const sec = document.getElementById(btn.dataset.target);
      const hay = (btn.textContent + ' ' + (sec ? sec.textContent : '')).toLowerCase();
      btn.style.display = (!kw || hay.includes(kw)) ? 'flex' : 'none';
    });
  };

  return `
    <div class="pb-docs-layout">
      <!-- Cột Trái: Danh Sách Đầu Mục + Tìm Kiếm Nhanh -->
      <aside class="pb-docs-toc" aria-label="Danh sách đầu mục hướng dẫn vận hành">
        <div style="font-size:11.5px;font-weight:800;color:#64748B;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:8px;display:flex;align-items:center;gap:6px;">
          <i class="fa-solid fa-book-bookmark" style="color:#2563EB;"></i> Mục Lục Tài Liệu (${visible.length} mục)
        </div>
        <div style="position:relative;margin-bottom:10px;">
          <i class="fa-solid fa-magnifying-glass" style="position:absolute;left:10px;top:50%;transform:translateY(-50%);color:#94A3B8;font-size:12px;"></i>
          <input type="text" class="pb-docs-search" placeholder="Tìm nhanh (PayOS, QC, AI, VAT...)" oninput="window.pbFilterDocToc(this.value)">
        </div>
        <div style="display:flex;flex-direction:column;gap:3px;">
          ${visible.map((d, idx) => `
            <button type="button" class="pb-toc-link ${idx === 0 ? 'active' : ''}" data-target="${d.id}" onclick="window.pbScrollToDoc('${d.id}', this)">
              <i class="fa-solid ${d.icon}" style="color:${d.color};width:16px;text-align:center;flex-shrink:0;"></i>
              <span>${d.num}. ${d.title}</span>
            </button>
          `).join('')}
        </div>
      </aside>

      <!-- Cột Phải: Nội Dung Tài Liệu Chi Tiết + Ảnh Chụp Thực Tế -->
      <div>
        ${visible.map(d => `
          <article class="pb-doc-card" id="${d.id}">
            <h2 class="pb-doc-h2">
              <span class="pb-doc-num" style="background:${d.color};">${d.num}</span>
              <span>${d.title}</span>
            </h2>
            <p style="font-size:13px;color:#475569;margin:0 0 10px;line-height:1.6;">${d.lead}</p>
            <ul class="pb-doc-steps">
              ${d.steps.map((st, i) => `
                <li>
                  <span class="pb-step-tag">Bước ${i + 1}</span>
                  <span>${st}</span>
                </li>
              `).join('')}
            </ul>
            ${d.img ? `
              <figure class="pb-doc-fig">
                <img src="${d.img}" alt="${d.caption || d.title}" onclick="window.pbOpenDocLightbox(this.src)" loading="lazy">
                <figcaption>
                  <span>${d.caption || ''}</span>
                  <span style="color:#2563EB;white-space:nowrap;"><i class="fa-solid fa-magnifying-glass-plus"></i> Bấm phóng to</span>
                </figcaption>
              </figure>
            ` : ''}
            ${d.img2 ? `
              <figure class="pb-doc-fig" style="margin-top:10px;">
                <img src="${d.img2}" alt="${d.caption2 || d.title}" onclick="window.pbOpenDocLightbox(this.src)" loading="lazy">
                <figcaption>
                  <span>${d.caption2 || ''}</span>
                  <span style="color:#2563EB;white-space:nowrap;"><i class="fa-solid fa-magnifying-glass-plus"></i> Bấm phóng to</span>
                </figcaption>
              </figure>
            ` : ''}
          </article>
        `).join('')}
      </div>
    </div>
  `;
}

window.printPlaybookHandbook = function () {
  const role = getActivePlaybookRole();
  const isFull = isFullPlaybookRole(role);
  const fullHtml = `
    <h1 style="text-align:center;margin-bottom:6px;color:#1E3A8A;">CẨM NANG VẬN HÀNH &amp; PLAYBOOK — ${isFull ? 'TOÀN HỆ THỐNG' : (ROLE_LABELS[role] || role).toUpperCase()}</h1>
    <div style="text-align:center;font-size:13px;color:#64748B;margin-bottom:20px;">Hệ Thống Hoa Viếng Blackstones • Tài liệu đào tạo nhân sự nội bộ</div>
    <h2>PHẦN I: ${isFull ? 'SƠ ĐỒ NHÂN SỰ &amp; MA TRẬN PHÂN QUYỀN' : 'VAI TRÒ &amp; QUYỀN HẠN VỊ TRÍ'}</h2>
    ${renderPlaybookOrgTab(role)}
    <div style="page-break-before:always;"></div>
    <h2>PHẦN II: LUỒNG VẬN HÀNH CHUẨN (SOP)</h2>
    ${renderPlaybookSopTab(role)}
    <div style="page-break-before:always;"></div>
    <h2>PHẦN III: KỊCH BẢN ROLEPLAY ĐÀO TẠO THỰC CHIẾN</h2>
    ${renderPlaybookRoleplayTab(role)}
    <div style="page-break-before:always;"></div>
    <h2>PHẦN IV: HƯỚNG DẪN SỬ DỤNG CHI TIẾT</h2>
    ${renderPlaybookManualTab(role)}
  `;
  const w = window.open('', '_blank', 'width=960,height=900');
  if (!w) return alert('Vui lòng cho phép mở cửa sổ popup để in tài liệu.');
  w.document.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>Playbook Đào Tạo Blackstones</title>
  <style>
    @page { size: A4; margin: 14mm; }
    body { font-family: Arial, sans-serif; color: #0F172A; font-size: 12.5px; line-height: 1.55; }
    h2 { color: #1D4ED8; border-bottom: 2px solid #DBEAFE; padding-bottom: 4px; margin: 16px 0 10px; }
    .card { border: 1px solid #CBD5E1; border-radius: 8px; padding: 12px; margin-bottom: 12px; page-break-inside: avoid; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th, td { border: 1px solid #CBD5E1; padding: 6px 8px; text-align: left; }
    th { background: #F1F5F9; }
    .badge { display: inline-block; padding: 2px 7px; border-radius: 99px; font-size: 10.5px; font-weight: 700; background: #EFF6FF; color: #1D4ED8; }
  </style></head><body>${fullHtml}</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
};
