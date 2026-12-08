// admin.js - Cổng Quản Trị Toàn Diện Blackstones CMS & ORDERSYS POS Dispatch

let adminOrders = [];
let adminProducts = [];
let adminArticles = [];
let adminCustomers = [];
let adminMedia = [];
let adminSuppliers = [];
let adminSettings = {};
let currentActiveTab = "dashboardTab";
let editingProductId = null;
let editingArticleId = null;
let selectedOrderIdForQc = null;
let selectedOrderForIncident = null;

const STATUS_MAP = {
  PENDING: { label: "Chờ Xác Nhận", badgeClass: "badge-pending" },
  CHECKING: { label: "Đang Đối Soát Sao Kê", badgeClass: "badge-checking" },
  CRAFTING: { label: "Thợ Đang Cắm", badgeClass: "badge-crafting" },
  PHOTO_APPROVAL: { label: "Chờ Duyệt Ảnh QC", badgeClass: "badge-approval" },
  SHIPPING: { label: "Đang Giao Hoa", badgeClass: "badge-shipping" },
  DELIVERED: { label: "Đã Bàn Giao", badgeClass: "badge-delivered" },
  CANCELLED: { label: "Đã Hủy / Hoàn Tiền", badgeClass: "badge-cancelled" },
};

function formatVND(amount) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(amount);
}

// 1. Chuyển Tab (WordPress Style)
function switchAdminTab(tabId) {
  currentActiveTab = tabId;
  document.querySelectorAll(".admin-tab-pane").forEach((el) => el.classList.remove("active"));
  document.querySelectorAll(".wp-menu a").forEach((el) => el.classList.remove("active"));

  const target = document.getElementById(tabId);
  if (target) target.classList.add("active");

  const link = document.querySelector(`.wp-menu a[onclick="switchAdminTab('${tabId}')"]`);
  if (link) link.classList.add("active");

  if (tabId === "dashboardTab") loadDashboard();
  else if (tabId === "ordersTab") loadOrders();
  else if (tabId === "supplierTab") loadSupplierPortal();
  else if (tabId === "productsTab") loadProducts();
  else if (tabId === "customersTab") loadCustomers();
  else if (tabId === "postsTab") loadArticles();
  else if (tabId === "mediaTab") loadMedia();
  else if (tabId === "incidentsTab") loadIncidents();
  else if (tabId === "settingsTab") loadSettings();
}

// 2. Dashboard KPIs & Biểu Đồ Doanh Thu 7 Ngày
async function loadDashboard() {
  try {
    const res = await fetch("/api/admin/stats");
    const stats = await res.json();

    document.getElementById("statTotalOrders").textContent = stats.totalOrders || 0;
    document.getElementById("statRevenue").textContent = formatVND(stats.paidRevenue || 0);
    document.getElementById("statSuccessRate").textContent = `${stats.successRate || 100}%`;
    document.getElementById("statRefundRate").textContent = `${stats.refundRate || 0}%`;
    document.getElementById("statIncidents").textContent = stats.incidentCount || 0;
    document.getElementById("statCrafting").textContent = stats.craftingCount || 0;

    // Render Biểu đồ thanh doanh thu 7 ngày (CSS Bar Chart)
    const chartWrap = document.getElementById("barChartContainer");
    if (chartWrap && stats.chartRevenue) {
      const maxVal = Math.max(...stats.chartRevenue.map((c) => c.amount), 1);
      chartWrap.innerHTML = stats.chartRevenue.map((c) => {
        const pct = Math.max(12, Math.round((c.amount / maxVal) * 100));
        return `
          <div class="bar-col">
            <div style="font-size:0.7rem; color:#b38b2d; font-weight:700;">${(c.amount / 1000000).toFixed(1)}M</div>
            <div class="bar-fill" style="height:${pct}%;"></div>
            <span class="bar-label">${c.day}</span>
          </div>
        `;
      }).join("");
    }
  } catch (err) {
    console.error("Lỗi Dashboard:", err);
  }
}

