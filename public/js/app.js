// app.js - Storefront logic for Hoa Viếng Blackstones

const HOTLINE_NUMBER = "0868576777";

const AppState = {
  cart: JSON.parse(localStorage.getItem("blackstones_cart") || "[]"),
  discountCode: localStorage.getItem("blackstones_promo") || "",
  discountPercent: 0,
  allProducts: [],
  filteredProducts: [],
  displayedCount: 12,
  currentTab: "all",
};

function formatVND(amount) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(Number(amount || 0));
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function saveCart() {
  localStorage.setItem("blackstones_cart", JSON.stringify(AppState.cart));
  updateCartBadge();
}

function updateCartBadge() {
  const count = AppState.cart.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
  document.querySelectorAll(".cart-badge, #cartCountBadge").forEach((el) => {
    el.textContent = count;
  });
}

function addToCart(productId, title, price, image, ribbonText = "") {
  const idNum = Number(productId);
  const existing = AppState.cart.find((item) => Number(item.productId) === idNum);
  if (existing) {
    existing.quantity += 1;
    if (ribbonText) existing.ribbonText = ribbonText;
  } else {
    AppState.cart.push({
      productId: idNum,
      title,
      price: Number(price),
      image,
      quantity: 1,
      ribbonText,
    });
  }
  saveCart();
  showToast(`Đã thêm "${title}" vào giỏ hàng!`);
}

function quickOrder(productId, title, price, image, ribbonText = "") {
  addToCart(productId, title, price, image, ribbonText);
  window.location.href = "/cart.html";
}

function showToast(msg) {
  const toast = document.createElement("div");
  toast.textContent = msg;
  toast.style.position = "fixed";
  toast.style.bottom = "88px";
  toast.style.right = "24px";
  toast.style.background = "#3B5568";
  toast.style.border = "1px solid #D4AF37";
  toast.style.color = "#FCFBF8";
  toast.style.padding = "12px 20px";
  toast.style.borderRadius = "999px";
  toast.style.boxShadow = "0 10px 25px rgba(59,85,104,0.25)";
  toast.style.zIndex = "99999";
  toast.style.fontSize = "0.875rem";
  toast.style.fontWeight = "600";
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2800);
}

function copyCode(code) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(code).catch(() => {});
  }
  localStorage.setItem("blackstones_promo", code);
  showToast(`📋 Đã sao chép mã ưu đãi ${code}!`);
}

// ============================================================
// HERO SLIDER
// ============================================================
function initHeroSlider() {
  const slider = document.getElementById("heroSlider");
  if (!slider) return;
  const slides = Array.from(slider.querySelectorAll(".hero-slide"));
  const dots = Array.from(document.querySelectorAll("#sliderDots .dot"));
  const prevBtn = document.getElementById("heroPrev");
  const nextBtn = document.getElementById("heroNext");
  if (!slides.length) return;

  let current = 0;
  let timer = null;

  function goTo(index) {
    current = (index + slides.length) % slides.length;
    slides.forEach((s, i) => s.classList.toggle("active", i === current));
    dots.forEach((d, i) => d.classList.toggle("active", i === current));
  }

  function startAuto() {
    stopAuto();
    timer = setInterval(() => goTo(current + 1), 5000);
  }

  function stopAuto() {
    if (timer) clearInterval(timer);
  }

  if (prevBtn) prevBtn.addEventListener("click", () => { goTo(current - 1); startAuto(); });
  if (nextBtn) nextBtn.addEventListener("click", () => { goTo(current + 1); startAuto(); });
  dots.forEach((dot, i) => {
    dot.addEventListener("click", () => { goTo(i); startAuto(); });
  });

  startAuto();
}

