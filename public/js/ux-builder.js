// ux-builder.js - 1-to-1 Flatsome Visual Drag & Drop Page Builder Controller
let currentPath = '/';
let pageEdits = {};       // { uxId: { html, text, src, href, target, styles:{}, visibility, hover, deleted } }
let customBlocks = [];    // [{ uxId, parentUxId, position, html, label, type }]
let sectionOrder = [];    // ['sec-0', 'sec-1', ...]
let undoStack = [];
let redoStack = [];
let selectedUxId = null;
let expandedSections = new Set(['sec-0']);
let mediaCallback = null;
let draggedSecId = null;

// Check RBAC Auth
(function verifyAccess() {
  try {
    const u = JSON.parse(localStorage.getItem('bs_admin_session') || 'null');
    if (!u || !['super_admin', 'web_admin', 'editor'].includes((u.role || '').toLowerCase())) {
      window.location.href = '/login.html';
    }
  } catch (e) { window.location.href = '/login.html'; }
})();

function showToast(msg, isErr) {
  const t = document.getElementById('uxToast');
  t.textContent = msg;
  t.style.background = isErr ? '#DC2626' : '#16A34A';
  t.style.display = 'block';
  clearTimeout(window._uxT);
  window._uxT = setTimeout(() => { t.style.display = 'none'; }, 2800);
}

function snapshotHistory() {
  undoStack.push(JSON.stringify({ pageEdits, customBlocks, sectionOrder }));
  if (undoStack.length > 30) undoStack.shift();
  redoStack = [];
}

function undoAction() {
  if (!undoStack.length) return showToast('Không còn thao tác để hoàn tác.', true);
  redoStack.push(JSON.stringify({ pageEdits, customBlocks, sectionOrder }));
  const prev = JSON.parse(undoStack.pop());
  pageEdits = prev.pageEdits; customBlocks = prev.customBlocks; sectionOrder = prev.sectionOrder;
  reloadCanvasOnly();
  showToast('Đã hoàn tác (Undo).');
}

function redoAction() {
  if (!redoStack.length) return showToast('Không còn thao tác để làm lại.', true);
  undoStack.push(JSON.stringify({ pageEdits, customBlocks, sectionOrder }));
  const next = JSON.parse(redoStack.pop());
  pageEdits = next.pageEdits; customBlocks = next.customBlocks; sectionOrder = next.sectionOrder;
  reloadCanvasOnly();
  showToast('Đã làm lại (Redo).');
}

function getFrameDoc() {
  const f = document.getElementById('uxCanvasFrame');
  return f && (f.contentDocument || f.contentWindow.document);
}

function toggleSidebar() {
  const sb = document.getElementById('uxSidebar');
  sb.classList.toggle('collapsed');
  const icon = document.querySelector('#uxCollapseBtn i');
  icon.className = sb.classList.contains('collapsed') ? 'fa-solid fa-chevron-right' : 'fa-solid fa-chevron-left';
}