// 3. Quản Lý Đơn Hàng & POS Dispatch (Xử lý 30+ Đơn Cùng Lúc)
async function loadOrders() {
  try {
    const res = await fetch("/api/admin/orders");
    const data = await res.json();
    adminOrders = data.orders || [];
    renderOrdersTable();
  } catch (err) {
    console.error("Lỗi đơn hàng:", err);
  }
}

function renderOrdersTable() {
  const tbody = document.getElementById("ordersTableBody");
  if (!tbody) return;

  if (adminOrders.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:30px; color:#888;">Chưa có đơn hàng nào phát sinh.</td></tr>`;
    return;
  }

  tbody.innerHTML = adminOrders.map((o) => {
    const st = STATUS_MAP[o.order_status] || { label: o.order_status, badgeClass: "badge-pending" };
    const isPaid = o.payment_status === "PAID";
    const skus = (o.items || []).map((i) => i.sku).join(", ") || "BLS-H01";

    return `
      <tr>
        <td>
          <strong style="color:var(--admin-active); font-size:0.92rem;">${o.order_code}</strong>
          <div style="font-size:0.75rem; color:#646970;">SKU: <strong style="color:#b38b2d;">${skus}</strong></div>
          <div style="font-size:0.72rem; color:#8c8f94;">${new Date(o.created_at).toLocaleString("vi-VN")}</div>
        </td>
        <td>
          <div style="font-weight:700;">${o.customer_name}</div>
          <div style="font-size:0.8rem; color:#646970;">📞 ${o.customer_phone}</div>
        </td>
        <td>
          <div style="font-weight:700;">${o.receiver_name} (${o.receiver_phone || "Gia quyến"})</div>
          <div style="font-size:0.8rem; color:#2c3338;">📍 ${o.delivery_address}</div>
          <div style="font-size:0.8rem; color:#b45309; font-weight:700;">⏰ ${o.delivery_time} (${o.delivery_date})</div>
          ${o.ribbon_text ? `<div style="font-size:0.75rem; color:#854d0e; background:#fef3c7; padding:2px 6px; border-radius:4px; margin-top:3px;">🎗️ "${o.ribbon_text}"</div>` : ""}
        </td>
        <td>
          <div style="font-weight:800; font-size:0.95rem;">${formatVND(o.final_amount)}</div>
          <div>
            <span class="badge ${isPaid ? "badge-paid" : "badge-unpaid"}">
              ${isPaid ? "✓ Đã Thanh Toán" : (o.payment_status === "CHECKING" ? "⏳ Đang Đối Soát" : "Chờ Quét QR")}
            </span>
            ${!isPaid ? `
              <button onclick="confirmPayment(${o.id})" class="btn-sm btn-sm-primary" style="margin-top:4px; font-size:0.7rem; display:block;">
                Xác Nhận Tiền Vào
              </button>
            ` : ""}
          </div>
        </td>
        <td>
          <span class="badge ${st.badgeClass}">${st.label}</span>
          <div style="font-size:0.75rem; color:#2271b1; margin-top:4px; font-weight:600;">
            🏢 ${o.supplier_name || "Chưa gán xưởng"}
          </div>
          ${o.proof_photo_before ? `<div style="font-size:0.72rem; color:#008a20; margin-top:2px;">📸 Đã có ảnh xưởng</div>` : ""}
        </td>
        <td>
          <select onchange="updateOrderStatus(${o.id}, this.value)" class="form-select" style="padding:4px; font-size:0.78rem;">
            <option value="PENDING" ${o.order_status === "PENDING" ? "selected" : ""}>Chờ Xác Nhận</option>
            <option value="CRAFTING" ${o.order_status === "CRAFTING" ? "selected" : ""}>Thợ Đang Cắm</option>
            <option value="PHOTO_APPROVAL" ${o.order_status === "PHOTO_APPROVAL" ? "selected" : ""}>Duyệt Ảnh QC</option>
            <option value="SHIPPING" ${o.order_status === "SHIPPING" ? "selected" : ""}>Đang Giao Hoa</option>
            <option value="DELIVERED" ${o.order_status === "DELIVERED" ? "selected" : ""}>Đã Bàn Giao</option>
            <option value="CANCELLED" ${o.order_status === "CANCELLED" ? "selected" : ""}>Hủy Đơn</option>
          </select>
        </td>
        <td>
          <div style="display:flex; flex-direction:column; gap:4px;">
            <button onclick="openQcModal(${o.id})" class="btn-sm btn-sm-gold">📸 Upload Ảnh QC</button>
            <button onclick="printPosTicket(${o.id})" class="btn-sm" style="font-size:0.75rem;">🖨️ In Phiếu POS</button>
            <button onclick="openIncidentModal(${o.id})" class="btn-sm btn-sm-danger">⚠️ Sự Cố</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

// Tính năng Điều Phối Tự Động 30 Đơn Hàng (Auto-Dispatch Engine)
async function triggerAutoDispatch() {
  if (!confirm("Kích hoạt thuật toán điều phối thông minh chia 30+ đơn hàng cho các xưởng cắm hoa Blackstones gần nhất?")) return;
  try {
    const res = await fetch("/api/admin/orders/auto-dispatch", { method: "POST" });
    const data = await res.json();
    alert(data.message || "Đã điều phối thành công!");
    loadOrders();
    loadDashboard();
  } catch (err) {
    alert("Lỗi điều phối: " + err.message);
  }
}

// In phiếu cắm hoa POS
function printPosTicket(orderId) {
  const o = adminOrders.find((x) => x.id === orderId);
  if (!o) return;

  const ticketHtml = `
    <div class="pos-ticket">
      <div style="text-align:center; font-weight:bold; font-size:1.1rem;">BLACKSTONES FLORAL POS</div>
      <div style="text-align:center; font-size:0.75rem; border-bottom:1px dashed #000; padding-bottom:6px; margin-bottom:8px;">
        PHIẾU ĐIỀU PHỐI CẮM HOA TANG LỄ
      </div>
      <div><strong>MÃ ĐƠN: ${o.order_code}</strong></div>
      <div>NGÀY LẬP: ${new Date(o.created_at).toLocaleString("vi-VN")}</div>
      <div style="border-bottom:1px dashed #000; margin:6px 0;"></div>
      <div><strong>HẸN GIAO: ${o.delivery_time} (${o.delivery_date})</strong></div>
      <div>ĐỊA CHỈ: ${o.delivery_address}</div>
      <div>NGƯỜI NHẬN: ${o.receiver_name} (${o.receiver_phone || "Gia quyến"})</div>
      <div style="border-bottom:1px dashed #000; margin:6px 0;"></div>
      <div style="background:#eee; padding:6px; margin:4px 0;">
        <strong>🎗️ NỘI DUNG BĂNG RÔN:</strong><br/>
        "${o.ribbon_text || "KÍNH VIẾNG"}"
      </div>
      <div style="border-bottom:1px dashed #000; margin:6px 0;"></div>
      <div><strong>SẢN PHẨM:</strong></div>
      ${(o.items || []).map((i) => `<div>- [${i.sku}] ${i.product_title} x${i.quantity}</div>`).join("")}
      <div style="margin-top:10px; font-size:0.75rem; text-align:center;">
        YÊU CẦU: CHỤP ẢNH XƯỞNG GỬI DUYỆT TRƯỚC KHI GIAO XE!
      </div>
    </div>
  `;

  document.getElementById("posTicketContent").innerHTML = ticketHtml;
  document.getElementById("posPrintModal").classList.add("active");
}

function closePosModal() {
  document.getElementById("posPrintModal").classList.remove("active");
}

function doPrintTicket() {
  window.print();
}

// 4. Bảng Điều Khiển Bên Thứ 3 / Nhà Cung Cấp Hoa (Supplier Portal)
async function loadSupplierPortal() {
  try {
    const res = await fetch("/api/supplier/orders");
    const data = await res.json();
    const orders = data.orders || [];
    const tbody = document.getElementById("supplierOrdersTableBody");

    if (orders.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:30px; color:#888;">Chưa có đơn hàng nào được gán cho xưởng.</td></tr>`;
      return;
    }

    tbody.innerHTML = orders.map((o) => `
      <tr>
        <td>
          <strong style="color:var(--admin-active);">${o.order_code}</strong>
          <div style="font-size:0.75rem; color:#854d0e;">Hẹn: ${o.delivery_time}</div>
        </td>
        <td>${(o.items || []).map((i) => `<div><strong>[${i.sku}]</strong> ${i.product_title} x${i.quantity}</div>`).join("")}</td>
        <td>
          <div style="background:#fef3c7; padding:4px 8px; border-radius:4px; font-size:0.8rem; color:#854d0e;">
            🎗️ "${o.ribbon_text || "Kính viếng"}"
          </div>
        </td>
        <td>
          <span class="badge ${o.supplier_status === 'ACCEPTED' ? 'badge-crafting' : (o.supplier_status === 'READY' ? 'badge-delivered' : 'badge-pending')}">
            ${o.supplier_status}
          </span>
        </td>
        <td>
          ${o.proof_photo_before ? `<img src="${o.proof_photo_before}" style="width:50px; height:50px; object-fit:cover; border-radius:4px;" />` : `<span style="font-size:0.75rem; color:#8c8f94;">Chưa tải ảnh xưởng</span>`}
        </td>
        <td>
          <div style="display:flex; gap:6px;">
            <button onclick="respondSupplierOrder(${o.id}, 'ACCEPT')" class="btn-sm btn-sm-success">Nhận Đơn</button>
            <button onclick="respondSupplierOrder(${o.id}, 'READY')" class="btn-sm btn-sm-primary">Đã Cắm Xong</button>
            <button onclick="openQcModal(${o.id})" class="btn-sm btn-sm-gold">Tải Ảnh Lên</button>
            <button onclick="respondSupplierOrder(${o.id}, 'REJECT')" class="btn-sm btn-sm-danger">Từ Chối</button>
          </div>
        </td>
      </tr>
    `).join("");
  } catch (err) {
    console.error(err);
  }
}

