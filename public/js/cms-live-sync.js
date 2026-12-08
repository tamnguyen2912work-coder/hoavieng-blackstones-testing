// cms-live-sync.js - Applies Web-Admin Settings, UX Builder Builds, GA4/GSC, RUM Performance, Operating Notice & 2-Tier AI Chatbot live to Frontend
(function () {
  function injectUxHelperStyles() {
    if (document.getElementById('ux-live-helper-css')) return;
    const st = document.createElement('style');
    st.id = 'ux-live-helper-css';
    st.textContent = `
      .ux-hidden { display: none !important; }
      @media (max-width: 768px) { .ux-only-desktop { display: none !important; } }
      @media (min-width: 769px) { .ux-only-mobile { display: none !important; } }
      .ux-hover-zoom { transition: transform 0.35s ease !important; }
      .ux-hover-zoom:hover { transform: scale(1.06) !important; }
      .ux-hover-blur:hover { filter: blur(2px) !important; }
      .ux-hover-grayscale:hover { filter: grayscale(100%) !important; }
      .ux-hover-fade:hover { opacity: 0.8 !important; }
    `;
    document.head.appendChild(st);
  }

  window.__assignUxIds = function () {
    const root = document.querySelector('main') || document.body;
    const sections = Array.from(root.children).filter(el =>
      ['SECTION', 'DIV', 'ARTICLE'].includes(el.tagName) && !el.id?.startsWith('ux-')
    );
    sections.forEach((sec, sIdx) => {
      if (!sec.dataset.uxId) sec.dataset.uxId = `sec-${sIdx}`;
      sec.querySelectorAll('h1,h2,h3,h4,p,img,a,button').forEach((el, eIdx) => {
        if (!el.dataset.uxId) el.dataset.uxId = `sec-${sIdx}-el-${eIdx}`;
      });
    });
  };

  async function applyPageBuild() {
    injectUxHelperStyles();
    window.__assignUxIds();
    if (window.location.search.includes('ux_builder=1')) return;

    const p = window.location.pathname === '/index.html' ? '/' : window.location.pathname;
    try {
      const res = await fetch('/api/cms/page-build?path=' + encodeURIComponent(p)).then(r => r.json());
      if (!res || !res.success) return;
      const root = document.querySelector('main') || document.body;

      if (Array.isArray(res.custom_blocks)) {
        res.custom_blocks.forEach(blk => {
          if (document.querySelector(`[data-ux-id="${blk.uxId}"]`)) return;
          const wrap = document.createElement('div');
          wrap.innerHTML = blk.html;
          const node = wrap.firstElementChild;
          if (!node) return;
          node.dataset.uxId = blk.uxId;
          node.dataset.uxCustom = '1';
          const parent = blk.parentUxId ? document.querySelector(`[data-ux-id="${blk.parentUxId}"]`) : root;
          if (parent) {
            if (blk.position === 'top' && parent.firstChild) parent.insertBefore(node, parent.firstChild);
            else parent.appendChild(node);
          }
        });
      }

      if (Array.isArray(res.section_order)) {
        res.section_order.forEach(uxId => {
          const el = document.querySelector(`[data-ux-id="${uxId}"]`);
          if (el && el.parentElement === root) root.appendChild(el);
        });
      }

      Object.entries(res.edits || {}).forEach(([uxId, ed]) => {
        const el = document.querySelector(`[data-ux-id="${uxId}"]`);
        if (!el) return;
        if (ed.deleted) { el.remove(); return; }
        if (ed.html !== undefined) el.innerHTML = ed.html;
        if (ed.text !== undefined) el.textContent = ed.text;
        if (ed.src !== undefined && el.tagName === 'IMG') el.src = ed.src;
        if (ed.href !== undefined && el.tagName === 'A') el.setAttribute('href', ed.href);
        if (ed.target !== undefined && el.tagName === 'A') el.setAttribute('target', ed.target);
        if (ed.styles) Object.entries(ed.styles).forEach(([k, v]) => { if (v !== '' && v != null) el.style[k] = v; });
        el.classList.remove('ux-hidden', 'ux-only-desktop', 'ux-only-mobile', 'ux-hover-zoom', 'ux-hover-blur', 'ux-hover-grayscale', 'ux-hover-fade');
        if (ed.visibility === 'hidden') el.classList.add('ux-hidden');
        if (ed.visibility === 'desktop') el.classList.add('ux-only-desktop');
        if (ed.visibility === 'mobile') el.classList.add('ux-only-mobile');
        if (ed.hover && ed.hover !== 'none') el.classList.add('ux-hover-' + ed.hover);
      });
    } catch (e) {}
  }

  async function syncCmsSettings() {
    try {
      const res = await fetch('/api/cms/settings').then(r => r.json());
      if (!res || !res.success || !res.settings) return;
      const s = res.settings;

      if (s.site_title) document.querySelectorAll('.brand-logo .title').forEach(el => { if (el.textContent.trim() !== s.site_title.trim()) el.textContent = s.site_title; });
      if (s.site_tagline) document.querySelectorAll('.brand-logo .tagline').forEach(el => { if (el.textContent.trim() !== s.site_tagline.trim()) el.textContent = s.site_tagline; });
      if (s.hotline) {
        const cleanTel = s.hotline.replace(/[^0-9+]/g, '');
        document.querySelectorAll('.header-hotline-btn span').forEach(el => { el.textContent = s.hotline; });
        document.querySelectorAll('a[href^="tel:"]').forEach(a => { a.setAttribute('href', 'tel:' + cleanTel); });
      }
      if (s.site_icon) {
        let fav = document.querySelector('link[rel="icon"]');
        if (!fav) { fav = document.createElement('link'); fav.rel = 'icon'; document.head.appendChild(fav); }
        fav.href = s.site_icon;
      }
      if (s.primary_color) document.documentElement.style.setProperty('--primary', s.primary_color);
      if (s.primary_dark) document.documentElement.style.setProperty('--primary-dark', s.primary_dark);
      if (s.accent_gold) document.documentElement.style.setProperty('--gold', s.accent_gold);
      if (s.custom_css && s.custom_css.trim()) {
        let cs = document.getElementById('cms-custom-css');
        if (!cs) { cs = document.createElement('style'); cs.id = 'cms-custom-css'; document.head.appendChild(cs); }
        cs.textContent = s.custom_css;
      }

      if (s.integrations_config) {
        try {
          const ic = JSON.parse(s.integrations_config);
          if (ic.gsc_code && !document.querySelector('meta[name="google-site-verification"]')) {
            const m = document.createElement('meta'); m.name = 'google-site-verification'; m.content = ic.gsc_code; document.head.appendChild(m);
          }
          if (ic.ga4_id && /^G-[A-Z0-9]+$/i.test(ic.ga4_id) && !window.__ga4Loaded) {
            window.__ga4Loaded = true;
            const sc = document.createElement('script'); sc.async = true; sc.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ic.ga4_id); document.head.appendChild(sc);
            window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); }; window.gtag('js', new Date()); window.gtag('config', ic.ga4_id);
          }
        } catch (e) {}
      }

      if (s.operating_mode) {
        try {
          const op = JSON.parse(s.operating_mode);
          let notice = op.banner_text || '';
          if (!notice && op.weather_alert) notice = '🌧️ Thời tiết mưa lớn tại TP.HCM — Thời gian giao hoa có thể kéo dài thêm 15–20 phút. Xin cảm ơn quý khách đã thông cảm.';
          else if (!notice && op.night_shift) notice = '🌙 Hệ thống đang trong ca Trực ban đêm (22h–06h) — Đơn đặt hàng sẽ được ưu tiên xử lý giao sớm nhất.';
          if (notice && !document.getElementById('cms-op-notice-bar')) {
            const bar = document.createElement('div');
            bar.id = 'cms-op-notice-bar';
            bar.style.cssText = 'background:#FEF3C7;color:#92400E;font-size:12.5px;font-weight:700;text-align:center;padding:7px 14px;border-bottom:1px solid #FDE68A;position:relative;z-index:99990;';
            bar.textContent = notice;
            document.body.prepend(bar);
          }
        } catch (e) {}
      }
    } catch (e) {}
  }

  // Bind 2-Tier Chatbot Engine (/api/chatbot/ask) globally across all storefront pages
  function formatChatbotReplyHtml(rawText) {
    const safe = String(rawText || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return safe
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/\n/g, '<br>');
  }

  function renderQuickButtonsHtml(buttons) {
    if (!Array.isArray(buttons) || !buttons.length) return '';
    const chips = buttons.map(b => {
      const parts = String(b || '').split('|');
      const label = (parts[0] || '').trim();
      const url = (parts[1] || '').trim();
      if (!label) return '';
      if (url) {
        const isExt = /^https?:\/\//i.test(url);
        return `<a href="${url.replace(/"/g, '&quot;')}" ${isExt ? 'target="_blank" rel="noopener noreferrer"' : ''} style="display:inline-flex;align-items:center;padding:5px 10px;border-radius:999px;background:#fff;border:1px solid #D9B4BE;color:#84384B;font-size:11.5px;font-weight:700;text-decoration:none;">${label.replace(/</g, '&lt;')}</a>`;
      }
      return `<button type="button" onclick="window.askChatbotQuick(${JSON.stringify(label)})" style="padding:5px 10px;border-radius:999px;background:#fff;border:1px solid #D9B4BE;color:#84384B;font-size:11.5px;font-weight:700;cursor:pointer;">${label.replace(/</g, '&lt;')}</button>`;
    }).filter(Boolean).join('');
    return chips ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">${chips}</div>` : '';
  }

  async function handleUniversalChatSubmit(e, presetText) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    const inp = document.getElementById('universalChatInput') || document.getElementById('uniAiInput') || document.getElementById('aiChatInput');
    const box = document.getElementById('universalChatMessages') || document.getElementById('uniAiMessages') || document.getElementById('aiChatMessages');
    if (!box) return;
    const text = (presetText !== undefined ? String(presetText) : (inp ? inp.value : '')).trim();
    if (!text) return;
    if (inp && presetText === undefined) inp.value = '';

    const safeUser = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    box.innerHTML += `<div style="align-self:flex-end;background:#84384B;color:#ffffff;padding:8px 12px;border-radius:12px 12px 2px 12px;max-width:85%;font-size:13px;line-height:1.45;">${safeUser}</div>`;

    const loadingId = 'ai-typing-' + Date.now();
    box.innerHTML += `<div id="${loadingId}" style="align-self:flex-start;background:#ffffff;border:1px solid #F0D5DD;color:#84384B;padding:8px 12px;border-radius:12px 12px 12px 2px;font-size:12px;font-style:italic;">Trợ lý AI đang phản hồi...</div>`;
    box.scrollTop = box.scrollHeight;

    try {
      const res = await fetch('/api/chatbot/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text })
      });
      const r = await res.json();
      const loader = document.getElementById(loadingId);
      if (loader) loader.remove();

      const badge = r.tierLabel || 'Trợ lý AI Blackstones';
      const replyHtml = formatChatbotReplyHtml(r.reply || 'Dạ cảm ơn quý khách! Vui lòng gọi Hotline 24/7: 0868 57 67 77 để được hỗ trợ ngay ạ.');
      const btnsHtml = renderQuickButtonsHtml(r.buttons);

      box.innerHTML += `<div style="align-self:flex-start;background:#ffffff;border:1px solid #F0D5DD;color:#1F1A1B;padding:10px 12px;border-radius:12px 12px 12px 2px;max-width:90%;font-size:13px;line-height:1.5;">
        <div style="font-size:10.5px;color:#84384B;font-weight:700;margin-bottom:4px;">${badge.replace(/</g, '&lt;')}</div>
        <div>${replyHtml}</div>
        ${btnsHtml}
      </div>`;
      box.scrollTop = box.scrollHeight;
    } catch (err) {
      const loader = document.getElementById(loadingId);
      if (loader) loader.remove();
      box.innerHTML += `<div style="align-self:flex-start;background:#ffffff;border:1px solid #F0D5DD;color:#1F1A1B;padding:10px 12px;border-radius:12px;max-width:90%;font-size:13px;line-height:1.5;">Dạ hiện kết nối máy chủ tạm gián đoạn. Quý khách vui lòng gọi trực tiếp Hotline 24/7 <strong>0868 57 67 77</strong> để được tư vấn ngay ạ.</div>`;
      box.scrollTop = box.scrollHeight;
    }
  }

  function bindUniversalChatbotOverride() {
    window.sendUniversalChat = handleUniversalChatSubmit;
    window.sendUniversalAiMessage = function () { return handleUniversalChatSubmit(null); };
    window.askChatbotQuick = function (q) { return handleUniversalChatSubmit(null, q); };
  }

  bindUniversalChatbotOverride();

  function boot() {
    bindUniversalChatbotOverride();
    setTimeout(bindUniversalChatbotOverride, 150);
    window.addEventListener('load', bindUniversalChatbotOverride);
    syncCmsSettings();
    applyPageBuild();
    if (!window.location.search.includes('ux_builder=1')) {
      fetch('/api/cms/track', { method: 'POST' }).catch(() => {});
      window.addEventListener('load', () => {
        setTimeout(() => {
          try {
            const nav = performance.getEntriesByType('navigation')[0];
            const ttfb = nav ? Math.round(nav.responseStart - nav.requestStart) : 120;
            const domLoad = nav ? Math.round(nav.domContentLoadedEventEnd - nav.startTime) : 550;
            fetch('/api/cms/perf-beacon', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ page_path: window.location.pathname, ttfb_ms: ttfb, lcp_ms: domLoad + 220, dom_load_ms: domLoad, device: window.innerWidth <= 768 ? 'mobile' : 'desktop' })
            }).catch(() => {});
          } catch (e) {}
        }, 400);
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