function setBreakpoint(w, btn) {
  document.getElementById('uxCanvasFrame').style.width = w;
  document.querySelectorAll('.ux-float-bar .ux-float-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
}

function loadTargetPage(pathVal) {
  currentPath = pathVal || '/';
  selectedUxId = null;
  undoStack = [];
  redoStack = [];
  const f = document.getElementById('uxCanvasFrame');
  f.src = currentPath + (currentPath.includes('?') ? '&' : '?') + 'ux_builder=1&_t=' + Date.now();
}

function reloadCanvasOnly() {
  const f = document.getElementById('uxCanvasFrame');
  f.src = currentPath + (currentPath.includes('?') ? '&' : '?') + 'ux_builder=1&_t=' + Date.now();
}

// =========================================================================
// INITIALIZE CANVAS INTERACTION (HOVER OUTLINE, CLICK TO SELECT, REPLAY)
// =========================================================================
document.getElementById('uxCanvasFrame').addEventListener('load', async function () {
  const doc = getFrameDoc();
  if (!doc) return;

  // Inject Flatsome-style blue hover/selection outline CSS inside iframe
  const style = doc.createElement('style');
  style.id = 'ux-builder-canvas-css';
  style.textContent = `
    [data-ux-id] { position: relative; transition: outline 0.1s ease; }
    [data-ux-hover="1"] { outline: 2px dashed #00A0D2 !important; outline-offset: -1px !important; cursor: pointer !important; }
    [data-ux-selected="1"] { outline: 2px solid #0073AA !important; outline-offset: -1px !important; }
    #ux-canvas-tag {
      position: fixed; z-index: 999999; background: #0073AA; color: #fff;
      font: 700 11px/1 system-ui, sans-serif; padding: 4px 8px; border-radius: 3px;
      pointer-events: none; display: none; box-shadow: 0 2px 8px rgba(0,0,0,0.25);
    }
    .ux-hidden { opacity: 0.25 !important; outline: 2px dotted #DC2626 !important; }
    .ux-hover-zoom:hover { transform: scale(1.06) !important; }
    .ux-hover-blur:hover { filter: blur(2px) !important; }
    .ux-hover-grayscale:hover { filter: grayscale(100%) !important; }
    .ux-hover-fade:hover { opacity: 0.78 !important; }
  `;
  doc.head.appendChild(style);

  const tag = doc.createElement('div');
  tag.id = 'ux-canvas-tag';
  doc.body.appendChild(tag);

  // Assign deterministic ux-ids
  const root = doc.querySelector('main') || doc.body;
  const sections = Array.from(root.children).filter(el => ['SECTION', 'DIV', 'ARTICLE'].includes(el.tagName) && !el.id?.startsWith('ux-'));
  sections.forEach((sec, sIdx) => {
    if (!sec.dataset.uxId) sec.dataset.uxId = `sec-${sIdx}`;
    const innerEls = sec.querySelectorAll('h1,h2,h3,h4,p,img,a,button');
    innerEls.forEach((el, eIdx) => {
      if (!el.dataset.uxId) el.dataset.uxId = `sec-${sIdx}-el-${eIdx}`;
    });
  });

  // Load saved page build from server on initial page load
  if (!undoStack.length && !redoStack.length) {
    try {
      const res = await fetch('/api/cms/page-build?path=' + encodeURIComponent(currentPath)).then(r => r.json());
      if (res && res.success) {
        pageEdits = res.edits || {};
        customBlocks = res.custom_blocks || [];
        sectionOrder = res.section_order || [];
      }
    } catch (e) {}
  }

  replayStateOnDoc(doc);
  bindCanvasEvents(doc, tag);
  renderElementTree();
});

function replayStateOnDoc(doc) {
  const root = doc.querySelector('main') || doc.body;

  // 1. Custom blocks
  customBlocks.forEach(blk => {
    if (doc.querySelector(`[data-ux-id="${blk.uxId}"]`)) return;
    const wrap = doc.createElement('div');
    wrap.innerHTML = blk.html;
    const node = wrap.firstElementChild;
    if (!node) return;
    node.dataset.uxId = blk.uxId;
    node.dataset.uxCustom = '1';
    const parent = blk.parentUxId ? doc.querySelector(`[data-ux-id="${blk.parentUxId}"]`) : root;
    if (parent) {
      if (blk.position === 'top' && parent.firstChild) parent.insertBefore(node, parent.firstChild);
      else parent.appendChild(node);
    }
  });

  // 2. Section order
  sectionOrder.forEach(uxId => {
    const el = doc.querySelector(`[data-ux-id="${uxId}"]`);
    if (el && el.parentElement === root) root.appendChild(el);
  });

  // 3. Per-element edits
  Object.entries(pageEdits).forEach(([uxId, ed]) => {
    const el = doc.querySelector(`[data-ux-id="${uxId}"]`);
    if (!el) return;
    if (ed.deleted) { el.remove(); return; }
    if (ed.html !== undefined) el.innerHTML = ed.html;
    if (ed.text !== undefined) el.textContent = ed.text;
    if (ed.src !== undefined && el.tagName === 'IMG') el.src = ed.src;
    if (ed.href !== undefined && el.tagName === 'A') el.setAttribute('href', ed.href);
    if (ed.target !== undefined && el.tagName === 'A') el.setAttribute('target', ed.target);
    if (ed.styles) {
      Object.entries(ed.styles).forEach(([k, v]) => { if (v !== '' && v != null) el.style[k] = v; });
    }
    el.classList.remove('ux-hidden', 'ux-only-desktop', 'ux-only-mobile', 'ux-hover-zoom', 'ux-hover-blur', 'ux-hover-grayscale', 'ux-hover-fade');
    if (ed.visibility === 'hidden') el.classList.add('ux-hidden');
    if (ed.visibility === 'desktop') el.classList.add('ux-only-desktop');
    if (ed.visibility === 'mobile') el.classList.add('ux-only-mobile');
    if (ed.hover && ed.hover !== 'none') el.classList.add('ux-hover-' + ed.hover);
  });
}

function getElementKind(el) {
  if (!el) return 'Element';
  const t = el.tagName;
  if (t === 'IMG') return 'Image';
  if (t === 'A' || t === 'BUTTON') return 'Button';
  if (['H1', 'H2', 'H3', 'H4', 'P'].includes(t)) return 'Text';
  return 'Section';
}

function getElementShortLabel(el) {
  if (!el) return '';
  if (el.tagName === 'IMG') return (el.alt || el.getAttribute('src') || 'Ảnh').split('/').pop().slice(0, 22);
  const h = el.querySelector && el.querySelector('h1,h2,h3,h4');
  const txt = (h ? h.textContent : el.textContent || '').replace(/\s+/g, ' ').trim();
  return txt.slice(0, 26) || el.id || el.dataset.uxId;
}

function bindCanvasEvents(doc, tag) {
  let hoveredEl = null;

  doc.addEventListener('mouseover', e => {
    const target = e.target.closest('[data-ux-id]');
    if (hoveredEl && hoveredEl !== target) hoveredEl.removeAttribute('data-ux-hover');
    hoveredEl = target;
    if (target) {
      target.setAttribute('data-ux-hover', '1');
      const rect = target.getBoundingClientRect();
      tag.textContent = `${getElementKind(target)} • ${getElementShortLabel(target)}`;
      tag.style.left = Math.max(4, rect.left) + 'px';
      tag.style.top = Math.max(4, rect.top - 22) + 'px';
      tag.style.display = 'block';
    } else {
      tag.style.display = 'none';
    }
  });

  doc.addEventListener('click', e => {
    const target = e.target.closest('[data-ux-id]');
    if (!target) return;
    e.preventDefault();
    e.stopPropagation();
    selectElement(target.dataset.uxId, true);
  }, true);
}

// =========================================================================
// VIEW 1: ELEMENT TREE (WITH DRAG & DROP REORDERING)
// =========================================================================
function renderElementTree() {
  const doc = getFrameDoc();
  if (!doc) return;
  const root = doc.querySelector('main') || doc.body;
  const topSections = Array.from(root.children).filter(el => el.dataset && el.dataset.uxId);

  let html = `<div style="font-size:11px; color:#A7AAAD; margin-bottom:8px; display:flex; justify-content:space-between;">
    <span><i class="fa-solid fa-grip-vertical"></i> Kéo thả để đổi thứ tự Section</span>
    <span>${topSections.length} khối</span>
  </div>`;

  topSections.forEach(sec => {
    const sid = sec.dataset.uxId;
    const isOpen = expandedSections.has(sid);
    const isSel = selectedUxId === sid;
    const isHidden = sec.classList.contains('ux-hidden');
    const children = Array.from(sec.querySelectorAll('[data-ux-id]')).slice(0, 18);

    html += `
      <div class="tree-node" draggable="true" data-sec-id="${sid}"
        ondragstart="onSecDragStart(event,'${sid}')"
        ondragover="onSecDragOver(event)"
        ondragleave="onSecDragLeave(event)"
        ondrop="onSecDrop(event,'${sid}')">
        <div class="tree-row ${isSel ? 'selected' : ''}" onclick="selectElement('${sid}', true)">
          <div class="tree-left">
            <span class="tree-caret" onclick="event.stopPropagation(); toggleSecExpand('${sid}')">
              <i class="fa-solid fa-caret-${isOpen ? 'down' : 'right'}"></i>
            </span>
            <i class="fa-solid fa-grip-vertical" style="opacity:0.45; font-size:11px;"></i>
            <span class="tree-type">${getElementKind(sec)}</span>
            <span class="tree-label">${getElementShortLabel(sec)} ${isHidden ? '(Ẩn)' : ''}</span>
          </div>
          <div class="tree-actions" onclick="event.stopPropagation()">
            <button class="tree-mini-btn" title="Chỉnh sửa" onclick="selectElement('${sid}', true)"><i class="fa-solid fa-gear"></i></button>
            <button class="tree-mini-btn" title="Nhân bản" onclick="duplicateElement('${sid}')"><i class="fa-regular fa-copy"></i></button>
            <button class="tree-mini-btn" title="Xóa" onclick="deleteElement('${sid}')"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
        <div class="tree-children ${isOpen ? 'open' : ''}">
          ${children.map(ch => {
            const cid = ch.dataset.uxId;
            return `<div class="tree-child-row ${selectedUxId === cid ? 'selected' : ''}" onclick="selectElement('${cid}', true)">
              <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                <strong>${getElementKind(ch)}</strong> · ${getElementShortLabel(ch)}
              </span>
              <i class="fa-solid fa-gear" style="font-size:11px; opacity:0.7;"></i>
            </div>`;
          }).join('')}
          <button type="button" class="ux-add-btn" style="margin:4px 0 6px; padding:5px; font-size:11.5px;" onclick="openAddElementsDrawer('${sid}')">
            + Add to Section
          </button>
        </div>
      </div>`;
  });

  html += `<button type="button" class="ux-add-btn" onclick="openAddElementsDrawer(null)">
    <i class="fa-solid fa-plus"></i> Add elements
  </button>`;

  document.getElementById('uxSidebarBody').innerHTML = html;
}

function toggleSecExpand(sid) {
  if (expandedSections.has(sid)) expandedSections.delete(sid);
  else expandedSections.add(sid);
  renderElementTree();
}

// Drag & Drop Section Reorder
function onSecDragStart(e, sid) { draggedSecId = sid; e.dataTransfer.effectAllowed = 'move'; }
function onSecDragOver(e) { e.preventDefault(); e.currentTarget.querySelector('.tree-row')?.classList.add('drag-over'); }
function onSecDragLeave(e) { e.currentTarget.querySelector('.tree-row')?.classList.remove('drag-over'); }
function onSecDrop(e, targetSid) {
  e.preventDefault();
  e.currentTarget.querySelector('.tree-row')?.classList.remove('drag-over');
  if (!draggedSecId || draggedSecId === targetSid) return;
  const doc = getFrameDoc();
  const root = doc.querySelector('main') || doc.body;
  const dragEl = doc.querySelector(`[data-ux-id="${draggedSecId}"]`);
  const tgtEl = doc.querySelector(`[data-ux-id="${targetSid}"]`);
  if (!dragEl || !tgtEl) return;

  snapshotHistory();
  root.insertBefore(dragEl, tgtEl);
  sectionOrder = Array.from(root.children).filter(el => el.dataset && el.dataset.uxId).map(el => el.dataset.uxId);
  renderElementTree();
  showToast('✓ Đã kéo thả đổi vị trí Section!');
}

// =========================================================================
// VIEW 2: + ADD ELEMENTS DRAWER (FLATSOME ADD CONTENT)
// =========================================================================
const UX_TEMPLATES = {
  section: { label: 'Section Mới', html: `<section style="background:#FFFFFF; border:1px solid #F0D5DD; border-radius:16px; padding:32px 24px; margin:24px auto; max-width:1240px;"><h2 style="color:#54202D; margin:0 0 10px; font-size:24px;">Tiêu đề Section mới</h2><p style="color:#475569; margin:0; line-height:1.7;">Bấm trực tiếp vào đoạn văn này để chỉnh sửa nội dung, cỡ chữ, màu sắc hoặc chèn thêm hình ảnh.</p></section>` },
  row2: { label: 'Row 2 Cột', html: `<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:20px; margin:20px auto; max-width:1240px;"><div style="background:#FFF; border:1px solid #F0D5DD; border-radius:12px; padding:20px;"><h3 style="color:#54202D; margin:0 0 8px;">Cột 1</h3><p style="color:#475569; margin:0;">Nội dung cột bên trái...</p></div><div style="background:#FFF; border:1px solid #F0D5DD; border-radius:12px; padding:20px;"><h3 style="color:#54202D; margin:0 0 8px;">Cột 2</h3><p style="color:#475569; margin:0;">Nội dung cột bên phải...</p></div></div>` },
  row3: { label: 'Row 3 Cột', html: `<div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:16px; margin:20px auto; max-width:1240px;"><div style="background:#FFF; border:1px solid #F0D5DD; border-radius:12px; padding:18px;"><h4 style="color:#54202D; margin:0 0 6px;">Mục 1</h4><p style="margin:0; color:#475569;">Mô tả ngắn...</p></div><div style="background:#FFF; border:1px solid #F0D5DD; border-radius:12px; padding:18px;"><h4 style="color:#54202D; margin:0 0 6px;">Mục 2</h4><p style="margin:0; color:#475569;">Mô tả ngắn...</p></div><div style="background:#FFF; border:1px solid #F0D5DD; border-radius:12px; padding:18px;"><h4 style="color:#54202D; margin:0 0 6px;">Mục 3</h4><p style="margin:0; color:#475569;">Mô tả ngắn...</p></div></div>` },
  gap: { label: 'Gap 30px', html: `<div style="height:30px; width:100%;"></div>` },
  divider: { label: 'Divider', html: `<div style="height:2px; background:#F0D5DD; margin:20px auto; max-width:1240px;"></div>` },
  title: { label: 'Heading / Title', html: `<h2 style="color:#54202D; font-size:26px; font-weight:800; text-align:center; margin:16px 0;">Tiêu Đề Nổi Bật Hoa Viếng Blackstones</h2>` },
  text: { label: 'Text', html: `<p style="color:#334155; font-size:15px; line-height:1.8; margin:12px 0;">Đoạn văn bản mới — click vào đây để sửa nội dung hoặc mở Open Text Editor.</p>` },
  image: { label: 'Image', html: `<img src="/uploads/sku_vong_hoa.jpg" alt="Hoa Viếng Blackstones" style="width:100%; max-width:480px; height:auto; border-radius:12px; display:block; margin:14px auto;">` },
  button: { label: 'Button', html: `<a href="/category.html" style="display:inline-flex; align-items:center; justify-content:center; gap:8px; background:#84384B; color:#FFFFFF; padding:12px 26px; border-radius:50px; font-weight:700; font-size:14px; text-decoration:none; margin:10px 0;">Đặt Hoa Ngay</a>` },
  banner: { label: 'Banner CTA', html: `<section style="background:linear-gradient(135deg,#54202D,#84384B); color:#FFF; border-radius:18px; padding:36px 24px; text-align:center; margin:24px auto; max-width:1240px;"><h2 style="margin:0 0 10px; font-size:26px; color:#FFF;">Ưu Đãi Đặt Hoa Tang Lễ Hỏa Tốc 90 Phút</h2><p style="margin:0 0 18px; opacity:0.9;">Tư vấn miễn phí câu chữ dải băng, chụp ảnh duyệt 2 chiều &amp; xuất VAT nhanh.</p><a href="tel:0868576777" style="display:inline-block; background:#D4AF37; color:#1D2327; padding:12px 28px; border-radius:50px; font-weight:800; text-decoration:none;">Gọi Hotline 0868 57 67 77</a></section>` },
  iconbox: { label: 'Icon Box', html: `<div style="display:flex; align-items:center; gap:14px; background:#FFF; border:1px solid #F0D5DD; border-radius:14px; padding:16px 20px; margin:12px 0;"><div style="width:46px; height:46px; border-radius:50%; background:#FCEAEF; color:#84384B; display:flex; align-items:center; justify-content:center; font-size:20px; flex-shrink:0;"><i class="fa-solid fa-award"></i></div><div><h4 style="margin:0 0 4px; color:#54202D;">Cam Kết Chuẩn Mực Blackstones</h4><p style="margin:0; font-size:13px; color:#64748B;">Hoa tươi loại 1, giao đúng giờ khâm liệm.</p></div></div>` },
  testimonial: { label: 'Testimonial', html: `<div style="background:#FAF5F6; border-left:4px solid #84384B; border-radius:0 12px 12px 0; padding:18px 22px; margin:16px 0;"><p style="margin:0 0 8px; font-style:italic; color:#334155;">"Kệ hoa rất trang trọng, giao kịp trước giờ lễ và có ảnh xác nhận rõ ràng. Rất hài lòng với dịch vụ Blackstones."</p><strong style="color:#54202D;">— Đại diện Khách hàng Doanh nghiệp TP.HCM</strong></div>` }
};

function openAddElementsDrawer(parentUxId) {
  const html = `
    <div class="insp-head">
      <button type="button" class="ux-icon-btn" onclick="renderElementTree()"><i class="fa-solid fa-chevron-left"></i></button>
      <strong style="font-size:14px;">ADD CONTENT (+ Thêm phần tử)</strong>
    </div>
    <input class="ux-input" id="uxSearchAdd" placeholder="Tìm kiếm phần tử (Section, Text, Image...)" oninput="filterAddTiles(this.value)" style="margin-bottom:8px;">
    <div class="add-cat-title">Bố cục (Layout)</div>
    <div class="add-grid">
      <div class="add-tile" data-k="section" onclick="addNewElement('section','${parentUxId || ''}')"><i class="fa-regular fa-square"></i><span>Section</span></div>
      <div class="add-tile" data-k="row2" onclick="addNewElement('row2','${parentUxId || ''}')"><i class="fa-solid fa-table-columns"></i><span>Row 2 Cột</span></div>
      <div class="add-tile" data-k="row3" onclick="addNewElement('row3','${parentUxId || ''}')"><i class="fa-solid fa-grip"></i><span>Row 3 Cột</span></div>
      <div class="add-tile" data-k="gap" onclick="addNewElement('gap','${parentUxId || ''}')"><i class="fa-solid fa-arrows-up-down"></i><span>Gap</span></div>
      <div class="add-tile" data-k="divider" onclick="addNewElement('divider','${parentUxId || ''}')"><i class="fa-solid fa-minus"></i><span>Divider</span></div>
    </div>
    <div class="add-cat-title">Nội dung (Content)</div>
    <div class="add-grid">
      <div class="add-tile" data-k="title" onclick="addNewElement('title','${parentUxId || ''}')"><i class="fa-solid fa-heading"></i><span>Title / Heading</span></div>
      <div class="add-tile" data-k="text" onclick="addNewElement('text','${parentUxId || ''}')"><i class="fa-solid fa-align-left"></i><span>Text</span></div>
      <div class="add-tile" data-k="image" onclick="addNewElement('image','${parentUxId || ''}')"><i class="fa-regular fa-image"></i><span>Image</span></div>
      <div class="add-tile" data-k="button" onclick="addNewElement('button','${parentUxId || ''}')"><i class="fa-solid fa-hand-pointer"></i><span>Button</span></div>
      <div class="add-tile" data-k="banner" onclick="addNewElement('banner','${parentUxId || ''}')"><i class="fa-solid fa-panorama"></i><span>Banner CTA</span></div>
      <div class="add-tile" data-k="iconbox" onclick="addNewElement('iconbox','${parentUxId || ''}')"><i class="fa-regular fa-star"></i><span>Icon Box</span></div>
      <div class="add-tile" data-k="testimonial" onclick="addNewElement('testimonial','${parentUxId || ''}')"><i class="fa-solid fa-quote-left"></i><span>Testimonial</span></div>
    </div>
  `;
  document.getElementById('uxSidebarBody').innerHTML = html;
}

function filterAddTiles(q) {
  q = (q || '').toLowerCase();
  document.querySelectorAll('.add-tile').forEach(t => {
    t.style.display = t.textContent.toLowerCase().includes(q) ? 'block' : 'none';
  });
}

function addNewElement(type, parentUxId) {
  const tpl = UX_TEMPLATES[type];
  if (!tpl) return;
  const doc = getFrameDoc();
  const root = doc.querySelector('main') || doc.body;
  const parent = parentUxId ? doc.querySelector(`[data-ux-id="${parentUxId}"]`) : root;
  if (!parent) return;

  snapshotHistory();
  const uxId = `custom-${type}-${Date.now().toString(36)}`;
  const wrap = doc.createElement('div');
  wrap.innerHTML = tpl.html;
  const node = wrap.firstElementChild;
  node.dataset.uxId = uxId;
  node.dataset.uxCustom = '1';
  node.querySelectorAll('h1,h2,h3,h4,p,img,a,button').forEach((ch, idx) => {
    ch.dataset.uxId = `${uxId}-ch-${idx}`;
  });
  parent.appendChild(node);

  customBlocks.push({ uxId, parentUxId: parentUxId || '', position: 'bottom', html: node.outerHTML, label: tpl.label, type });
  node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  selectElement(uxId, true);
  showToast(`✓ Đã thêm phần tử ${tpl.label}!`);
}

// =========================================================================
// VIEW 3: ELEMENT INSPECTOR (TEXT / IMAGE / BUTTON / SECTION)
// =========================================================================
function selectElement(uxId, openInspector) {
  const doc = getFrameDoc();
  if (!doc) return;
  doc.querySelectorAll('[data-ux-selected="1"]').forEach(el => el.removeAttribute('data-ux-selected'));
  const el = doc.querySelector(`[data-ux-id="${uxId}"]`);
  if (!el) return;
  selectedUxId = uxId;
  el.setAttribute('data-ux-selected', '1');
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

  if (openInspector) renderElementInspector(el);
  else renderElementTree();
}

function ensureEdit(uxId) {
  if (!pageEdits[uxId]) pageEdits[uxId] = { styles: {} };
  if (!pageEdits[uxId].styles) pageEdits[uxId].styles = {};
  return pageEdits[uxId];
}

function applyLiveStyle(prop, val) {
  const doc = getFrameDoc();
  const el = doc && doc.querySelector(`[data-ux-id="${selectedUxId}"]`);
  if (!el) return;
  el.style[prop] = val;
  ensureEdit(selectedUxId).styles[prop] = val;
}

function rgbToHex(rgb) {
  if (!rgb || rgb.startsWith('#')) return rgb || '#54202D';
  const m = rgb.match(/\d+/g);
  if (!m || m.length < 3) return '#54202D';
  return '#' + m.slice(0, 3).map(x => Number(x).toString(16).padStart(2, '0')).join('');
}

function renderElementInspector(el) {
  const kind = getElementKind(el);
  const uxId = el.dataset.uxId;
  const cs = getFrameDoc().defaultView.getComputedStyle(el);
  const ed = pageEdits[uxId] || {};
  const vis = ed.visibility || 'visible';
  const curFontPx = parseInt(cs.fontSize, 10) || 16;
  const curColor = rgbToHex(cs.color);
  const curBg = rgbToHex(cs.backgroundColor);

  let bodyHtml = `
    <div class="insp-head">
      <button type="button" class="ux-icon-btn" onclick="renderElementTree()" title="Quay lại cây phần tử"><i class="fa-solid fa-chevron-left"></i></button>
      <div style="flex:1; min-width:0;">
        <div style="font-weight:800; font-size:14px;">${kind}</div>
        <div style="font-size:11px; color:#A7AAAD; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${getElementShortLabel(el)}</div>
      </div>
      <button type="button" class="ux-icon-btn" title="Nhân bản" onclick="duplicateElement('${uxId}')"><i class="fa-regular fa-copy"></i></button>
      <button type="button" class="ux-icon-btn" title="Xóa phần tử" style="color:#F87171;" onclick="deleteElement('${uxId}')"><i class="fa-solid fa-trash"></i></button>
    </div>`;

  // 1. IMAGE INSPECTOR
  if (kind === 'Image') {
    const curW = el.style.width ? parseInt(el.style.width, 10) : 100;
    const curH = el.style.height && el.style.height !== 'auto' ? parseInt(el.style.height, 10) : '';
    const curRad = parseInt(cs.borderRadius, 10) || 0;
    bodyHtml += `
      <div class="insp-group">
        <div class="insp-group-title">Hình ảnh (Media)</div>
        <img id="inspImgPreview" src="${el.src}" style="width:100%; height:130px; object-fit:cover; border-radius:6px; border:1px solid #3C434A; margin-bottom:8px;">
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:10px;">
          <button type="button" class="ux-btn-ghost" onclick="openMediaPicker(url => updateImageSrc(url))"><i class="fa-regular fa-image"></i> Change Media</button>
          <button type="button" class="ux-btn-ghost" onclick="updateImageSrc('/uploads/sku_vong_hoa.jpg')">Mặc định</button>
        </div>
        <div class="insp-field">
          <label>Width (%) <span id="lblImgW">${curW}%</span></label>
          <input type="range" class="ux-range" min="20" max="100" value="${curW}" oninput="document.getElementById('lblImgW').textContent=this.value+'%'; applyLiveStyle('width', this.value+'%')">
        </div>
        <div class="insp-field">
          <label>Chiều cao (Height px)</label>
          <input type="number" class="ux-input" value="${curH}" placeholder="auto" oninput="applyLiveStyle('height', this.value ? this.value+'px' : 'auto')">
        </div>
        <div class="insp-field">
          <label>Bo góc (Border Radius px) <span id="lblImgR">${curRad}px</span></label>
          <input type="range" class="ux-range" min="0" max="100" value="${curRad}" oninput="document.getElementById('lblImgR').textContent=this.value+'px'; applyLiveStyle('borderRadius', this.value+'px')">
        </div>
        <div class="insp-field">
          <label>Image Hover Effect</label>
          <select class="ux-select" onchange="setHoverEffect(this.value)">
            <option value="none" ${(ed.hover || 'none') === 'none' ? 'selected' : ''}>None</option>
            <option value="zoom" ${ed.hover === 'zoom' ? 'selected' : ''}>Zoom</option>
            <option value="blur" ${ed.hover === 'blur' ? 'selected' : ''}>Blur</option>
            <option value="grayscale" ${ed.hover === 'grayscale' ? 'selected' : ''}>Grayscale</option>
            <option value="fade" ${ed.hover === 'fade' ? 'selected' : ''}>Fade</option>
          </select>
        </div>
      </div>`;
  }

  // 2. TEXT / HEADING INSPECTOR
  if (kind === 'Text') {
    bodyHtml += `
      <div class="insp-group">
        <div class="insp-group-title">Nội dung (Text)</div>
        <button type="button" class="ux-btn-update" style="width:100%; height:32px; font-size:12px; margin-bottom:8px;" onclick="openRichTextModal()">
          <i class="fa-solid fa-pen-to-square"></i> Open Text Editor (Soạn thảo trực quan)
        </button>
        <textarea class="ux-textarea" id="inspHtmlBox" oninput="updateElementHtml(this.value)">${el.innerHTML}</textarea>
      </div>
      <div class="insp-group">
        <div class="insp-group-title">Typography</div>
        <div class="insp-field">
          <label>Font size <span id="lblFs">${curFontPx}px</span></label>
          <input type="range" class="ux-range" min="11" max="54" value="${curFontPx}" oninput="document.getElementById('lblFs').textContent=this.value+'px'; applyLiveStyle('fontSize', this.value+'px')">
        </div>
        <div class="insp-field">
          <label>Line height</label>
          <input type="range" class="ux-range" min="1.0" max="2.4" step="0.05" value="1.5" oninput="applyLiveStyle('lineHeight', this.value)">
        </div>
        <div class="insp-field">
          <label>Text align</label>
          <div class="align-btns">
            <button type="button" class="align-btn" onclick="applyLiveStyle('textAlign','left')"><i class="fa-solid fa-align-left"></i></button>
            <button type="button" class="align-btn" onclick="applyLiveStyle('textAlign','center')"><i class="fa-solid fa-align-center"></i></button>
            <button type="button" class="align-btn" onclick="applyLiveStyle('textAlign','right')"><i class="fa-solid fa-align-right"></i></button>
            <button type="button" class="align-btn" onclick="applyLiveStyle('textAlign','justify')"><i class="fa-solid fa-align-justify"></i></button>
          </div>
        </div>
        <div class="insp-field">
          <label>Text color</label>
          <input type="color" value="${curColor}" style="width:100%; height:32px; border:none; border-radius:4px;" oninput="applyLiveStyle('color', this.value)">
        </div>
      </div>`;
  }

  // 3. BUTTON / LINK INSPECTOR
  if (kind === 'Button') {
    const href = el.getAttribute('href') || '';
    bodyHtml += `
      <div class="insp-group">
        <div class="insp-group-title">Button &amp; Liên kết</div>
        <div class="insp-field">
          <label>Nhãn nút (Text)</label>
          <input class="ux-input" value="${el.textContent.trim().replace(/"/g, '&quot;')}" oninput="updateElementText(this.value)">
        </div>
        ${el.tagName === 'A' ? `<div class="insp-field">
          <label>Đường dẫn (Link URL)</label>
          <input class="ux-input" value="${href.replace(/"/g, '&quot;')}" oninput="updateElementHref(this.value)">
        </div>` : ''}
        <div class="insp-field">
          <label>Màu nền nút</label>
          <input type="color" value="${curBg}" style="width:100%; height:32px; border:none; border-radius:4px;" oninput="applyLiveStyle('backgroundColor', this.value)">
        </div>
        <div class="insp-field">
          <label>Màu chữ</label>
          <input type="color" value="${curColor}" style="width:100%; height:32px; border:none; border-radius:4px;" oninput="applyLiveStyle('color', this.value)">
        </div>
        <div class="insp-field">
          <label>Bo góc (Radius px)</label>
          <input type="range" class="ux-range" min="0" max="50" value="${parseInt(cs.borderRadius, 10) || 8}" oninput="applyLiveStyle('borderRadius', this.value+'px')">
        </div>
      </div>`;
  }

  // 4. SECTION / CONTAINER INSPECTOR
  if (kind === 'Section') {
    bodyHtml += `
      <div class="insp-group">
        <div class="insp-group-title">Background &amp; Bố cục Section</div>
        <div class="insp-field">
          <label>Màu nền (Background Color)</label>
          <input type="color" value="${curBg}" style="width:100%; height:32px; border:none; border-radius:4px;" oninput="applyLiveStyle('backgroundColor', this.value)">
        </div>
        <div class="insp-field">
          <button type="button" class="ux-btn-ghost" style="width:100%;" onclick="openMediaPicker(url => { applyLiveStyle('backgroundImage', 'url('+url+')'); applyLiveStyle('backgroundSize','cover'); })">
            <i class="fa-regular fa-image"></i> Chọn Ảnh Nền Section
          </button>
        </div>
        <div class="insp-field">
          <label>Padding Trên / Dưới (px)</label>
          <input type="range" class="ux-range" min="0" max="90" value="${parseInt(cs.paddingTop, 10) || 24}" oninput="applyLiveStyle('paddingTop', this.value+'px'); applyLiveStyle('paddingBottom', this.value+'px')">
        </div>
        <button type="button" class="ux-add-btn" onclick="openAddElementsDrawer('${uxId}')">+ Add Element vào Section này</button>
      </div>`;
  }

  // 5. COMMON ADVANCED (MARGIN & VISIBILITY)
  bodyHtml += `
    <div class="insp-group">
      <div class="insp-group-title">Advanced &amp; Visibility</div>
      <div class="insp-field">
        <label>Margin (Top / Right / Bottom / Left px)</label>
        <div class="margin-4grid">
          <input class="ux-input" placeholder="T" onchange="applyLiveStyle('marginTop', this.value ? this.value+'px' : '')">
          <input class="ux-input" placeholder="R" onchange="applyLiveStyle('marginRight', this.value ? this.value+'px' : '')">
          <input class="ux-input" placeholder="B" onchange="applyLiveStyle('marginBottom', this.value ? this.value+'px' : '')">
          <input class="ux-input" placeholder="L" onchange="applyLiveStyle('marginLeft', this.value ? this.value+'px' : '')">
        </div>
      </div>
      <div class="insp-field">
        <label>Visibility (Hiển thị thiết bị)</label>
        <select class="ux-select" onchange="setElementVisibility(this.value)">
          <option value="visible" ${vis === 'visible' ? 'selected' : ''}>Visible (Hiện tất cả)</option>
          <option value="desktop" ${vis === 'desktop' ? 'selected' : ''}>Only for Desktop</option>
          <option value="mobile" ${vis === 'mobile' ? 'selected' : ''}>Only for Mobile</option>
          <option value="hidden" ${vis === 'hidden' ? 'selected' : ''}>Hidden (Ẩn phần tử)</option>
        </select>
      </div>
    </div>
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
      <button type="button" class="ux-btn-ghost" onclick="renderElementTree()">Đóng</button>
      <button type="button" class="ux-btn-update" style="height:34px; font-size:12.5px;" onclick="renderElementTree(); showToast('Đã áp dụng — bấm Update để xuất bản!');">Apply</button>
    </div>`;

  document.getElementById('uxSidebarBody').innerHTML = bodyHtml;
}