async function respondSupplierOrder(orderId, action) {
  let rejectReason = "";
  if (action === "REJECT") {
    rejectReason = prompt("Vui lòng nhập lý do từ chối (ví dụ: Hết hoa tươi / Quá tải):");
    if (!rejectReason) return;
  }

  try {
    const res = await fetch(`/api/supplier/orders/${orderId}/respond`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, rejectReason }),
    });
    if (res.ok) {
      alert("Đã cập nhật trạng thái đơn hàng của xưởng!");
      loadSupplierPortal();
      loadOrders();
    }
  } catch (err) {
    alert("Lỗi: " + err.message);
  }
}

// 5. Quản Lý Sản Phẩm Toàn Diện (Sửa Mọi Thông Tin)
async function loadProducts() {
  try {
    const res = await fetch("/api/products?limit=100");
    const data = await res.json();
    adminProducts = data.products || [];
    renderProductsTable();
  } catch (err) {
    console.error(err);
  }
}

function renderProductsTable() {
  const tbody = document.getElementById("adminProductsTableBody");
  tbody.innerHTML = adminProducts.map((p) => `
    <tr>
      <td><img src="${p.main_image}" style="width:48px; height:48px; object-fit:cover; border-radius:4px;" /></td>
      <td><strong style="color:#b38b2d;">${p.sku}</strong></td>
      <td>
        <strong>${p.title}</strong>
        <div style="font-size:0.75rem; color:#646970;">${p.category_name}</div>
      </td>
      <td><strong>${formatVND(p.price)}</strong></td>
      <td>${p.stock}</td>
      <td><span class="badge badge-delivered">${p.style}</span></td>
      <td><span class="badge badge-approval">${p.religion}</span></td>
      <td>
        <div style="display:flex; gap:6px;">
          <button onclick="openEditProductModal(${p.id})" class="btn-sm btn-sm-primary">Sửa Toàn Bộ</button>
          <button onclick="deleteProduct(${p.id})" class="btn-sm btn-sm-danger">Xóa</button>
        </div>
      </td>
    </tr>
  `).join("");
}