// ============================================================
// PRODUCT SHOWCASE & TABS
// ============================================================
function buildProductCardHtml(p) {
  const sku = p.sku || `BS-${String(p.id).padStart(3, "0")}`;
  const img = p.image || "/uploads/prod_1.jpg";
  const hasDiscount = p.original_price && Number(p.original_price) > Number(p.price);
  const safeName = escapeHtml(p.name);
  const jsName = String(p.name || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const jsImg = String(img).replace(/\\/g, "\\\\").replace(/'/g, "\\'");

  return `
    <div class="product-card">
      <a href="/product-detail.html?id=${p.id}" class="product-img-wrap" style="display:block;">
        <img src="${escapeHtml(img)}" alt="${safeName}" loading="lazy" onerror="this.src='/uploads/prod_1.jpg'">
        <span class="badge-fast"><i class="fa-solid fa-bolt"></i> Giao nhanh 2h</span>
      </a>
      <div class="product-info">
        <div class="product-sku">${escapeHtml(sku)}</div>
        <a href="/product-detail.html?id=${p.id}" style="text-decoration:none;">
          <h3 class="product-name">${safeName}</h3>
        </a>
        <div class="product-price-row">
          ${hasDiscount ? `<span class="price-original">${formatVND(p.original_price)}</span>` : ""}
          <span class="price-sale">${formatVND(p.price)}</span>
        </div>
        <button type="button" class="btn-quick-order" onclick="addToCart(${p.id}, '${jsName}', ${Number(p.price)}, '${jsImg}')">
          <i class="fa-solid fa-bag-shopping"></i> Đặt Nhanh
        </button>
      </div>
    </div>
  `;
}

function renderProductsGrid() {
  const grid = document.getElementById("productShowcaseGrid");
  if (!grid) return;

  const slice = AppState.filteredProducts.slice(0, AppState.displayedCount);
  if (!slice.length) {
    grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:40px; color:var(--text-muted);">Chưa có sản phẩm phù hợp trong danh mục này.</div>`;
  } else {
    grid.innerHTML = slice.map(buildProductCardHtml).join("");
  }

  const loadMoreBtn = document.getElementById("btnLoadMore");
  if (loadMoreBtn) {
    loadMoreBtn.style.display = AppState.displayedCount < AppState.filteredProducts.length ? "inline-flex" : "none";
  }
}

async function loadProductTab(tabName = "all", btnEl = null) {
  const grid = document.getElementById("productShowcaseGrid");
  if (!grid) return;

  AppState.currentTab = tabName;
  AppState.displayedCount = 12;

  if (btnEl) {
    document.querySelectorAll(".product-tabs .tab-btn").forEach((b) => b.classList.remove("active"));
    btnEl.classList.add("active");
  }

  let query = "";
  if (tabName === "bestseller") query = "?tag=bestseller";
  else if (tabName === "modern_stand") query = "?category=ke-hoa&style=modern";
  else if (tabName === "orchid") query = "?category=lan-ho-diep";
  else if (tabName === "religion") query = "";

  try {
    const res = await fetch(`/api/products${query}`);
    const data = await res.json();
    let list = data.products || data.data || [];

    if (tabName === "religion") {
      list = list.filter((p) => p.religion === "conggiao" || p.religion === "phatgiao");
    }

    if (tabName === "all") AppState.allProducts = list;
    AppState.filteredProducts = list;
    renderProductsGrid();
  } catch (err) {
    console.error("Lỗi tải danh sách sản phẩm:", err);
    grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:32px; color:var(--danger);">Không thể tải danh sách sản phẩm. Vui lòng thử lại sau.</div>`;
  }
}

function loadMoreProducts() {
  AppState.displayedCount += 8;
  renderProductsGrid();
}

// ============================================================
// AI ADVISOR (EXPAND IN PLACE)
// ============================================================
async function handleAIAdvisor(event) {
  event.preventDefault();
  const occasion = document.getElementById("aiOccasion")?.value || "tang_le";
  const religion = document.getElementById("aiReligion")?.value || "phatgiao";
  const audience = document.getElementById("aiAudience")?.value || "doitac";
  const budget = document.getElementById("aiBudget")?.value || "mid";

  const resultsBox = document.getElementById("aiResults");
  const grid = document.getElementById("aiProductsGrid");
  if (!resultsBox || !grid) return;

  resultsBox.style.display = "block";
  grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; color:#F3E5AB; padding:24px;">Đang phân tích nghi thức & gợi ý mẫu hoa phù hợp...</div>`;

  try {
    const res = await fetch("/api/ai/suggest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ occasion, religion, recipient: audience, budget }),
    });
    const data = await res.json();
    const products = data.recommendedProducts || [];
    const phrase = data.phrase || "Thành Kính Phân Ưu";
    const guidance = data.guidance || "";
    const jsPhrase = phrase.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

    const guidanceHtml = `
      <div style="grid-column:1/-1; background:rgba(255,255,255,0.12); border:1px solid rgba(212,175,55,0.4); border-radius:12px; padding:16px 20px; margin-bottom:8px; color:#fff;">
        <div style="font-size:12px; text-transform:uppercase; color:#F3E5AB; font-weight:700; margin-bottom:6px;">Lời Băng Rôn Gợi Ý Chuẩn Nghi Thức</div>
        <div style="font-size:16px; font-weight:700; margin-bottom:6px;">“${escapeHtml(phrase)}”</div>
        ${guidance ? `<div style="font-size:13px; color:rgba(255,255,255,0.82);">${escapeHtml(guidance)}</div>` : ""}
      </div>
    `;

    const cardsHtml = products.map((p) => {
      const img = p.image || "/uploads/prod_1.jpg";
      const jsName = String(p.name || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      const jsImg = String(img).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      return `
        <div class="product-card" style="background:#fff; color:#1A2535;">
          <a href="/product-detail.html?id=${p.id}" class="product-img-wrap" style="display:block;">
            <img src="${escapeHtml(img)}" alt="${escapeHtml(p.name)}" onerror="this.src='/uploads/prod_1.jpg'">
            <span class="badge-fast">AI Đề Xuất</span>
          </a>
          <div class="product-info">
            <h3 class="product-name">${escapeHtml(p.name)}</h3>
            <div class="product-price-row">
              <span class="price-sale">${formatVND(p.price)}</span>
            </div>
            <button type="button" class="btn-quick-order" onclick="quickOrder(${p.id}, '${jsName}', ${Number(p.price)}, '${jsImg}', '${jsPhrase}')">
              <i class="fa-solid fa-check"></i> Áp Dụng & Đặt Ngay
            </button>
          </div>
        </div>
      `;
    }).join("");

    grid.innerHTML = guidanceHtml + cardsHtml;
  } catch (err) {
    console.error("Lỗi AI Advisor:", err);
    grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; color:#fca5a5;">Không thể kết nối Trợ lý AI lúc này.</div>`;
  }
}

// ============================================================
// ARTICLES / NEWS TABS
// ============================================================
async function loadArticles(filter = "all", btnEl = null) {
  const grid = document.getElementById("newsGrid");
  if (!grid) return;

  if (btnEl) {
    document.querySelectorAll(".news-tabs .news-tab").forEach((b) => b.classList.remove("active"));
    btnEl.classList.add("active");
  }

  try {
    const res = await fetch("/api/articles");
    const data = await res.json();
    let articles = data.articles || [];
    if (filter === "phong-tuc") {
      articles = articles.filter((a) => (a.category || "").toLowerCase().includes("văn hóa") || (a.category || "").toLowerCase().includes("nghi thức"));
    } else if (filter === "cam-nang") {
      articles = articles.filter((a) => (a.category || "").toLowerCase().includes("cẩm nang"));
    }

    if (!articles.length) return;
    grid.innerHTML = articles.slice(0, 3).map((a) => `
      <article class="news-card">
        <div class="news-img-wrap">
          ${a.thumbnail
            ? `<img src="${escapeHtml(a.thumbnail)}" alt="${escapeHtml(a.title)}" style="width:100%;height:100%;object-fit:cover;">`
            : `<div class="news-img-placeholder"><i class="fa-solid fa-newspaper"></i></div>`}
        </div>
        <div class="news-content">
          <span class="news-category">${escapeHtml(a.category || "Cẩm nang")}</span>
          <h3><a href="/article-detail.html?slug=${encodeURIComponent(a.slug)}">${escapeHtml(a.title)}</a></h3>
          <p>${escapeHtml(a.excerpt || "")}</p>
          <div class="news-meta">
            <span><i class="fa-regular fa-eye"></i> ${Number(a.views || 0).toLocaleString()} lượt xem</span>
            <span><i class="fa-regular fa-clock"></i> ${escapeHtml(a.read_time || "4 phút đọc")}</span>
          </div>
        </div>
      </article>
    `).join("");
  } catch (err) {
    console.error("Lỗi tải tin tức:", err);
  }
}

// ============================================================
// PROMO POPUP (30s DELAY)
// ============================================================
function initPromoPopup() {
  const hasSeen = sessionStorage.getItem("blackstones_promo_seen");
  if (hasSeen) return;

  setTimeout(() => {
    const popup = document.getElementById("promoPopup") || document.getElementById("blackstonesPromoModal");
    if (popup) {
      popup.style.display = "flex";
      popup.classList.add("active", "show");
      sessionStorage.setItem("blackstones_promo_seen", "true");
    }
  }, 30000);
}

function closePromoPopup() {
  const popup = document.getElementById("promoPopup") || document.getElementById("blackstonesPromoModal");
  if (popup) {
    popup.style.display = "none";
    popup.classList.remove("active", "show");
  }
}

function applyPromoDiscount() {
  copyCode("BLACKSTONES10");
  closePromoPopup();
}

// ============================================================
// CHATBOT WIDGET & LEAD CAPTURE
// ============================================================
function openChatWidget() {
  const widget = document.getElementById("chatWidget") || document.getElementById("blackstonesChatBox");
  if (widget) widget.style.display = "flex";
}

function closeChatWidget() {
  const widget = document.getElementById("chatWidget") || document.getElementById("blackstonesChatBox");
  if (widget) widget.style.display = "none";
}

function toggleChatbot() {
  const widget = document.getElementById("chatWidget") || document.getElementById("blackstonesChatBox");
  if (widget) {
    widget.style.display = widget.style.display === "none" || !widget.style.display ? "flex" : "none";
  }
}

async function sendChatMessage() {
  const input = document.getElementById("chatInput");
  const history = document.getElementById("chatHistory") || document.getElementById("chatLogs");
  if (!input || !history) return;

  const msg = input.value.trim();
  if (!msg) return;

  history.innerHTML += `<div class="chat-msg user">${escapeHtml(msg)}</div>`;
  input.value = "";
  history.scrollTop = history.scrollHeight;

  const phoneMatch = msg.match(/(0|\+84)[0-9\s.-]{8,12}/);
  let reply = "Dạ, Blackstones đã ghi nhận yêu cầu. Quý khách vui lòng để lại Số điện thoại hoặc gọi Hotline 0868 57 67 77 để chuyên viên gửi mẫu hoa thực tế & tư vấn băng rôn chuẩn mực ngay ạ.";

  if (phoneMatch) {
    const phone = phoneMatch[0].replace(/[\s.-]/g, "");
    try {
      await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: "Khách tư vấn Web Chat",
          phone,
          demand: msg,
          source: "chatbot",
        }),
      });
      reply = `Dạ, cảm ơn quý khách! Hệ thống đã chuyển SĐT ${escapeHtml(phone)} tới chuyên viên trực ban Blackstones. Chuyên viên sẽ gọi lại và gửi ảnh mẫu qua Zalo trong 2 phút ạ.`;
    } catch (_) {}
  } else if (msg.toLowerCase().includes("công giáo")) {
    reply = "Dạ với tang lễ Công giáo, Blackstones có mẫu Vòng Hoa Thánh Giá và Kệ Lan Trắng phối ruy băng tím rất trang trọng. Quý khách dự trù ngân sách khoảng bao nhiêu và để lại SĐT để em gửi mẫu thực tế qua Zalo ạ?";
  } else if (msg.toLowerCase().includes("lan")) {
    reply = "Dạ chậu Lan Hồ Điệp trắng/tím nhập khẩu loại A1 (5, 9, 12 cành) bền đẹp 4–6 tuần đang rất được khách doanh nghiệp tin chọn. Quý khách để lại SĐT để em báo giá chi tiết và chụp ảnh chậu sẵn tại xưởng ạ.";
  }

  setTimeout(() => {
    history.innerHTML += `<div class="chat-msg bot">${reply}</div>`;
    history.scrollTop = history.scrollHeight;
  }, 500);
}