// Element Mutation Helpers
function updateElementHtml(val) {
  const el = getFrameDoc()?.querySelector(`[data-ux-id="${selectedUxId}"]`);
  if (!el) return;
  el.innerHTML = val;
  ensureEdit(selectedUxId).html = val;
}
function updateElementText(val) {
  const el = getFrameDoc()?.querySelector(`[data-ux-id="${selectedUxId}"]`);
  if (!el) return;
  el.textContent = val;
  ensureEdit(selectedUxId).text = val;
}
function updateElementHref(val) {
  const el = getFrameDoc()?.querySelector(`[data-ux-id="${selectedUxId}"]`);
  if (!el) return;
  el.setAttribute('href', val);
  ensureEdit(selectedUxId).href = val;
}
function updateImageSrc(url) {
  const el = getFrameDoc()?.querySelector(`[data-ux-id="${selectedUxId}"]`);
  if (!el) return;
  snapshotHistory();
  el.src = url;
  ensureEdit(selectedUxId).src = url;
  const prev = document.getElementById('inspImgPreview');
  if (prev) prev.src = url;
  showToast('✓ Đã thay đổi hình ảnh!');
}
function setHoverEffect(val) {
  const el = getFrameDoc()?.querySelector(`[data-ux-id="${selectedUxId}"]`);
  if (!el) return;
  el.classList.remove('ux-hover-zoom', 'ux-hover-blur', 'ux-hover-grayscale', 'ux-hover-fade');
  if (val !== 'none') el.classList.add('ux-hover-' + val);
  ensureEdit(selectedUxId).hover = val;
}
function setElementVisibility(val) {
  const el = getFrameDoc()?.querySelector(`[data-ux-id="${selectedUxId}"]`);
  if (!el) return;
  el.classList.remove('ux-hidden', 'ux-only-desktop', 'ux-only-mobile');
  if (val === 'hidden') el.classList.add('ux-hidden');
  if (val === 'desktop') el.classList.add('ux-only-desktop');
  if (val === 'mobile') el.classList.add('ux-only-mobile');
  ensureEdit(selectedUxId).visibility = val;
}

