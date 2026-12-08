// crm-pro-ops.js - 5 One-Person 50-Order Power Operations Features:
// 1. 15s Quick-Intake + Auto-Parse Zalo Message + Nearest Partner Auto-Pick
// 2. 10-Min Auto-Escalation (Priority #1 -> Priority #2)
// 3. Bulk Actions on Orders Table (PayOS / Zalo OA / VAT / Bulk Tax CSV)
// 4. Web Audio Zero-Miss SLA Alert Chime + Auto-Monitor
// 5. 1-Key Keyboard QC Focus Mode (A = Approve & Zalo, R = Reject, -> = Skip)

(function () {
  window.CRM_OPS = {
    soundEnabled: true,
    autoEscalateEnabled: true,
    selectedCodes: new Set(),
    qcQueue: [],
    qcIndex: 0,
    qcFocusOpen: false
  };

  // =========================================================================
  // 4. WEB AUDIO ZERO-MISS SLA CHIME (ZERO EXTERNAL FILES)
  // =========================================================================
  window.playSlaChime = function (type) {
    if (!CRM_OPS.soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(type === 'urgent' ? 880 : 660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(type === 'urgent' ? 1175 : 880, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.09, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
    } catch (e) {}
  };

  window.toggleSlaSound = function () {
    CRM_OPS.soundEnabled = !CRM_OPS.soundEnabled;
    const btn = document.getElementById('btnSlaSoundToggle');
    if (btn) {
      btn.innerHTML = CRM_OPS.soundEnabled
        ? '<i class="fa-solid fa-bell" style="color:#EA580C;"></i> Chuông SLA: BẬT'
        : '<i class="fa-solid fa-bell-slash" style="color:#94A3B8;"></i> Chuông SLA: TẮT';
    }
    if (CRM_OPS.soundEnabled) window.playSlaChime('normal');
    CRM.toast(CRM_OPS.soundEnabled ? 'Đã BẬT cảnh báo âm thanh SLA & đơn mới!' : 'Đã TẮT âm thanh cảnh báo.');
  };

  // =========================================================================
  // 1. 15s QUICK-INTAKE + AUTO-PARSE ZALO MESSAGE + NEAREST PARTNER AUTO-PICK
  // =========================================================================
  window.parseZaloNoteToOrderForm = function () {
    const raw = (document.getElementById('quickParseZaloBox')?.value || '').trim();
    if (!raw) return CRM.toast('Hãy dán đoạn tin nhắn Zalo/cuộc gọi của khách vào ô trên!');
    const norm = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    const form = document.getElementById('manualOrderForm');
    if (!form) return;

    // 1. Phone number
    const phoneMatch = raw.match(/(0|\+84)[0-9.\-\s]{8,12}/);
    if (phoneMatch) form.customer_phone.value = phoneMatch[0].replace(/[^0-9]/g, '').replace(/^84/, '0');

    // 2. Tax code (10 or 13 digits, not phone)
    const mstMatch = raw.match(/(?:mst|mã số thuế|ma so thue)[:\s]*([0-9\-]{10,14})/i);
    if (mstMatch) {
      form.is_vat_invoice.value = '1';
      form.vat_tax_code.value = mstMatch[1].trim();
    }

    // 3. Company name
    const compMatch = raw.match(/(?:công ty|cty|cong ty)\s+[^,.\n]{3,55}/i);
    if (compMatch) {
      form.vat_company_name.value = compMatch[0].trim();
      if (!form.customer_name.value) form.customer_name.value = compMatch[0].trim();
    }

    // 4. Customer name fallback (first 2-4 words before phone)
    if (!form.customer_name.value) {
      const nameMatch = raw.match(/(?:anh|chị|chi|cô|co|chú|chu|bác|bac|mr|ms)?\s*([A-ZÀ-Ỹ][a-zà-ỹ]+(?:\s+[A-ZÀ-Ỹ][a-zà-ỹ]+){0,3})/);
      if (nameMatch) form.customer_name.value = nameMatch[0].trim();
    }

    // 5. Ribbon text
    const ribMatch = raw.match(/(?:băng rôn|bang ron|dải băng|dai bang|ghi chữ|ghi chu|nội dung)[:\s"“]*([^"\n.,]{6,90})/i);
    if (ribMatch) form.ribbon_text.value = ribMatch[1].trim().replace(/^["“]|["”]$/g, '');

    // 6. Delivery time slot
    const timeMatch = raw.match(/(\d{1,2}h\d{0,2}|\d{1,2}:\d{2}|giao gấp|hỏa tốc|trước \d{1,2}h)/i);
    if (timeMatch) form.delivery_time_slot.value = timeMatch[0];

    // 7. Venue / Address & Auto-Pick Nearest Partner Shop among 6 HCMC hubs
    const venueRules = [
      { re: /vinh nghiem|quan 3|q\.?3|nam ky khoi nghia|le quy don|q\.?10|an quang/, addr: 'Nhà Tang Lễ Chùa Vĩnh Nghiêm, 339 Nam Kỳ Khởi Nghĩa, Quận 3, TP.HCM', hubHint: 'Q.3' },
      { re: /quoc gia|175|go vap|nguyen kiem|pham ngu lao|phu nhuan/, addr: 'Nhà Tang Lễ Quốc Gia Phía Nam, 5 Phạm Ngũ Lão, Quận Gò Vấp, TP.HCM', hubHint: 'Gò Vấp' },
      { re: /nguyen tri phuong|an binh|quan 5|q\.?5|tran phu|cho lon|q\.?6|q\.?11/, addr: 'Nhà Tang Lễ BV Nguyễn Tri Phương, 336 Trần Phú, Quận 5, TP.HCM', hubHint: 'Q.5' },
      { re: /quan 1|q\.?1|nguyen van cu|thanh pho|ben thanh|q\.?4/, addr: 'Nhà Tang Lễ Thành Phố, Quận 1, TP.HCM', hubHint: 'Q.1' },
      { re: /thu duc|quan 2|q\.?2|quan 9|q\.?9|binh thanh|vo van ngan/, addr: 'Khu vực TP. Thủ Đức, TP.HCM', hubHint: 'Thủ Đức' },
      { re: /binh hung hoa|binh tan|tan phu|tan ky tan quy/, addr: 'Nhà Tang Lễ Bình Hưng Hòa, Quận Bình Tân, TP.HCM', hubHint: 'Bình Tân' }
    ];
    for (const r of venueRules) {
      if (r.re.test(norm)) {
        form.delivery_address.value = r.addr;
        const pSel = form.partner_id;
        if (pSel) {
          for (const opt of pSel.options) {
            if (opt.textContent.toLowerCase().includes(r.hubHint.toLowerCase())) {
              pSel.value = opt.value;
              break;
            }
          }
        }
        break;
      }
    }

    // 8. Auto-select matching product SKU
    const pDrop = document.getElementById('moProdSel');
    if (pDrop) {
      const prodKeywords = [
        { re: /trai cay|hoa qua/, kw: 'trái cây' },
        { re: /lan ho diep|chau lan/, kw: 'lan hồ điệp' },
        { re: /thanh gia|cong giao/, kw: 'thánh giá' },
        { re: /ke hoa|2 tang|3 tang/, kw: 'kệ hoa' },
        { re: /vong hoa/, kw: 'vòng hoa' }
      ];
      for (const pk of prodKeywords) {
        if (pk.re.test(norm)) {
          for (const opt of pDrop.options) {
            if (opt.textContent.toLowerCase().includes(pk.kw)) {
              pDrop.value = opt.value;
              document.getElementById('moPrice').value = opt.dataset.price || 1500000;
              break;
            }
          }
          break;
        }
      }
    }

    window.playSlaChime('normal');
    CRM.toast('Đã tự động bóc tách thông tin Zalo & chọn Shop NCC gần điểm giao nhất!');
  };

  // Wrap openManualOrderModal to inject the 15s Quick-Intake Auto-Parse banner
  const origManualModal = window.openManualOrderModal;
  window.openManualOrderModal = async function () {
    await origManualModal();
    const form = document.getElementById('manualOrderForm');
    if (!form || document.getElementById('quickParseZaloBox')) return;
    const banner = document.createElement('div');
    banner.style.cssText = 'background:#EFF6FF;border:1.5px dashed #93C5FD;border-radius:10px;padding:12px;margin-bottom:14px;';
    banner.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px;flex-wrap:wrap;">
        <strong style="font-size:12.5px;color:#1D4ED8;"><i class="fa-solid fa-bolt"></i> Tiếp Nhận Cuộc Gọi / Dán Tin Nhắn Zalo (15 Giây)</strong>
        <button type="button" class="btn btn-sm btn-primary" onclick="window.parseZaloNoteToOrderForm()"><i class="fa-solid fa-wand-magic-sparkles"></i> Tự Tách Dữ Liệu &amp; Chọn NCC Gần Nhất</button>
      </div>
      <textarea id="quickParseZaloBox" rows="2" style="width:100%;border:1px solid #BFDBFE;border-radius:8px;padding:7px 10px;font-size:12.5px;font-family:inherit;" placeholder="Dán nhanh tin Zalo khách gửi... VD: Anh Minh 0909123456 đặt kệ hoa 2 tầng giao Chùa Vĩnh Nghiêm Q3 trước 14h, băng rôn Công Ty Nam Á Thành Kính Phân Ưu, xuất VAT MST 0316891234"></textarea>
    `;
    form.prepend(banner);
  };

  // =========================================================================
  // 2. AUTO-ESCALATION 10 MINUTES (PRIORITY #1 -> PRIORITY #2)
  // =========================================================================
  window.runAutoEscalationCheck = async function (forceNow) {
    const r = await fetch('/api/crm/ops/auto-escalate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force_now: Boolean(forceNow) })
    }).then(x => x.json());
    if (r.escalated && r.escalated.length > 0) {
      window.playSlaChime('urgent');
      CRM.toast(r.message);
      if (CRM.view === 'orders' || CRM.view === 'dispatch' || CRM.view === 'dashboard') window.navigateCrm(CRM.view);
    } else if (forceNow) {
      CRM.toast(r.message || 'Tất cả đơn đều đã được NCC xác nhận đúng hạn!');
    }
  };

  // Background check every 60 seconds when enabled
  setInterval(() => {
    if (CRM_OPS.autoEscalateEnabled && CRM.role !== 'supplier') {
      window.runAutoEscalationCheck(false).catch(() => {});
    }
  }, 60000);

  // =========================================================================
  // 3. BULK ACTIONS ON 50-ORDER TABLE
  // =========================================================================
  window.toggleOrderSelect = function (code, checked) {
    if (checked) CRM_OPS.selectedCodes.add(code);
    else CRM_OPS.selectedCodes.delete(code);
    window.updateBulkBarUI();
  };

  window.toggleSelectAllOrders = function (checked) {
    CRM_OPS.selectedCodes.clear();
    document.querySelectorAll('.ord-row-chk').forEach(cb => {
      cb.checked = checked;
      if (checked) CRM_OPS.selectedCodes.add(cb.value);
    });
    window.updateBulkBarUI();
  };

  window.updateBulkBarUI = function () {
    const bar = document.getElementById('crmBulkActionBar');
    const cnt = document.getElementById('bulkSelectedCount');
    if (!bar || !cnt) return;
    const n = CRM_OPS.selectedCodes.size;
    cnt.textContent = n;
    bar.style.display = n > 0 ? 'flex' : 'none';
  };

  window.execBulkOrdersAction = async function (action) {
    const codes = Array.from(CRM_OPS.selectedCodes);
    if (!codes.length) return CRM.toast('Chưa chọn đơn hàng nào!');
    if (action === 'export_tax_bulk') {
      window.location.href = '/api/crm/ops/export-tax-bulk?codes=' + encodeURIComponent(codes.join(','));
      CRM.toast(`Đang tải file CSV Cổng Thuế cho ${codes.length} đơn hàng!`);
      return;
    }
    const r = await fetch('/api/crm/ops/bulk-action', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order_codes: codes, action, force_confirm: action === 'reconcile_payos' })
    }).then(x => x.json());
    CRM.toast(r.message || 'Đã xử lý hàng loạt!');
    CRM_OPS.selectedCodes.clear();
    window.reloadOrdersTable();
  };

  // Enhance reloadOrdersTable to inject Bulk Action Bar + Checkboxes + Auto-Escalation button
  const origReloadOrders = window.reloadOrdersTable;
  window.reloadOrdersTable = async function () {
    await origReloadOrders();
    CRM_OPS.selectedCodes.clear();
    const wrap = document.getElementById('ordersTableWrap');
    if (!wrap) return;

    if (!document.getElementById('crmBulkActionBar')) {
      const bar = document.createElement('div');
      bar.id = 'crmBulkActionBar';
      bar.style.cssText = 'display:none;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:#EFF6FF;border:1.5px solid #93C5FD;border-radius:10px;padding:10px 14px;margin-bottom:10px;';
      bar.innerHTML = `
        <div style="font-weight:800;color:#1D4ED8;"><i class="fa-solid fa-layer-group"></i> Đã chọn <span id="bulkSelectedCount">0</span> đơn hàng (Thao tác hàng loạt):</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-success" onclick="window.execBulkOrdersAction('reconcile_payos')"><i class="fa-solid fa-check-double"></i> Đối chiếu PayOS hàng loạt</button>
          <button class="btn btn-sm btn-primary" onclick="window.execBulkOrdersAction('send_zalo_bulk')"><i class="fa-solid fa-comment-sms"></i> Gửi Zalo OA hàng loạt</button>
          <button class="btn btn-sm" onclick="window.execBulkOrdersAction('create_vat_bulk')"><i class="fa-solid fa-file-invoice"></i> Tạo đề nghị VAT hàng loạt</button>
          <button class="btn btn-sm" style="color:#047857;" onclick="window.execBulkOrdersAction('export_tax_bulk')"><i class="fa-solid fa-file-arrow-down"></i> Xuất CSV Cổng Thuế</button>
        </div>
      `;
      wrap.parentElement.insertBefore(bar, wrap);
    }

    // Add checkbox column to table
    const theadTr = wrap.querySelector('thead tr');
    if (theadTr && !theadTr.querySelector('.bulk-th')) {
      const th = document.createElement('th');
      th.className = 'bulk-th';
      th.style.width = '34px';
      th.innerHTML = '<input type="checkbox" title="Chọn tất cả" onchange="window.toggleSelectAllOrders(this.checked)">';
      theadTr.prepend(th);
    }
    wrap.querySelectorAll('tbody tr').forEach((tr, idx) => {
      if (tr.querySelector('.ord-row-chk')) return;
      const ord = CRM.orders[idx];
      if (!ord) return;
      const td = document.createElement('td');
      td.innerHTML = `<input type="checkbox" class="ord-row-chk" value="${CRM.esc(ord.order_code)}" onchange="window.toggleOrderSelect('${CRM.esc(ord.order_code)}', this.checked)">`;
      tr.prepend(td);
    });
  };

  // =========================================================================
  // 5. 1-KEY KEYBOARD QC FOCUS MODE (A = APPROVE, R = REJECT, -> = SKIP)
  // =========================================================================
  window.openQcFocusMode = async function () {
    const res = await fetch('/api/crm/orders').then(r => r.json());
    CRM_OPS.qcQueue = (res.orders || []).filter(o => !['completed', 'cancelled'].includes(o.status) && o.qc_status !== 'approved');
    CRM_OPS.qcIndex = 0;
    CRM_OPS.qcFocusOpen = true;
    renderQcFocusCard();
  };

  function renderQcFocusCard() {
    if (!CRM_OPS.qcQueue.length || CRM_OPS.qcIndex >= CRM_OPS.qcQueue.length) {
      CRM_OPS.qcFocusOpen = false;
      window.openCrmModal('⚡ Duyệt QC 1-Phím — Hoàn Tất!', `
        <div style="text-align:center;padding:30px;">
          <i class="fa-solid fa-circle-check" style="font-size:48px;color:#16A34A;"></i>
          <h3 style="margin-top:12px;">Tuyệt vời! Bạn đã duyệt sạch toàn bộ ảnh QC đang chờ!</h3>
          <button class="btn btn-primary" style="margin-top:14px;" onclick="window.closeCrmModal();window.navigateCrm('dispatch')">Quay lại QC Grid</button>
        </div>
      `, '560px');
      return;
    }
    const o = CRM_OPS.qcQueue[CRM_OPS.qcIndex];
    window.openCrmModal(`⚡ Chế Độ Duyệt QC 1-Phím (${CRM_OPS.qcIndex + 1} / ${CRM_OPS.qcQueue.length}) — #${CRM.esc(o.order_code)}`, `
      <div style="background:#0F172A;color:#fff;padding:10px 14px;border-radius:9px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <div style="font-size:12.5px;">Phím tắt siêu tốc: <kbd style="background:#16A34A;padding:2px 7px;border-radius:4px;font-weight:800;">A</kbd> Duyệt &amp; Giao ngay &nbsp;|&nbsp; <kbd style="background:#DC2626;padding:2px 7px;border-radius:4px;font-weight:800;">R</kbd> Bắt sửa &nbsp;|&nbsp; <kbd style="background:#475569;padding:2px 7px;border-radius:4px;font-weight:800;">→</kbd> Bỏ qua</div>
        <span class="badge b-orange">Đơn ${CRM_OPS.qcIndex + 1}/${CRM_OPS.qcQueue.length}</span>
      </div>
      <div style="margin-bottom:10px;font-size:13.5px;">
        <strong>${CRM.esc(o.customer_name)}</strong> (${CRM.esc(o.customer_phone)}) • Shop: <strong>${CRM.esc(o.partner_name || 'NCC')}</strong> • Hạn: <strong style="color:#DC2626;">${CRM.esc(o.delivery_time_slot)}</strong>
      </div>
      <div class="qc-photos">
        <div class="qc-photo-box"><div style="font-weight:800;font-size:12px;margin-bottom:6px;">ẢNH MẪU WEB</div><img src="${CRM.esc(o.web_sample_image || '/uploads/sku_vong_hoa.jpg')}" onerror="this.src='/uploads/sku_vong_hoa.jpg'" style="height:260px;"></div>
        <div class="qc-photo-box"><div style="font-weight:800;font-size:12px;margin-bottom:6px;">ẢNH THỰC TẾ SHOP VỪA CẮM</div><img src="${CRM.esc(o.qc_photo_delivered || o.qc_photo_before || '/uploads/sku_chau_hoa.jpg')}" onerror="this.src='/uploads/sku_chau_hoa.jpg'" style="height:260px;"></div>
      </div>
      <div class="qc-ribbon" style="font-size:14px;text-align:center;">Dải Băng Rôn: "${CRM.esc(o.ribbon_text || o.item_ribbon || 'Thành Kính Phân Ưu')}"</div>
      <div style="display:flex;justify-content:space-between;gap:10px;margin-top:14px;">
        <button class="btn btn-danger" style="flex:1;justify-content:center;padding:11px;" onclick="window.qcFocusAct('reject')"><i class="fa-solid fa-xmark"></i> [R] Bắt Sửa (Lỗi Hoa/Băng)</button>
        <button class="btn" onclick="window.qcFocusAct('skip')">[→] Bỏ qua</button>
        <button class="btn btn-success" style="flex:1;justify-content:center;padding:11px;" onclick="window.qcFocusAct('approve')"><i class="fa-solid fa-check"></i> [A] Duyệt Cho Giao Ngay</button>
      </div>
    `, '860px');
  }

  window.qcFocusAct = async function (act) {
    const o = CRM_OPS.qcQueue[CRM_OPS.qcIndex];
    if (!o) return;
    if (act === 'approve' || act === 'reject') {
      await fetch(`/api/crm/orders/${encodeURIComponent(o.order_code)}/qc-review`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: act, note: act === 'approve' ? 'Duyệt 1-Phím siêu tốc' : 'Yêu cầu chỉnh sửa hoa/băng rôn' })
      });
      window.playSlaChime(act === 'approve' ? 'normal' : 'urgent');
      CRM.toast(act === 'approve' ? `✓ Đã duyệt nhanh #${o.order_code}!` : `⚠ Đã bắt sửa #${o.order_code}!`);
    }
    CRM_OPS.qcIndex++;
    renderQcFocusCard();
  };

  document.addEventListener('keydown', (e) => {
    if (!CRM_OPS.qcFocusOpen || !document.getElementById('crmModal')?.classList.contains('open')) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if (e.key === 'a' || e.key === 'A') { e.preventDefault(); window.qcFocusAct('approve'); }
    else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); window.qcFocusAct('reject'); }
    else if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') { e.preventDefault(); window.qcFocusAct('skip'); }
  });

  // Inject "Duyệt QC 1-Phím" & "Quét Auto-Escalation" buttons into Dispatch view
  const origDispatch = window.renderDispatchQcView;
  window.renderDispatchQcView = async function () {
    await origDispatch();
    const hdr = document.querySelector('#crmViewport .page-header > div:last-child');
    if (hdr && !document.getElementById('btnQcFocus1Key')) {
      const b1 = document.createElement('button');
      b1.id = 'btnQcFocus1Key';
      b1.className = 'btn btn-success';
      b1.innerHTML = '<i class="fa-solid fa-bolt"></i> Duyệt QC 1-Phím (A/R)';
      b1.onclick = () => window.openQcFocusMode();
      const b2 = document.createElement('button');
      b2.className = 'btn btn-warning';
      b2.innerHTML = '<i class="fa-solid fa-arrows-spin"></i> Quét Auto-Đẩy NCC #2';
      b2.onclick = () => window.runAutoEscalationCheck(true);
      hdr.prepend(b2);
      hdr.prepend(b1);
    }
  };

  // Inject SLA Sound Chime toggle in Topbar
  document.addEventListener('DOMContentLoaded', () => {
    const act = document.querySelector('.top-actions');
    if (act && !document.getElementById('btnSlaSoundToggle')) {
      const btn = document.createElement('button');
      btn.id = 'btnSlaSoundToggle';
      btn.className = 'btn btn-sm';
      btn.innerHTML = '<i class="fa-solid fa-bell" style="color:#EA580C;"></i> Chuông SLA: BẬT';
      btn.onclick = () => window.toggleSlaSound();
      act.prepend(btn);
    }
  });
})();