function openEditProductModal(productId) {
  const p = adminProducts.find((x) => x.id === productId);
  if (!p) return;
  editingProductId = productId;

  document.getElementById("editProdSku").value = p.sku;
  document.getElementById("editProdTitle").value = p.title;
  document.getElementById("editProdPrice").value = p.price;
  document.getElementById("editProdOrigPrice").value = p.original_price || p.price;
  document.getElementById("editProdStock").value = p.stock || 20;
  document.getElementById("editProdImage").value = p.main_image;
  document.getElementById("editProdFlowers").value = p.flower_types || "";
  document.getElementById("editProdMeaning").value = p.meaning || "";
  document.getElementById("editProdStyle").value = p.style || "trang_trong";
  document.getElementById("editProdReligion").value = p.religion || "truyen_thong";
  document.getElementById("editProdTag").value = p.tag || "";

  document.getElementById("editProductModal").classList.add("active");
}

function closeEditProductModal() {
  document.getElementById("editProductModal").classList.remove("active");
  editingProductId = null;
}

async function handleSaveEditProduct(e) {
  e.preventDefault();
  if (!editingProductId) return;

  const payload = {
    sku: document.getElementById("editProdSku").value.trim(),
    title: document.getElementById("editProdTitle").value.trim(),
    price: Number(document.getElementById("editProdPrice").value),
    originalPrice: Number(document.getElementById("editProdOrigPrice").value),
    stock: Number(document.getElementById("editProdStock").value),
    mainImage: document.getElementById("editProdImage").value.trim(),
    flowerTypes: document.getElementById("editProdFlowers").value.trim(),
    meaning: document.getElementById("editProdMeaning").value.trim(),
    style: document.getElementById("editProdStyle").value,
    religion: document.getElementById("editProdReligion").value,
    tag: document.getElementById("editProdTag").value.trim(),
  };

  try {
    const res = await fetch(`/api/admin/products/${editingProductId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      alert("✓ Đã cập nhật toàn bộ thông tin sản phẩm thành công!");
      closeEditProductModal();
      loadProducts();
    }
  } catch (err) {
    alert("Lỗi: " + err.message);
  }
}

async function deleteProduct(productId) {
  if (!confirm("Bạn có chắc chắn muốn xóa sản phẩm này khỏi hệ thống?")) return;
  try {
    const res = await fetch(`/api/admin/products/${productId}`, { method: "DELETE" });
    if (res.ok) {
      alert("✓ Đã xóa sản phẩm thành công!");
      loadProducts();
    } else {
      alert("Lỗi khi xóa sản phẩm");
    }
  } catch (err) {
    alert("Lỗi: " + err.message);
  }
}

async function handleAddProduct(e) {
  e.preventDefault();
  const payload = {
    categoryId: Number(document.getElementById("pCat").value),
    title: document.getElementById("pTitle").value.trim(),
    price: Number(document.getElementById("pPrice").value),
    originalPrice: Number(document.getElementById("pOrigPrice").value) || Number(document.getElementById("pPrice").value),
    mainImage: document.getElementById("pImage").value.trim(),
    flowerTypes: document.getElementById("pFlowers").value.trim(),
    style: document.getElementById("pStyle").value,
    religion: document.getElementById("pReligion").value,
    tag: document.getElementById("pTag").value.trim(),
    meaning: document.getElementById("pMeaning").value.trim(),
  };

  try {
    const res = await fetch("/api/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      alert("✓ Đã thêm sản phẩm mới thành công!");
      document.getElementById("addProductForm").reset();
      loadProducts();
    } else {
      const data = await res.json();
      alert("Lỗi thêm sản phẩm: " + (data.error || "Không rõ nguyên nhân"));
    }
  } catch (err) {
    alert("Lỗi: " + err.message);
  }
}

// 6. Quản Lý Bài Viết Blog SEO (Sửa Toàn Bộ & Xóa)
async function loadArticles() {
  try {
    const res = await fetch("/api/articles");
    const data = await res.json();
    adminArticles = data.articles || [];
    renderArticlesTable();
  } catch (err) {
    console.error(err);
  }
}

function renderArticlesTable() {
  const tbody = document.getElementById("adminArticlesTableBody");
  tbody.innerHTML = adminArticles.map((a) => `
    <tr>
      <td><img src="${a.image}" style="width:48px; height:48px; object-fit:cover; border-radius:4px;" /></td>
      <td>
        <strong>${a.title}</strong>
        <div style="font-size:0.75rem; color:#646970;">${a.slug}</div>
      </td>
      <td><span class="badge badge-checking">${a.category}</span></td>
      <td>${a.author}</td>
      <td>${a.published_date}</td>
      <td>
        <div style="display:flex; gap:6px;">
          <button onclick="openEditArticleModal(${a.id})" class="btn-sm btn-sm-primary">Sửa Bài</button>
          <button onclick="deleteArticle(${a.id})" class="btn-sm btn-sm-danger">Xóa</button>
        </div>
      </td>
    </tr>
  `).join("");
}

function openEditArticleModal(articleId) {
  const a = adminArticles.find((x) => x.id === articleId);
  if (!a) return;
  editingArticleId = articleId;

  document.getElementById("editArtTitle").value = a.title;
  document.getElementById("editArtCategory").value = a.category;
  document.getElementById("editArtAuthor").value = a.author;
  document.getElementById("editArtImage").value = a.image;
  document.getElementById("editArtSummary").value = a.summary;
  document.getElementById("editArtContent").value = a.content;

  document.getElementById("editArticleModal").classList.add("active");
}

function closeEditArticleModal() {
  document.getElementById("editArticleModal").classList.remove("active");
  editingArticleId = null;
}

async function handleSaveEditArticle(e) {
  e.preventDefault();
  if (!editingArticleId) return;

  const payload = {
    title: document.getElementById("editArtTitle").value.trim(),
    category: document.getElementById("editArtCategory").value,
    author: document.getElementById("editArtAuthor").value.trim(),
    image: document.getElementById("editArtImage").value.trim(),
    summary: document.getElementById("editArtSummary").value.trim(),
    content: document.getElementById("editArtContent").value.trim(),
  };

  try {
    const res = await fetch(`/api/admin/articles/${editingArticleId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      alert("✓ Đã cập nhật toàn bộ bài viết thành công!");
      closeEditArticleModal();
      loadArticles();
    }
  } catch (err) {
    alert("Lỗi: " + err.message);
  }
}

async function deleteArticle(id) {
  if (!confirm("Bạn có chắc chắn muốn xóa bài viết này?")) return;
  try {
    const res = await fetch(`/api/admin/articles/${id}`, { method: "DELETE" });
    if (res.ok) {
      alert("Đã xóa bài viết!");
      loadArticles();
    }
  } catch (err) {
    alert("Lỗi: " + err.message);
  }
}

// 7. Khách Hàng CRM
async function loadCustomers() {
  try {
    const res = await fetch("/api/admin/customers");
    const data = await res.json();
    adminCustomers = data.customers || [];
    const tbody = document.getElementById("customersTableBody");

    tbody.innerHTML = adminCustomers.map((c) => `
      <tr>
        <td><strong>${c.name}</strong></td>
        <td>📞 ${c.phone}</td>
        <td>${c.email || "Chưa có email"}</td>
        <td><span class="badge ${c.group_type === 'VIP_DOANH_NGHIEP' ? 'badge-gold' : 'badge-delivered'}">${c.group_type}</span></td>
        <td><strong>${formatVND(c.total_spent)}</strong></td>
        <td><strong>${c.orders_count}</strong> đơn</td>
        <td>${c.notes || ""}</td>
      </tr>
    `).join("");
  } catch (err) {
    console.error(err);
  }
}

// 8. Cài Đặt Thời Tiết & Giờ Cao Điểm (Settings)
async function loadSettings() {
  try {
    const res = await fetch("/api/settings");
    const data = await res.json();
    adminSettings = data.settings || {};

    document.getElementById("setWeatherStatus").value = adminSettings.weather_status || "NORMAL";
    document.getElementById("setWeatherNotice").value = adminSettings.weather_notice || "";
    document.getElementById("setRushHourActive").value = adminSettings.rush_hour_active ? "1" : "0";
    document.getElementById("setRushHourNotice").value = adminSettings.rush_hour_notice || "";
    document.getElementById("setWeatherFee").value = adminSettings.weather_fee_percent || 5;
    document.getElementById("setRushDelay").value = adminSettings.rush_hour_delay_min || 30;
  } catch (err) {
    console.error(err);
  }
}

async function handleSaveSettings(e) {
  e.preventDefault();
  const payload = {
    weatherStatus: document.getElementById("setWeatherStatus").value,
    weatherNotice: document.getElementById("setWeatherNotice").value.trim(),
    rushHourActive: Number(document.getElementById("setRushHourActive").value),
    rushHourNotice: document.getElementById("setRushHourNotice").value.trim(),
    weatherFeePercent: Number(document.getElementById("setWeatherFee").value),
    rushHourDelayMin: Number(document.getElementById("setRushDelay").value),
  };

  try {
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      alert("✓ Đã cập nhật cài đặt điều phối thời tiết & giờ cao điểm!");
      loadSettings();
    }
  } catch (err) {
    alert("Lỗi: " + err.message);
  }
}