function duplicateElement(uxId) {
  const doc = getFrameDoc();
  const el = doc?.querySelector(`[data-ux-id="${uxId}"]`);
  if (!el || !el.parentElement) return;
  snapshotHistory();
  const clone = el.cloneNode(true);
  const newId = `custom-dup-${Date.now().toString(36)}`;
  clone.dataset.uxId = newId;
  clone.dataset.uxCustom = '1';
  clone.removeAttribute('data-ux-selected');
  el.parentElement.insertBefore(clone, el.nextSibling);
  customBlocks.push({ uxId: newId, parentUxId: el.parentElement.dataset?.uxId || '', position: 'bottom', html: clone.outerHTML, label: 'Bản sao ' + getElementKind(el), type: 'dup' });
  renderElementTree();
  showToast('✓ Đã nhân bản phần tử!');
}

function deleteElement(uxId) {
  if (!confirm('Xóa phần tử này khỏi trang?')) return;
  const doc = getFrameDoc();
  const el = doc?.querySelector(`[data-ux-id="${uxId}"]`);
  snapshotHistory();
  if (el) el.remove();
  customBlocks = customBlocks.filter(b => b.uxId !== uxId);
  ensureEdit(uxId).deleted = true;
  selectedUxId = null;
  renderElementTree();
  showToast('Đã xóa phần tử.');
}