// ============================================================
// HEADER SEARCH & WEATHER STATUS
// ============================================================
function initHeaderSearch() {
  const input = document.getElementById("searchInput");
  if (!input) return;
  const btn = input.parentElement?.querySelector("button");
  const doSearch = () => {
    const q = input.value.trim();
    if (q) window.location.href = `/category.html?search=${encodeURIComponent(q)}`;
  };
  input.addEventListener("keypress", (e) => {
    if (e.key === "Enter") doSearch();
  });
  if (btn) btn.addEventListener("click", doSearch);
}

async function checkWeatherAndTraffic() {
  try {
    const res = await fetch("/api/settings");
    const data = await res.json();
    const s = data.settings || data || {};

    const weatherTextEl = document.getElementById("weatherStatusText");
    const weatherBadge = document.getElementById("weatherBadge");
    const rushHourBadge = document.getElementById("rushHourBadge");

    if (weatherTextEl) {
      if (s.weatherAlertActive || s.weather_status === "BAD_WEATHER") {
        weatherTextEl.textContent = s.weatherAlertNote || "Thời tiết mưa gió: Thời gian giao có thể kéo dài thêm 20-30 phút.";
        if (weatherBadge) {
          weatherBadge.style.display = "inline-block";
          weatherBadge.textContent = "🌧️ Thời tiết mưa bão";
        }
      } else {
        weatherTextEl.textContent = "Thời tiết thuận lợi: Tuyến xe chuyên dụng Blackstones giao hỏa tốc 90–120 phút.";
        if (weatherBadge) weatherBadge.style.display = "none";
      }
    }

    if (rushHourBadge) {
      if (s.rushHourActive || s.rush_hour_active) {
        rushHourBadge.style.display = "inline-block";
        rushHourBadge.textContent = "🚗 Giờ cao điểm: Ưu tiên xuất phát sớm";
      } else {
        rushHourBadge.style.display = "none";
      }
    }
  } catch (err) {
    console.error("Lỗi lấy thông tin điều phối:", err);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  updateCartBadge();
  initHeroSlider();
  initHeaderSearch();
  initPromoPopup();
  checkWeatherAndTraffic();
  if (document.getElementById("productShowcaseGrid")) {
    loadProductTab("all");
  }
  if (document.getElementById("newsGrid")) {
    loadArticles("all");
  }
});