// 9. Upload Ảnh từ Thiết Bị (Local File)
async function handleFileUpload(fileInput, targetInputId) {
  const file = fileInput.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, base64Data: e.target.result }),
      });
      const data = await res.json();
      if (res.ok) {
        document.getElementById(targetInputId).value = data.url;
        alert(`✓ Đã upload ảnh thành công từ máy tính: ${data.url}`);
      }
    } catch (err) {
      alert("Lỗi upload: " + err.message);
    }
  };
  reader.readAsDataURL(file);
}

// Media Library
async function loadMedia() {
  try {
    const res = await fetch("/api/admin/media");
    const data = await res.json();
    adminMedia = data.media || [];
    const container = document.getElementById("mediaGridContainer");
    if (!container) return;

    if (adminMedia.length === 0) {
      container.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:30px; color:#888;">Chưa có ảnh upload trong kho media.</div>`;
      return;
    }

    container.innerHTML = adminMedia.map((m) => `
      <div style="background:#fff; border:1px solid var(--admin-border); border-radius:6px; overflow:hidden;">
        <img src="${m.url}" style="width:100%; height:110px; object-fit:cover;" />
        <div style="padding:6px 8px; font-size:0.75rem;">
          <div style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"><strong>${m.filename}</strong></div>
          <button onclick="navigator.clipboard.writeText('${m.url}'); alert('Đã sao chép: ${m.url}')" class="btn-sm" style="width:100%; margin-top:4px; font-size:0.7rem;">Copy URL</button>
        </div>
      </div>
    `).join("");
  } catch (err) {
    console.error(err);
  }
}

