/**
 * Hoa Viếng Blackstones — Product Comparison Engine (Max 3 Products)
 * TGDD-style: "+ So sánh" toggle, Sticky 3-Slot Bottom Bar, Search & Recently Viewed Picker Modal, Side-by-Side Spec Comparison Table
 */
(function () {
  const COMPARE_KEY = 'hv_compare_list';
  const RECENT_KEY = 'hv_recently_viewed';
  const MAX_COMPARE = 3;

  let allProductsCache = [];
  let dockCollapsed = false;
  let sessionCompareList = [];
  try { localStorage.removeItem(COMPARE_KEY); } catch {}

  function getCompareList() {
    return Array.isArray(sessionCompareList) ? sessionCompareList.slice(0, MAX_COMPARE) : [];
  }
  function saveCompareList(list) {
    sessionCompareList = (list || []).slice(0, MAX_COMPARE);
    renderCompareDock();
    syncCompareButtons();
  }
  function getRecentIds() {
    try {
      const arr = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }
  function recordRecentProduct(id) {
    if (!id) return;
    const list = [Number(id), ...getRecentIds().filter(x => Number(x) !== Number(id))].slice(0, 8);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  }
  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtPrice(v) {
    return Number(v || 0).toLocaleString('vi-VN') + 'đ';
  }

  async function ensureProductsLoaded() {
    if (allProductsCache.length > 0) return allProductsCache;
    try {
      const r = await fetch('/api/products?limit=120').then(x => x.json());
      allProductsCache = Array.isArray(r) ? r : (r.products || []);
    } catch (e) {
      allProductsCache = [];
    }
    return allProductsCache;
  }

  function injectStyles() {
    if (document.getElementById('hvCompareStyles')) return;
    const st = document.createElement('style');
    st.id = 'hvCompareStyles';
    st.textContent = `
      /* Inline Detail Meta Bar (TGDD Style) */
      .hv-detail-compare-bar {
        display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
        margin: -6px 0 14px; font-size: 13.5px;
      }
      .hv-detail-meta-link {
        display: inline-flex; align-items: center; gap: 5px;
        color: #2563EB; font-weight: 700; cursor: pointer;
        background: none; border: none; padding: 4px 8px; border-radius: 8px;
        font-family: inherit; font-size: 13.5px; transition: all 0.15s; text-decoration: none;
      }
      .hv-detail-meta-link:hover { background: #EFF6FF; }
      .hv-detail-meta-link.added { color: #15803D; background: #DCFCE7; }

      /* Card Compare Button */
      .hv-card-cmp-btn {
        display: inline-flex; align-items: center; justify-content: center; gap: 5px;
        width: 100%; margin-top: 7px; padding: 6px 10px; border-radius: 8px;
        border: 1px dashed #CBD5E1; background: #F8FAFC; color: #2563EB;
        font-size: 12px; font-weight: 700; cursor: pointer; font-family: inherit; transition: all 0.15s;
      }
      .hv-card-cmp-btn:hover { border-color: #2563EB; background: #EFF6FF; }
      .hv-card-cmp-btn.added { border-style: solid; border-color: #86EFAC; background: #DCFCE7; color: #15803D; }

      /* Sticky Bottom Compare Dock */
      .hv-cmp-dock {
        position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%);
        width: min(1120px, calc(100vw - 24px)); z-index: 99980;
        background: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 16px;
        box-shadow: 0 14px 44px rgba(15,23,42,0.22); padding: 12px 14px;
        display: none; align-items: stretch; gap: 10px;
        font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
      }
      .hv-cmp-dock.open { display: flex; }
      .hv-cmp-slots { flex: 1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; min-width: 0; }
      .hv-cmp-slot {
        position: relative; border: 1px solid #E2E8F0; border-radius: 12px;
        padding: 10px 12px; display: flex; align-items: center; gap: 10px;
        background: #FFFFFF; min-height: 70px; min-width: 0;
      }
      .hv-cmp-slot.empty {
        border: 1.5px dashed #CBD5E1; justify-content: center; cursor: pointer;
        color: #475569; font-size: 13px; font-weight: 700; transition: all 0.15s;
      }
      .hv-cmp-slot.empty:hover { border-color: #2563EB; color: #2563EB; background: #EFF6FF; }
      .hv-cmp-slot img { width: 48px; height: 48px; border-radius: 8px; object-fit: cover; flex-shrink: 0; border: 1px solid #F1F5F9; }
      .hv-cmp-slot-name {
        font-size: 12.5px; font-weight: 700; color: #0F172A; line-height: 1.35;
        display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
        padding-right: 14px;
      }
      .hv-cmp-remove {
        position: absolute; top: 6px; right: 6px; width: 20px; height: 20px;
        border-radius: 50%; border: none; background: #94A3B8; color: #fff;
        font-size: 11px; cursor: pointer; display: flex; align-items: center; justify-content: center;
      }
      .hv-cmp-remove:hover { background: #DC2626; }
      .hv-cmp-actions { display: flex; align-items: stretch; gap: 8px; flex-shrink: 0; }
      .hv-cmp-go-btn {
        min-width: 148px; border: none; border-radius: 12px; padding: 0 18px;
        background: #2563EB; color: #FFFFFF; font-size: 14px; font-weight: 800;
        cursor: pointer; font-family: inherit; transition: all 0.15s;
      }
      .hv-cmp-go-btn:hover:not(:disabled) { background: #1D4ED8; }
      .hv-cmp-go-btn:disabled { background: #E5E7EB; color: #9CA3AF; cursor: not-allowed; }
      .hv-cmp-collapse-btn {
        min-width: 84px; border: 1px solid #E2E8F0; border-radius: 12px;
        background: #FFFFFF; color: #334155; font-size: 13px; font-weight: 700;
        cursor: pointer; font-family: inherit; padding: 0 12px;
      }
      .hv-cmp-collapse-btn:hover { background: #F8FAFC; }

      /* Collapsed Floating Pill */
      .hv-cmp-pill {
        position: fixed; left: 20px; bottom: 86px; z-index: 99980;
        display: none; align-items: center; gap: 8px;
        background: #FFFFFF; color: #2563EB; border: 1.5px solid #2563EB;
        border-radius: 999px; padding: 9px 16px; font-size: 13px; font-weight: 800;
        box-shadow: 0 8px 24px rgba(37,99,235,0.22); cursor: pointer; font-family: inherit;
      }
      .hv-cmp-pill.show { display: inline-flex; }

      /* Picker & Table Modals */
      .hv-cmp-backdrop {
        display: none; position: fixed; inset: 0; z-index: 100080;
        background: rgba(15,23,42,0.62); backdrop-filter: blur(4px);
        align-items: center; justify-content: center; padding: 14px;
      }
      .hv-cmp-backdrop.open { display: flex; }
      .hv-cmp-modal {
        background: #FFFFFF; border-radius: 18px; width: 100%; max-width: 740px;
        max-height: 90vh; display: flex; flex-direction: column; overflow: hidden;
        box-shadow: 0 24px 64px rgba(15,23,42,0.34); font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
      }
      .hv-cmp-modal.wide { max-width: 1120px; }
      .hv-cmp-mhead {
        padding: 15px 20px; border-bottom: 1px solid #E2E8F0;
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
      }
      .hv-cmp-mbody { padding: 18px 20px; overflow-y: auto; flex: 1; }
      .hv-cmp-search-wrap { position: relative; max-width: 520px; margin: 0 auto 18px; }
      .hv-cmp-search-wrap i { position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: #94A3B8; }
      .hv-cmp-search-input {
        width: 100%; height: 42px; border: 1.5px solid #CBD5E1; border-radius: 10px;
        padding: 0 14px 0 38px; font-size: 14px; font-family: inherit; outline: none;
      }
      .hv-cmp-search-input:focus { border-color: #2563EB; }
      .hv-picker-grid {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;
      }
      .hv-picker-card {
        border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px;
        display: flex; flex-direction: column; align-items: center; text-align: center; gap: 6px;
        background: #FFFFFF; transition: border-color 0.15s;
      }
      .hv-picker-card:hover { border-color: #2563EB; }
      .hv-picker-card img { width: 100%; height: 130px; object-fit: cover; border-radius: 8px; }
      .hv-picker-card-name { font-size: 12.5px; font-weight: 700; color: #0F172A; line-height: 1.35; }
      .hv-picker-card-price { font-size: 13.5px; font-weight: 800; color: #DC2626; }
      .hv-picker-add-btn {
        width: 100%; margin-top: auto; padding: 7px 10px; border-radius: 8px;
        border: 1px solid #2563EB; background: #EFF6FF; color: #2563EB;
        font-size: 12px; font-weight: 700; cursor: pointer; font-family: inherit;
      }
      .hv-picker-add-btn.added { border-color: #86EFAC; background: #DCFCE7; color: #15803D; }

      /* Comparison Table */
      .hv-cmp-table-wrap { overflow-x: auto; }
      .hv-cmp-table { width: 100%; border-collapse: collapse; min-width: 680px; font-size: 13.5px; }
      .hv-cmp-table th, .hv-cmp-table td {
        border: 1px solid #E2E8F0; padding: 12px 14px; vertical-align: top; text-align: left;
      }
      .hv-cmp-table th.lbl-col, .hv-cmp-table td.lbl-col {
        width: 195px; background: #F8FAFC; color: #475569; font-weight: 700; font-size: 13px;
      }
      .hv-cmp-group-row td {
        background: #F1F5F9; font-weight: 800; color: #0F172A; font-size: 13px;
        text-transform: uppercase; letter-spacing: 0.4px; padding: 10px 14px;
      }
      .hv-cmp-prod-head { position: relative; text-align: center; }
      .hv-cmp-prod-head img { width: 130px; height: 130px; object-fit: cover; border-radius: 10px; margin: 0 auto 10px; display: block; border: 1px solid #F1F5F9; }
      .hv-cmp-prod-head .p-name { font-size: 14px; font-weight: 800; color: #0F172A; line-height: 1.35; margin-bottom: 6px; }
      .hv-cmp-prod-head .p-price { font-size: 16px; font-weight: 900; color: #DC2626; }
      .hv-cmp-prod-head .p-orig { font-size: 12px; color: #94A3B8; text-decoration: line-through; margin-left: 6px; }
      .hv-cmp-prod-head .p-cta {
        display: inline-flex; align-items: center; justify-content: center; gap: 6px;
        margin-top: 10px; padding: 8px 14px; border-radius: 8px; background: #84384B; color: #fff;
        font-size: 12.5px; font-weight: 700; text-decoration: none;
      }

      /* Desktop-only comparison: completely hide comparison UI & buttons on mobile */
      @media (max-width: 768px) {
        .hv-card-cmp-btn,
        #hvDetailCmpBtn,
        .hv-cmp-dock,
        .hv-cmp-pill,
        .hv-cmp-backdrop {
          display: none !important;
        }
      }
    `;
    document.head.appendChild(st);
  }

  function ensureShells() {
    if (!document.getElementById('hvCmpDock')) {
      const dock = document.createElement('div');
      dock.id = 'hvCmpDock';
      dock.className = 'hv-cmp-dock';
      document.body.appendChild(dock);
    }
    if (!document.getElementById('hvCmpPill')) {
      const pill = document.createElement('button');
      pill.id = 'hvCmpPill';
      pill.type = 'button';
      pill.className = 'hv-cmp-pill';
      pill.onclick = () => { dockCollapsed = false; renderCompareDock(); };
      document.body.appendChild(pill);
    }
    if (!document.getElementById('hvCmpPickerBackdrop')) {
      const pb = document.createElement('div');
      pb.id = 'hvCmpPickerBackdrop';
      pb.className = 'hv-cmp-backdrop';
      pb.onclick = (e) => { if (e.target === pb) closePickerModal(); };
      pb.innerHTML = `
        <div class="hv-cmp-modal">
          <div class="hv-cmp-mhead">
            <strong style="font-size:16px;color:#0F172A;">Thêm sản phẩm so sánh (Tối đa 3 mẫu)</strong>
            <button type="button" onclick="window.hvCloseComparePicker()" style="border:none;background:#F1F5F9;width:32px;height:32px;border-radius:50%;cursor:pointer;font-size:16px;">&times;</button>
          </div>
          <div class="hv-cmp-mbody" id="hvCmpPickerBody"></div>
        </div>
      `;
      document.body.appendChild(pb);
    }
    if (!document.getElementById('hvCmpTableBackdrop')) {
      const tb = document.createElement('div');
      tb.id = 'hvCmpTableBackdrop';
      tb.className = 'hv-cmp-backdrop';
      tb.onclick = (e) => { if (e.target === tb) closeCompareTable(); };
      tb.innerHTML = `
        <div class="hv-cmp-modal wide">
          <div class="hv-cmp-mhead">
            <strong style="font-size:17px;color:#54202D;"><i class="fa-solid fa-scale-balanced" style="color:#84384B;"></i> So Sánh Chi Tiết Sản Phẩm Hoa Viếng Blackstones</strong>
            <button type="button" onclick="window.hvCloseCompareTable()" style="border:none;background:#F1F5F9;width:34px;height:34px;border-radius:50%;cursor:pointer;font-size:18px;">&times;</button>
          </div>
          <div class="hv-cmp-mbody" id="hvCmpTableBody"></div>
        </div>
      `;
      document.body.appendChild(tb);
    }
  }

  function closePickerModal() {
    document.getElementById('hvCmpPickerBackdrop')?.classList.remove('open');
  }
  function closeCompareTable() {
    document.getElementById('hvCmpTableBackdrop')?.classList.remove('open');
  }
  window.hvCloseComparePicker = closePickerModal;
  window.hvCloseCompareTable = closeCompareTable;

  window.hvToggleCompareProduct = async function (prodOrId, e) {
    if (e && e.stopPropagation) { e.stopPropagation(); e.preventDefault(); }
    let prod = typeof prodOrId === 'object' ? prodOrId : null;
    if (!prod) {
      await ensureProductsLoaded();
      prod = allProductsCache.find(p => Number(p.id) === Number(prodOrId));
    }
    if (!prod) return;

    const list = getCompareList();
    const idx = list.findIndex(x => Number(x.id) === Number(prod.id));
    if (idx >= 0) {
      list.splice(idx, 1);
      saveCompareList(list);
      if (typeof window.showHvToast === 'function') window.showHvToast('Đã gỡ khỏi danh sách so sánh');
    } else {
      if (list.length >= MAX_COMPARE) {
        if (typeof window.showHvToast === 'function') window.showHvToast('Chỉ được so sánh tối đa 3 sản phẩm cùng lúc!');
        else alert('Chỉ được so sánh tối đa 3 sản phẩm cùng lúc!');
        dockCollapsed = false;
        renderCompareDock();
        return;
      }
      list.push({
        id: Number(prod.id),
        sku: prod.sku || ('HV-' + prod.id),
        name: prod.name,
        price: Number(prod.price || 0),
        original_price: Number(prod.original_price || 0),
        image: prod.image || '/uploads/sku_vong_hoa.jpg',
        category_id: prod.category_id || '',
        religion: prod.religion || 'all',
        style: prod.style || 'Trang trọng',
        flowers_used: prod.flowers_used || '',
        dimensions: prod.dimensions || '',
        freshness_duration: prod.freshness_duration || '',
        prep_time: prod.prep_time || '',
        delivery_policy: prod.delivery_policy || '',
        ribbon_spec: prod.ribbon_spec || '',
        warranty_policy: prod.warranty_policy || '',
        rating: prod.rating || 5.0,
        orders_count: prod.orders_count || 12
      });
      dockCollapsed = false;
      saveCompareList(list);
      if (typeof window.showHvToast === 'function') window.showHvToast(`Đã thêm "${prod.name}" vào so sánh (${list.length}/3)`);
    }
    if (document.getElementById('hvCmpPickerBackdrop')?.classList.contains('open')) {
      renderPickerContent(document.getElementById('hvCmpSearchInput')?.value || '');
    }
    if (document.getElementById('hvCmpTableBackdrop')?.classList.contains('open')) {
      if (getCompareList().length < 2) closeCompareTable();
      else window.hvOpenCompareTable();
    }
  };

  window.hvRemoveCompareId = function (id) {
    const list = getCompareList().filter(x => Number(x.id) !== Number(id));
    saveCompareList(list);
    if (document.getElementById('hvCmpTableBackdrop')?.classList.contains('open')) {
      if (list.length === 0) closeCompareTable();
      else window.hvOpenCompareTable();
    }
  };

  function renderCompareDock() {
    ensureShells();
    const list = getCompareList();
    const dock = document.getElementById('hvCmpDock');
    const pill = document.getElementById('hvCmpPill');
    if (!dock || !pill) return;

    if (list.length === 0) {
      dock.classList.remove('open');
      pill.classList.remove('show');
      return;
    }

    if (dockCollapsed) {
      dock.classList.remove('open');
      pill.classList.add('show');
      pill.innerHTML = `<i class="fa-solid fa-scale-balanced"></i> So sánh (${list.length}/3)`;
      return;
    }

    pill.classList.remove('show');
    dock.classList.add('open');

    const slotsHtml = [0, 1, 2].map(i => {
      const p = list[i];
      if (!p) {
        return `<div class="hv-cmp-slot empty" onclick="window.hvOpenComparePicker()"><i class="fa-solid fa-plus" style="border:1px dashed #94A3B8;padding:5px;border-radius:6px;margin-right:4px;"></i> Thêm sản phẩm</div>`;
      }
      return `
        <div class="hv-cmp-slot">
          <button type="button" class="hv-cmp-remove" title="Xóa" onclick="window.hvRemoveCompareId(${p.id})">&times;</button>
          <img src="${esc(p.image)}" alt="${esc(p.name)}" onerror="this.src='/uploads/sku_vong_hoa.jpg'">
          <div class="hv-cmp-slot-name">${esc(p.name)}</div>
        </div>
      `;
    }).join('');

    dock.innerHTML = `
      <div class="hv-cmp-slots">${slotsHtml}</div>
      <div class="hv-cmp-actions">
        <button type="button" class="hv-cmp-go-btn" ${list.length < 2 ? 'disabled' : ''} onclick="window.hvOpenCompareTable()">So sánh ngay</button>
        <button type="button" class="hv-cmp-collapse-btn" onclick="window.hvCollapseCompareDock()">Thu gọn <i class="fa-solid fa-chevron-down" style="font-size:11px;"></i></button>
      </div>
    `;
  }

  window.hvCollapseCompareDock = function () {
    dockCollapsed = true;
    renderCompareDock();
  };

  window.hvOpenComparePicker = async function () {
    ensureShells();
    document.getElementById('hvCmpPickerBackdrop').classList.add('open');
    document.getElementById('hvCmpPickerBody').innerHTML = '<div style="text-align:center;padding:30px;color:#64748B;"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải danh sách mẫu hoa...</div>';
    await ensureProductsLoaded();
    renderPickerContent('');
  };

  function renderPickerContent(query) {
    const body = document.getElementById('hvCmpPickerBody');
    if (!body) return;
    const q = (query || '').trim().toLowerCase();
    const comparedIds = new Set(getCompareList().map(x => Number(x.id)));
    const recentIds = getRecentIds();

    const filtered = allProductsCache.filter(p =>
      !q || String(p.name || '').toLowerCase().includes(q) || String(p.sku || '').toLowerCase().includes(q)
    );

    const recentProds = !q ? recentIds.map(id => allProductsCache.find(p => Number(p.id) === Number(id))).filter(Boolean).slice(0, 3) : [];
    const mainList = filtered.slice(0, 12);

    const cardHtml = (p) => {
      const isAdded = comparedIds.has(Number(p.id));
      return `
        <div class="hv-picker-card">
          <img src="${esc(p.image || '/uploads/sku_vong_hoa.jpg')}" alt="${esc(p.name)}" onerror="this.src='/uploads/sku_vong_hoa.jpg'">
          <div class="hv-picker-card-name">${esc(p.name)}</div>
          <div class="hv-picker-card-price">${fmtPrice(p.price)}</div>
          <button type="button" class="hv-picker-add-btn ${isAdded ? 'added' : ''}" onclick="window.hvToggleCompareProduct(${p.id}, event)">
            ${isAdded ? '<i class="fa-solid fa-check"></i> Đã thêm so sánh' : '<i class="fa-solid fa-plus"></i> Thêm so sánh'}
          </button>
        </div>
      `;
    };

    const existingInput = document.getElementById('hvCmpSearchInput');
    if (!existingInput) {
      body.innerHTML = `
        <div style="text-align:center;font-size:13.5px;font-weight:700;color:#334155;margin-bottom:10px;">Nhập tên Mẫu hoa hoặc Mã SKU để tìm</div>
        <div class="hv-cmp-search-wrap">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="text" id="hvCmpSearchInput" class="hv-cmp-search-input" placeholder="VD: Kệ hoa 2 tầng, Lan Hồ Điệp, KH-202..." oninput="window.hvFilterComparePicker(this.value)">
        </div>
        <div id="hvCmpPickerResults"></div>
      `;
    }
    const resBox = document.getElementById('hvCmpPickerResults');
    if (!resBox) return;
    resBox.innerHTML = `
      ${recentProds.length ? `
        <div style="font-size:13.5px;font-weight:800;color:#54202D;margin-bottom:10px;text-align:center;">Mẫu hoa đã xem gần nhất</div>
        <div class="hv-picker-grid" style="margin-bottom:18px;">${recentProds.map(cardHtml).join('')}</div>
      ` : ''}
      <div style="font-size:13.5px;font-weight:800;color:#54202D;margin-bottom:10px;text-align:center;">${q ? `Kết quả tìm kiếm (${filtered.length})` : 'Mẫu hoa viếng nổi bật & bán chạy 🔥'}</div>
      <div class="hv-picker-grid">${mainList.length ? mainList.map(cardHtml).join('') : '<div style="grid-column:1/-1;text-align:center;color:#94A3B8;padding:24px;">Không tìm thấy mẫu hoa phù hợp.</div>'}</div>
    `;
  }

  window.hvFilterComparePicker = function (val) { renderPickerContent(val); };

  window.hvOpenCompareTable = async function () {
    ensureShells();
    await ensureProductsLoaded();
    // Hydrate full technical specs from latest product catalog
    const list = getCompareList().map(item => {
      const full = allProductsCache.find(p => Number(p.id) === Number(item.id));
      return full ? { ...item, ...full } : item;
    });
    if (list.length < 1) return;

    const relLabel = (r) => {
      const map = { phatgiao: 'Tang lễ Phật Giáo', buddhism: 'Tang lễ Phật Giáo', conggiao: 'Tang lễ Công Giáo', catholic: 'Tang lễ Công Giáo', chung: 'Trang trọng hiện đại', all: 'Phù hợp mọi nghi thức' };
      return map[String(r || 'all').toLowerCase()] || 'Phù hợp mọi nghi thức';
    };
    const catLabel = (c) => {
      const map = { 'vong-hoa': 'Vòng Hoa Tang Lễ', 'ke-hoa': 'Kệ Hoa 2–3 Tầng', 'chau-hoa': 'Chậu Hoa Để Bàn', 'lan-ho-diep': 'Lan Hồ Điệp Cao Cấp', 'gio-trai-cay': 'Giỏ Trái Cây Kính Viếng' };
      return map[c] || c || 'Hoa Viếng Blackstones';
    };

    const cols = list.length < MAX_COMPARE ? [...list, null] : list;
    const colSpan = cols.length + 1;

    const specRow = (label, fn) => `
      <tr>
        <td class="lbl-col">${label}</td>
        ${cols.map(p => `<td>${p ? fn(p) : '<span style="color:#CBD5E1;">—</span>'}</td>`).join('')}
      </tr>
    `;

    document.getElementById('hvCmpTableBody').innerHTML = `
      <div class="hv-cmp-table-wrap">
        <table class="hv-cmp-table">
          <thead>
            <tr>
              <th class="lbl-col" style="vertical-align:middle;font-size:14px;color:#54202D;">So sánh sản phẩm<div style="font-size:11.5px;color:#64748B;font-weight:500;margin-top:4px;">Đối chiếu tối đa 3 mẫu hoa cùng lúc</div></th>
              ${cols.map(p => p ? `
                <th class="hv-cmp-prod-head">
                  <button type="button" class="hv-cmp-remove" style="top:8px;right:8px;" title="Gỡ mẫu này" onclick="window.hvRemoveCompareId(${p.id})">&times;</button>
                  <img src="${esc(p.image || '/uploads/sku_vong_hoa.jpg')}" alt="${esc(p.name)}" onerror="this.src='/uploads/sku_vong_hoa.jpg'">
                  <div class="p-name">${esc(p.name)}</div>
                  <div>
                    <span class="p-price">${fmtPrice(p.price)}</span>
                    ${Number(p.original_price) > Number(p.price) ? `<span class="p-orig">${fmtPrice(p.original_price)}</span>` : ''}
                  </div>
                  <div style="font-size:12px;color:#64748B;margin-top:4px;">
                    <span style="color:#F59E0B;">★ ${p.rating || '5.0'}</span> • Đã đặt ${p.orders_count || 18}+
                  </div>
                  <a href="/product-detail.html?id=${p.id}" class="p-cta"><i class="fa-solid fa-bolt"></i> Xem &amp; Đặt Ngay</a>
                </th>
              ` : `
                <th style="vertical-align:middle;text-align:center;min-width:190px;background:#FAFBFD;">
                  <button type="button" onclick="window.hvOpenComparePicker()" style="border:1.5px dashed #94A3B8;background:#fff;color:#2563EB;padding:16px 18px;border-radius:12px;font-weight:800;font-size:13px;cursor:pointer;font-family:inherit;">
                    <i class="fa-solid fa-plus" style="display:block;font-size:20px;margin-bottom:6px;"></i> Thêm sản phẩm so sánh
                  </button>
                </th>
              `).join('')}
            </tr>
          </thead>
          <tbody>
            <tr class="hv-cmp-group-row"><td colspan="${colSpan}"><i class="fa-solid fa-circle-info" style="color:#84384B;margin-right:6px;"></i> Thông tin cơ bản</td></tr>
            ${specRow('Mã sản phẩm (SKU)', p => `<strong>${esc(p.sku || 'HV-' + p.id)}</strong>`)}
            ${specRow('Danh mục', p => esc(catLabel(p.category_id)))}
            ${specRow('Nghi thức / Tôn giáo', p => esc(relLabel(p.religion)))}
            ${specRow('Phong cách thiết kế', p => esc(p.style || 'Trang nghiêm, hiện đại'))}

            <tr class="hv-cmp-group-row"><td colspan="${colSpan}"><i class="fa-solid fa-list-check" style="color:#84384B;margin-right:6px;"></i> Thông số &amp; Đặc điểm kỹ thuật</td></tr>
            ${specRow('Hoa chủ đạo / Thành phần', p => esc(p.flowers_used || 'Hoa tươi loại 1 tuyển chọn Đà Lạt & nhập khẩu'))}
            ${specRow('Kích thước tiêu chuẩn', p => esc(p.dimensions || 'Cao ~175cm – Rộng ~85cm'))}
            ${specRow('Độ tươi cam kết', p => esc(p.freshness_duration || 'Tươi bền 3–5 ngày trong điều kiện lễ viếng'))}
            ${specRow('Thời gian chuẩn bị', p => esc(p.prep_time || 'Cắm mới 45–60 phút sau khi xác nhận đơn'))}
            ${specRow('Quy cách dải băng rôn', p => esc(p.ribbon_spec || 'Miễn phí in dải băng lụa kim tuyến chuẩn lễ nghi'))}
            ${specRow('Giao hàng &amp; Bảo hành', p => esc(p.warranty_policy || 'Giao hỏa tốc 90–120 phút TP.HCM • Chụp ảnh duyệt 2 chiều'))}

            <tr class="hv-cmp-group-row"><td colspan="${colSpan}"><i class="fa-solid fa-award" style="color:#84384B;margin-right:6px;"></i> Đặc quyền dịch vụ Blackstones</td></tr>
            ${specRow('Hóa đơn điện tử VAT', () => '<span style="color:#15803D;font-weight:700;">✓ Xuất hóa đơn VAT doanh nghiệp trong 24h</span>')}
            ${specRow('Ưu đãi Tang lễ Blackstones', () => '<span style="color:#84384B;font-weight:700;">Giảm ngay 10% (Mã BLACKSTONES10) • Hội viên -5%</span>')}
          </tbody>
        </table>
      </div>
    `;
    document.getElementById('hvCmpTableBackdrop').classList.add('open');
  };

  function syncCompareButtons() {
    const comparedIds = new Set(getCompareList().map(x => Number(x.id)));
    document.querySelectorAll('[data-compare-pid]').forEach(btn => {
      const pid = Number(btn.dataset.comparePid);
      const isAdded = comparedIds.has(pid);
      btn.classList.toggle('added', isAdded);
      if (btn.classList.contains('hv-detail-meta-link')) {
        btn.innerHTML = isAdded
          ? '<i class="fa-solid fa-check"></i> Đã thêm so sánh'
          : '<i class="fa-solid fa-circle-plus"></i> So sánh';
      } else {
        btn.innerHTML = isAdded
          ? '<i class="fa-solid fa-check"></i> Đã thêm so sánh'
          : '<i class="fa-solid fa-circle-plus"></i> So sánh';
      }
    });
  }

  function mountDetailCompareBar() {
    const titleEl = document.getElementById('detailTitle');
    if (!titleEl || document.getElementById('hvDetailCompareBar')) return;
    const pid = Number(new URLSearchParams(window.location.search).get('id') || 0);
    if (!pid) return;
    recordRecentProduct(pid);

    const bar = document.createElement('div');
    bar.id = 'hvDetailCompareBar';
    bar.className = 'hv-detail-compare-bar';
    bar.innerHTML = `
      <span style="color:#F59E0B;font-weight:800;">★ 5.0</span>
      <button type="button" class="hv-detail-meta-link" onclick="document.getElementById('detailTechSpecs')?.scrollIntoView({behavior:'smooth',block:'center'})">
        <i class="fa-solid fa-ruler-combined"></i> Thông số
      </button>
      <button type="button" id="hvDetailCmpBtn" class="hv-detail-meta-link" data-compare-pid="${pid}" onclick="window.hvToggleCompareProduct(${pid}, event)">
        <i class="fa-solid fa-circle-plus"></i> So sánh
      </button>
    `;
    titleEl.insertAdjacentElement('afterend', bar);
    syncCompareButtons();
  }

  let _cmpObserver = null;
  let _cmpDebounce = null;
  let _cmpEnhancing = false;

  function enhanceProductCards() {
    if (window.innerWidth <= 768) return;
    if (_cmpEnhancing) return;
    _cmpEnhancing = true;
    if (_cmpObserver) _cmpObserver.disconnect();
    let addedAny = false;
    try {
      const cards = document.querySelectorAll('.product-card, .m3-prod-card, .prod-card');
      cards.forEach(card => {
        if (card.querySelector('.hv-card-cmp-btn')) return;
        const link = card.querySelector('a[href*="product-detail.html?id="]');
        if (!link) return;
        const m = link.getAttribute('href').match(/id=(\d+)/);
        if (!m) return;
        const pid = Number(m[1]);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hv-card-cmp-btn';
        btn.dataset.comparePid = String(pid);
        btn.innerHTML = '<i class="fa-solid fa-circle-plus"></i> So sánh';
        btn.onclick = (e) => window.hvToggleCompareProduct(pid, e);
        const targetBody = card.querySelector('.prod-card-body, .product-info, .card-body') || card;
        targetBody.appendChild(btn);
        addedAny = true;
      });
      if (addedAny) syncCompareButtons();
    } finally {
      _cmpEnhancing = false;
      if (_cmpObserver) _cmpObserver.observe(document.body, { childList: true, subtree: true });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    injectStyles();
    ensureShells();
    mountDetailCompareBar();
    enhanceProductCards();
    renderCompareDock();

    _cmpObserver = new MutationObserver(() => {
      if (_cmpEnhancing) return;
      clearTimeout(_cmpDebounce);
      _cmpDebounce = setTimeout(enhanceProductCards, 180);
    });
    _cmpObserver.observe(document.body, { childList: true, subtree: true });
  });
})();