// =========================================================================
// MEDIA PICKER & OPEN TEXT EDITOR MODALS
// =========================================================================
async function openMediaPicker(cb) {
  mediaCallback = cb;
  document.getElementById('uxMediaModal').style.display = 'flex';
  const r = await fetch('/api/cms/media').then(res => res.json());
  const files = r.files || [];
  document.getElementById('uxMediaPickerGrid').innerHTML = files.map(f => `
    <div class="ux-media-item" onclick="pickMediaUrl('${f.url}')">
      <img src="${f.url}" alt="${f.name}" loading="lazy">
      <div style="padding:4px 6px; font-size:11px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${f.name}</div>
    </div>
  `).join('');
}
function pickMediaUrl(url) {
  closeMediaModal();
  if (mediaCallback) mediaCallback(url);
}
function closeMediaModal() { document.getElementById('uxMediaModal').style.display = 'none'; }

function uploadAndPickMedia(inp) {
  const file = inp.files && inp.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async function () {
    const r = await fetch('/api/cms/media', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name, dataUrl: reader.result })
    }).then(res => res.json());
    if (r.success && r.url) pickMediaUrl(r.url);
  };
  reader.readAsDataURL(file);
}

function openRichTextModal() {
  const el = getFrameDoc()?.querySelector(`[data-ux-id="${selectedUxId}"]`);
  if (!el) return;
  document.getElementById('uxRichTextArea').innerHTML = el.innerHTML;
  document.getElementById('uxRichTextModal').style.display = 'flex';
}
function closeRichTextModal() { document.getElementById('uxRichTextModal').style.display = 'none'; }
function applyRichTextModal() {
  const html = document.getElementById('uxRichTextArea').innerHTML;
  updateElementHtml(html);
  const box = document.getElementById('inspHtmlBox');
  if (box) box.value = html;
  closeRichTextModal();
  showToast('✓ Đã cập nhật văn bản!');
}

// =========================================================================
// PUBLISH & RESET PAGE BUILD
// =========================================================================
async function publishPageBuild() {
  const r = await fetch('/api/cms/page-build', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      page_path: currentPath,
      edits: pageEdits,
      custom_blocks: customBlocks,
      section_order: sectionOrder
    })
  }).then(res => res.json());
  if (r.success) showToast('✓ Đã xuất bản thay đổi UX Builder lên Frontend live!');
  else showToast('Lỗi khi xuất bản!', true);
}

async function resetCurrentPage() {
  if (!confirm(`Khôi phục trang ${currentPath} về giao diện mặc định ban đầu?`)) return;
  await fetch('/api/cms/page-build?path=' + encodeURIComponent(currentPath), { method: 'DELETE' });
  pageEdits = {}; customBlocks = []; sectionOrder = []; undoStack = []; redoStack = [];
  reloadCanvasOnly();
  showToast('Đã khôi phục trang về mặc định!');
}

// Init page from query param ?page=/gioi-thieu.html
document.addEventListener('DOMContentLoaded', () => {
  const p = new URLSearchParams(window.location.search).get('page');
  if (p) {
    document.getElementById('uxPageSelect').value = p;
    loadTargetPage(p);
  }
});