// QC Modal
function openQcModal(orderId) {
  selectedOrderIdForQc = orderId;
  const o = adminOrders.find((x) => x.id === orderId);
  if (!o) return;
  document.getElementById("qcModalOrderCode").textContent = o.order_code;
  document.getElementById("qcPhotoBeforeInput").value = o.proof_photo_before || "";
  document.getElementById("qcPhotoAfterInput").value = o.proof_photo_after || "";
  document.getElementById("qcModal").classList.add("active");
}
function closeQcModal() {
  document.getElementById("qcModal").classList.remove("active");
}
async function saveQcPhotos() {
  if (!selectedOrderIdForQc) return;
  const proofBefore = document.getElementById("qcPhotoBeforeInput").value.trim();
  const proofAfter = document.getElementById("qcPhotoAfterInput").value.trim();
  try {
    const res = await fetch(`/api/admin/orders/${selectedOrderIdForQc}/proof`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ proofBefore, proofAfter }),
    });
    if (res.ok) {
      alert("Đã lưu ảnh thực tế sản phẩm!");
      closeQcModal();
      loadOrders();
    }
  } catch (err) {
    alert("Lỗi: " + err.message);
  }
}

// Incident Modal
function openIncidentModal(orderId) {
  selectedOrderForIncident = adminOrders.find((x) => x.id === orderId);
  if (!selectedOrderForIncident) return;
  document.getElementById("incidentOrderCode").textContent = selectedOrderForIncident.order_code;
  document.getElementById("incidentModal").classList.add("active");
}
function closeIncidentModal() {
  document.getElementById("incidentModal").classList.remove("active");
}
async function handleSaveIncident(e) {
  e.preventDefault();
  if (!selectedOrderForIncident) return;
  const payload = {
    orderId: selectedOrderForIncident.id,
    orderCode: selectedOrderForIncident.order_code,
    issueType: document.getElementById("incidentIssueType").value,
    faultParty: document.getElementById("incidentFaultParty").value,
    penaltyAmount: Number(document.getElementById("incidentPenaltyAmount").value) || 0,
    compensationType: document.getElementById("incidentCompensationType").value,
    compensationAmount: Number(document.getElementById("incidentCompensationAmount").value) || 0,
    notes: document.getElementById("incidentNotes").value.trim(),
  };
  try {
    const res = await fetch("/api/admin/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      alert("Đã áp dụng chế tài vi phạm và bồi thường sự cố!");
      closeIncidentModal();
      loadOrders();
    }
  } catch (err) {
    alert("Lỗi: " + err.message);
  }
}

async function loadIncidents() {
  try {
    const res = await fetch("/api/admin/incidents");
    const data = await res.json();
    const incidents = data.incidents || [];
    const tbody = document.getElementById("incidentsTableBody");
    tbody.innerHTML = incidents.map((inc) => `
      <tr>
        <td><strong>${inc.order_code}</strong></td>
        <td><span class="badge badge-cancelled">${inc.issue_type}</span></td>
        <td><strong>${inc.fault_party}</strong></td>
        <td style="color:var(--admin-danger); font-weight:700;">-${formatVND(inc.penalty_amount)}</td>
        <td>${inc.compensation_type} (${formatVND(inc.compensation_amount)})</td>
        <td>${inc.notes}</td>
      </tr>
    `).join("");
  } catch (err) {
    console.error(err);
  }
}

async function confirmPayment(orderId) {
  if (!confirm("Xác nhận tiền đã vào tài khoản ngân hàng của Blackstones?")) return;
  try {
    const res = await fetch(`/api/admin/orders/${orderId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentStatus: "PAID", orderStatus: "CRAFTING" }),
    });
    if (res.ok) {
      alert("Đã cập nhật thanh toán!");
      loadOrders();
    }
  } catch (err) {
    alert("Lỗi: " + err.message);
  }
}

async function updateOrderStatus(orderId, newStatus) {
  try {
    await fetch(`/api/admin/orders/${orderId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderStatus: newStatus }),
    });
    loadOrders();
  } catch (err) {
    alert("Lỗi: " + err.message);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  loadDashboard();
  loadOrders();
  const formAddProd = document.getElementById("addProductForm");
  if (formAddProd) formAddProd.addEventListener("submit", handleAddProduct);
  const formEditProd = document.getElementById("editProductForm");
  if (formEditProd) formEditProd.addEventListener("submit", handleSaveEditProduct);
  const formAddArt = document.getElementById("addArticleForm");
  if (formAddArt) formAddArt.addEventListener("submit", handleAddArticle);
  const formEditArt = document.getElementById("editArticleForm");
  if (formEditArt) formEditArt.addEventListener("submit", handleSaveEditArticle);
  const formInc = document.getElementById("incidentForm");
  if (formInc) formInc.addEventListener("submit", handleSaveIncident);
  const formSet = document.getElementById("settingsForm");
  if (formSet) formSet.addEventListener("submit", handleSaveSettings);
});

async function handleAddArticle(e) {
  e.preventDefault();
  const payload = {
    title: document.getElementById("artTitle").value.trim(),
    category: document.getElementById("artCategory").value,
    author: document.getElementById("artAuthor").value.trim() || "Chuyên Gia Tang Lễ Blackstones",
    image: document.getElementById("artImage").value.trim(),
    summary: document.getElementById("artSummary").value.trim(),
    content: document.getElementById("artContent").value.trim(),
  };

  try {
    const res = await fetch("/api/admin/articles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      alert("✓ Đã đăng bài viết SEO mới thành công!");
      document.getElementById("addArticleForm").reset();
      loadArticles();
    } else {
      const data = await res.json();
      alert("Lỗi đăng bài: " + (data.error || "Không rõ nguyên nhân"));
    }
  } catch (err) {
    alert("Lỗi: " + err.message);
  }
}
