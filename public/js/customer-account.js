/**
 * Hoa Viếng Blackstones — Customer Account Hub (Auto-Register, Phone OTP + 6-Digit PIN, HR VAT Autofill & Membership)
 */
(function () {
  const STORAGE_KEY = 'hv_customer_session';

  function getSession() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch { return null; }
  }
  function setSession(data) {
    if (data) localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    else localStorage.removeItem(STORAGE_KEY);
    updateHeaderAccountBtn();
  }

  function injectStyles() {
    if (document.getElementById('hvCustAuthStyles')) return;
    const st = document.createElement('style');
    st.id = 'hvCustAuthStyles';
    st.textContent = `
      .hv-acct-btn {
        display: inline-flex; align-items: center; gap: 7px;
        height: 40px; padding: 0 13px; border-radius: 999px;
        border: 1.5px solid #F0D5DD; background: #FAF5F6; color: #54202D;
        font-size: 13px; font-weight: 700; cursor: pointer; font-family: inherit;
        white-space: nowrap; transition: all 0.2s; flex-shrink: 0;
      }
      .hv-acct-btn:hover { background: #84384B; color: #fff; border-color: #84384B; }
      .hv-acct-btn.logged-in { background: #54202D; color: #F3E5AB; border-color: #D4AF37; }
      .hv-acct-btn i { font-size: 15px; }
      @media (max-width: 768px) {
        .hv-acct-btn { width: 38px; height: 38px; padding: 0; justify-content: center; border-radius: 50%; }
        .hv-acct-btn .acct-lbl { display: none; }
      }
      .hv-auth-backdrop {
        display: none; position: fixed; inset: 0; background: rgba(15,23,42,0.58);
        backdrop-filter: blur(4px); z-index: 100050; align-items: center; justify-content: center; padding: 14px;
      }
      .hv-auth-backdrop.open { display: flex; }
      .hv-auth-modal {
        background: #FFFFFF; border-radius: 22px; width: 100%; max-width: 440px;
        max-height: 92vh; overflow-y: auto; padding: 26px 24px; position: relative;
        box-shadow: 0 24px 64px rgba(15,23,42,0.32); font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
      }
      .hv-auth-modal.wide { max-width: 680px; }
      .hv-auth-close {
        position: absolute; top: 14px; right: 14px; width: 34px; height: 34px;
        border-radius: 50%; border: none; background: #F1F5F9; color: #475569;
        font-size: 16px; cursor: pointer; display: flex; align-items: center; justify-content: center;
      }
      .hv-auth-back {
        position: absolute; top: 14px; left: 14px; width: 34px; height: 34px;
        border-radius: 50%; border: none; background: #F1F5F9; color: #475569;
        font-size: 15px; cursor: pointer; display: none; align-items: center; justify-content: center;
      }
      .hv-pin-boxes {
        display: flex; align-items: center; justify-content: center; gap: 8px; margin: 18px 0 12px;
      }
      .hv-pin-input {
        width: 46px; height: 54px; border: 1.5px solid #CBD5E1; border-radius: 12px;
        text-align: center; font-size: 22px; font-weight: 800; color: #0F172A;
        outline: none; background: #FFFFFF; transition: border-color 0.15s;
      }
      .hv-pin-input:focus { border-color: #84384B; box-shadow: 0 0 0 3px rgba(132,56,75,0.14); }
      .hv-auth-primary-btn {
        width: 100%; height: 48px; border-radius: 999px; border: none;
        background: linear-gradient(135deg, #84384B, #54202D); color: #FFFFFF;
        font-size: 15px; font-weight: 800; cursor: pointer; font-family: inherit;
        box-shadow: 0 6px 18px rgba(84,32,45,0.25); transition: transform 0.15s;
      }
      .hv-auth-primary-btn:hover { filter: brightness(1.06); }
      .hv-acct-nav {
        display: flex; gap: 6px; overflow-x: auto; padding-bottom: 8px; margin-bottom: 14px;
        border-bottom: 1px solid #F0D5DD; scrollbar-width: none;
      }
      .hv-acct-nav::-webkit-scrollbar { display: none; }
      .hv-acct-tab {
        padding: 8px 12px; border-radius: 999px; border: 1px solid #F0D5DD; background: #FAF5F6;
        color: #54202D; font-size: 12.5px; font-weight: 700; cursor: pointer; white-space: nowrap; flex-shrink: 0;
      }
      .hv-acct-tab.active { background: #84384B; color: #FFFFFF; border-color: #84384B; }
      .hv-otp-demo-toast {
        background: #0F172A; color: #F8FAFC; border-radius: 12px; padding: 12px 14px;
        font-size: 12.5px; line-height: 1.45; margin-bottom: 14px; text-align: left;
        border-left: 4px solid #D4AF37;
      }
      .hv-acct-fg { margin-bottom: 10px; }
      .hv-acct-fg label { display: block; font-size: 12px; font-weight: 700; color: #54202D; margin-bottom: 4px; }
      .hv-acct-fg input { width: 100%; height: 40px; border: 1.5px solid #E2E8F0; border-radius: 9px; padding: 0 12px; font-size: 13.5px; font-family: inherit; }
      .hv-acct-fg input:focus { border-color: #84384B; outline: none; }
      .hv-phone-field {
        display: flex; align-items: center; width: 100%; height: 48px;
        border: 1.5px solid #CBD5E1; border-radius: 12px; background: #FFFFFF;
        overflow: hidden; transition: border-color 0.15s, box-shadow 0.15s;
      }
      .hv-phone-field:focus-within { border-color: #84384B; box-shadow: 0 0 0 3px rgba(132,56,75,0.12); }
      .hv-phone-field .hv-phone-ico {
        width: 46px; height: 100%; flex-shrink: 0;
        display: flex; align-items: center; justify-content: center;
        color: #84384B; background: #FAF5F6; border-right: 1px solid #F0D5DD; font-size: 15px;
      }
      .hv-phone-field input {
        flex: 1; min-width: 0; height: 100% !important; border: none !important;
        padding: 0 14px !important; margin: 0 !important; outline: none !important;
        background: transparent !important; box-shadow: none !important;
        font-size: 15px !important; font-weight: 700 !important; color: #0F172A !important;
        font-family: inherit !important;
      }
      .hv-auth-outline-btn {
        width: 100%; height: 44px; border-radius: 999px; border: 1.5px solid #84384B;
        background: #FAF5F6; color: #54202D; font-size: 14px; font-weight: 800;
        cursor: pointer; font-family: inherit; transition: all 0.15s;
      }
      .hv-auth-outline-btn:hover { background: #84384B; color: #FFFFFF; }
    `;
    document.head.appendChild(st);
  }

  function mountHeaderButton() {
    const cartBtn = document.querySelector('.tier1-actions .header-cart-btn, .header-cart-btn');
    if (!cartBtn || document.getElementById('btnCustomerAccount')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnCustomerAccount';
    btn.className = 'hv-acct-btn';
    btn.onclick = () => window.openCustomerAccountModal();
    cartBtn.parentNode.insertBefore(btn, cartBtn.nextSibling);
    updateHeaderAccountBtn();
  }

  function updateHeaderAccountBtn() {
    const btn = document.getElementById('btnCustomerAccount');
    if (!btn) return;
    const sess = getSession();
    if (sess && sess.phone) {
      const shortName = (sess.full_name || sess.phone).split(' ').slice(-2).join(' ');
      btn.classList.add('logged-in');
      btn.innerHTML = `<i class="fa-solid fa-circle-user"></i> <span class="acct-lbl">${esc(shortName)}</span>`;
      btn.title = 'Tài khoản khách hàng: ' + (sess.full_name || sess.phone);
    } else {
      btn.classList.remove('logged-in');
      btn.innerHTML = `<i class="fa-regular fa-circle-user"></i> <span class="acct-lbl">Đăng nhập</span>`;
      btn.title = 'Đăng nhập / Quản lý đơn & VAT doanh nghiệp';
    }
  }

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function ensureModalShell() {
    if (document.getElementById('hvCustAuthBackdrop')) return;
    const div = document.createElement('div');
    div.id = 'hvCustAuthBackdrop';
    div.className = 'hv-auth-backdrop';
    div.onclick = (e) => { if (e.target === div) closeAuthModal(); };
    div.innerHTML = `
      <div class="hv-auth-modal" id="hvCustAuthModal">
        <button type="button" class="hv-auth-back" id="hvAuthBackBtn" onclick="window.hvAuthGoBack()"><i class="fa-solid fa-arrow-left"></i></button>
        <button type="button" class="hv-auth-close" onclick="window.closeCustomerAccountModal()"><i class="fa-solid fa-xmark"></i></button>
        <div id="hvCustAuthBody"></div>
      </div>
    `;
    document.body.appendChild(div);
  }

  function closeAuthModal() {
    const b = document.getElementById('hvCustAuthBackdrop');
    if (b) b.classList.remove('open');
  }
  window.closeCustomerAccountModal = closeAuthModal;

  let _authPhone = '';
  let _authStep = 'phone';
  let _authShowPin = false;

  window.hvAuthGoBack = function () {
    renderPhoneStep();
  };

  window.openCustomerAccountModal = function (initialTab = 'profile') {
    ensureModalShell();
    const b = document.getElementById('hvCustAuthBackdrop');
    b.classList.add('open');
    const sess = getSession();
    if (sess && sess.phone) {
      renderAccountDashboard(initialTab);
    } else {
      renderPhoneStep();
    }
  };

  function renderPhoneStep(errMsg = '', unregisteredPhone = '') {
    _authStep = 'phone';
    const modal = document.getElementById('hvCustAuthModal');
    modal.classList.remove('wide');
    document.getElementById('hvAuthBackBtn').style.display = 'none';
    document.getElementById('hvCustAuthBody').innerHTML = `
      <div style="text-align:center; padding-top:8px;">
        <div style="width:58px;height:58px;border-radius:50%;background:linear-gradient(135deg,#84384B,#54202D);color:#F3E5AB;font-size:24px;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;box-shadow:0 8px 20px rgba(84,32,45,0.22);">
          <i class="fa-solid fa-user-shield"></i>
        </div>
        <h3 style="font-size:20px;font-weight:800;color:#54202D;margin:0 0 6px;">ĐĂNG NHẬP KHÁCH HÀNG</h3>
        <p style="font-size:13px;color:#64748B;margin:0 0 16px;line-height:1.5;">
          Nhập số điện thoại để xem lịch sử đơn hàng, lưu sẵn thông tin xuất <strong>Hóa đơn VAT</strong> cho lần đặt sau và kiểm tra quyền lợi <strong>Hội Viên Trăm Tuổi (-5%)</strong>.
        </p>
        ${unregisteredPhone ? `
          <div style="background:#FFFBEB;border:1.5px solid #F59E0B;color:#92400E;padding:12px 14px;border-radius:12px;font-size:13px;margin-bottom:14px;text-align:left;line-height:1.45;">
            <div style="font-weight:800;margin-bottom:4px;"><i class="fa-solid fa-circle-exclamation"></i> Tài khoản chưa được đăng ký</div>
            Số điện thoại <strong>${esc(unregisteredPhone)}</strong> chưa có tài khoản trong hệ thống Hoa Viếng Blackstones.
            <button type="button" class="hv-auth-outline-btn" style="margin-top:10px;height:40px;font-size:13.5px;" onclick="window.hvOpenRegisterStep('${esc(unregisteredPhone)}')">
              <i class="fa-solid fa-user-plus"></i> Đăng ký tài khoản mới ngay
            </button>
          </div>
        ` : ''}
        ${errMsg ? `<div style="background:#FEF2F2;border:1px solid #FECACA;color:#B91C1C;padding:9px 12px;border-radius:10px;font-size:12.5px;margin-bottom:12px;text-align:left;">${esc(errMsg)}</div>` : ''}
        <form onsubmit="window.hvSubmitPhone(event)">
          <div class="hv-phone-field" style="margin-bottom:14px;">
            <span class="hv-phone-ico"><i class="fa-solid fa-phone"></i></span>
            <input type="tel" id="hvAuthPhoneInput" required placeholder="Nhập số điện thoại (VD: 0912345678)" value="${esc(_authPhone)}">
          </div>
          <button type="submit" class="hv-auth-primary-btn" id="hvPhoneNextBtn">TIẾP TỤC <i class="fa-solid fa-arrow-right" style="margin-left:6px;"></i></button>
        </form>
        <div style="margin-top:14px;padding-top:12px;border-top:1px solid #F1F5F9;">
          <span style="font-size:13px;color:#64748B;">Khách hàng mới chưa có tài khoản?</span>
          <a href="javascript:void(0)" onclick="window.hvOpenRegisterStep()" style="font-size:13px;font-weight:800;color:#84384B;text-decoration:none;margin-left:4px;">Đăng ký tài khoản ngay →</a>
        </div>
        <p style="font-size:11.5px;color:#94A3B8;margin:10px 0 0;line-height:1.45;">
          Khách hàng từng đặt hoa tại Hoa Viếng Blackstones được <strong>tự động tạo tài khoản</strong> theo SĐT. Lần đầu đăng nhập sẽ nhận mã OTP 6 số qua Zalo/SMS.
        </p>
      </div>
    `;
    setTimeout(() => document.getElementById('hvAuthPhoneInput')?.focus(), 80);
  }

  window.hvOpenRegisterStep = function (prefillPhone = '') {
    if (prefillPhone) _authPhone = prefillPhone;
    renderRegisterStep('');
  };

  function renderRegisterStep(errMsg = '') {
    _authStep = 'register';
    _authShowPin = false;
    const modal = document.getElementById('hvCustAuthModal');
    modal.classList.remove('wide');
    document.getElementById('hvAuthBackBtn').style.display = 'flex';
    document.getElementById('hvCustAuthBody').innerHTML = `
      <div style="text-align:center; padding-top:6px;">
        <div style="width:54px;height:54px;border-radius:50%;background:linear-gradient(135deg,#84384B,#54202D);color:#F3E5AB;font-size:22px;display:flex;align-items:center;justify-content:center;margin:0 auto 10px;">
          <i class="fa-solid fa-user-plus"></i>
        </div>
        <h3 style="font-size:19px;font-weight:800;color:#54202D;margin:0 0 6px;">ĐĂNG KÝ TÀI KHOẢN MỚI</h3>
        <p style="font-size:13px;color:#64748B;margin:0 0 14px;line-height:1.45;">
          Tạo tài khoản nhanh bằng <strong>Số điện thoại &amp; Mật khẩu 6 số</strong> để lưu sẵn thông tin xuất VAT và quản lý đơn hàng.
        </p>
        ${errMsg ? `<div style="background:#FEF2F2;border:1px solid #FECACA;color:#B91C1C;padding:9px 12px;border-radius:10px;font-size:12.5px;margin-bottom:12px;text-align:left;">${esc(errMsg)}</div>` : ''}
        <form onsubmit="window.hvSubmitRegister(event)" style="text-align:left;">
          <div style="margin-bottom:10px;">
            <label style="display:block;font-size:12px;font-weight:700;color:#54202D;margin-bottom:5px;">Họ và tên (hoặc tên người phụ trách HR)</label>
            <div class="hv-phone-field" style="height:44px;">
              <span class="hv-phone-ico"><i class="fa-solid fa-user"></i></span>
              <input type="text" id="hvRegNameInput" required placeholder="VD: Nguyễn Thị Minh Anh">
            </div>
          </div>
          <div style="margin-bottom:12px;">
            <label style="display:block;font-size:12px;font-weight:700;color:#54202D;margin-bottom:5px;">Số điện thoại đăng ký</label>
            <div class="hv-phone-field" style="height:44px;">
              <span class="hv-phone-ico"><i class="fa-solid fa-phone"></i></span>
              <input type="tel" id="hvRegPhoneInput" required placeholder="Nhập số điện thoại (VD: 0912345678)" value="${esc(_authPhone)}">
            </div>
          </div>
          <div style="margin-bottom:6px;">
            <label style="display:block;font-size:12px;font-weight:700;color:#54202D;text-align:center;">Đặt mật khẩu gồm 6 chữ số</label>
            <div class="hv-pin-boxes" id="hvRegPinBoxes" style="margin:8px 0 14px;">
              ${[0,1,2,3,4,5].map(() => `<input type="password" inputmode="numeric" maxlength="1" class="hv-pin-input">`).join('')}
              <button type="button" onclick="window.hvTogglePinVis('hvRegPinBoxes', this)" style="border:none;background:none;color:#475569;font-size:17px;cursor:pointer;padding:6px;" title="Hiện/Ẩn mật khẩu"><i class="fa-regular fa-eye"></i></button>
            </div>
          </div>
          <button type="submit" class="hv-auth-primary-btn" id="hvRegSubmitBtn">
            <i class="fa-solid fa-circle-check"></i> TẠO TÀI KHOẢN &amp; ĐĂNG NHẬP
          </button>
        </form>
        <div style="margin-top:12px;font-size:12.5px;color:#64748B;">
          Đã có tài khoản? <a href="javascript:void(0)" onclick="window.hvAuthGoBack()" style="color:#84384B;font-weight:800;text-decoration:none;">Quay lại đăng nhập</a>
        </div>
      </div>
    `;
    bindDigitBoxes('hvRegPinBoxes');
    setTimeout(() => document.getElementById('hvRegNameInput')?.focus(), 80);
  }

  window.hvSubmitRegister = async function (e) {
    e.preventDefault();
    const full_name = document.getElementById('hvRegNameInput').value.trim();
    const phone = document.getElementById('hvRegPhoneInput').value.replace(/\s+/g, '').trim();
    const pin = Array.from(document.querySelectorAll('#hvRegPinBoxes .hv-pin-input')).map(i => i.value).join('');
    _authPhone = phone;
    if (!/^0\d{8,10}$/.test(phone)) {
      return renderRegisterStep('Vui lòng nhập số điện thoại hợp lệ (9–11 chữ số, bắt đầu bằng số 0).');
    }
    if (!/^\d{6}$/.test(pin)) {
      return renderRegisterStep('Vui lòng nhập đủ 6 chữ số cho mật khẩu tài khoản.');
    }
    const btn = document.getElementById('hvRegSubmitBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang tạo tài khoản...';
    try {
      const r = await fetch('/api/customer-auth/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name, phone, pin })
      }).then(x => x.json());
      if (!r.success) {
        return renderRegisterStep(r.error || 'Không thể đăng ký tài khoản.');
      }
      setSession(r.customer);
      renderAccountDashboard('profile');
    } catch (err) {
      renderRegisterStep('Không thể kết nối máy chủ. Vui lòng thử lại.');
    }
  };

  window.hvSubmitPhone = async function (e) {
    e.preventDefault();
    const phone = document.getElementById('hvAuthPhoneInput').value.replace(/\s+/g, '').trim();
    if (!/^0\d{8,10}$/.test(phone)) {
      return renderPhoneStep('Vui lòng nhập số điện thoại hợp lệ (9–11 chữ số, bắt đầu bằng số 0).');
    }
    _authPhone = phone;
    const btn = document.getElementById('hvPhoneNextBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang kiểm tra...';

    try {
      const r = await fetch('/api/customer-auth/check-phone', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone })
      }).then(x => x.json());

      if (r.exists === false) {
        return renderPhoneStep('', phone);
      }
      if (r.hasPin) {
        renderPinLoginStep();
      } else {
        renderOtpStep(r.demoOtp || '', r.channel || 'Zalo / SMS');
      }
    } catch (err) {
      renderPhoneStep('Không thể kết nối máy chủ. Vui lòng thử lại.');
    }
  };

  function bindDigitBoxes(containerId, onComplete) {
    const inputs = Array.from(document.querySelectorAll(`#${containerId} .hv-pin-input`));
    inputs.forEach((inp, idx) => {
      inp.addEventListener('input', () => {
        inp.value = inp.value.replace(/\D/g, '').slice(-1);
        if (inp.value && idx < inputs.length - 1) inputs[idx + 1].focus();
        const full = inputs.map(i => i.value).join('');
        if (full.length === 6 && onComplete) onComplete(full);
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !inp.value && idx > 0) inputs[idx - 1].focus();
      });
      inp.addEventListener('paste', (e) => {
        const pasted = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '').slice(0, 6);
        if (pasted.length === 6) {
          e.preventDefault();
          pasted.split('').forEach((ch, k) => { if (inputs[k]) inputs[k].value = ch; });
          if (onComplete) onComplete(pasted);
        }
      });
    });
    if (inputs[0]) inputs[0].focus();
  }

  function renderOtpStep(demoOtp = '', channel = 'Zalo / SMS', errMsg = '') {
    _authStep = 'otp';
    document.getElementById('hvAuthBackBtn').style.display = 'flex';
    document.getElementById('hvCustAuthBody').innerHTML = `
      <div style="text-align:center; padding-top:8px;">
        <div style="width:54px;height:54px;border-radius:50%;background:#EFF6FF;color:#0068FF;font-size:24px;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;">
          <i class="fa-solid fa-comment-sms"></i>
        </div>
        <h3 style="font-size:19px;font-weight:800;color:#0F172A;margin:0 0 6px;">XÁC THỰC MÃ OTP 6 SỐ</h3>
        <p style="font-size:13px;color:#64748B;margin:0 0 12px;">
          Mã xác thực đã được gửi về <strong>${esc(channel)}</strong> cho SĐT <strong>${esc(_authPhone)}</strong> (hiệu lực 60 giây).
        </p>
        ${demoOtp ? `
          <div class="hv-otp-demo-toast">
            <div style="font-size:11px;color:#F3E5AB;font-weight:700;margin-bottom:2px;"><i class="fa-solid fa-bell"></i> TIN NHẮN ZALO / SMS (MÔ PHỎNG)</div>
            HOA VIENG BLACKSTONES - Ma OTP cua ban la <strong style="color:#4ADE80;font-size:15px;letter-spacing:1.5px;">${esc(demoOtp)}</strong>. Ma co hieu luc trong vong 1 phut.
          </div>
        ` : ''}
        ${errMsg ? `<div style="background:#FEF2F2;border:1px solid #FECACA;color:#B91C1C;padding:8px 12px;border-radius:10px;font-size:12.5px;margin-bottom:10px;">${esc(errMsg)}</div>` : ''}
        <div class="hv-pin-boxes" id="hvOtpBoxes">
          ${[0,1,2,3,4,5].map(() => `<input type="tel" inputmode="numeric" maxlength="1" class="hv-pin-input">`).join('')}
        </div>
        <button type="button" class="hv-auth-primary-btn" onclick="window.hvVerifyOtp()">XÁC NHẬN MÃ OTP</button>
        <div style="margin-top:12px;font-size:12.5px;color:#64748B;">
          Không nhận được mã? <a href="javascript:void(0)" onclick="window.hvResendOtp()" style="color:#84384B;font-weight:700;">Gửi lại OTP</a>
        </div>
      </div>
    `;
    bindDigitBoxes('hvOtpBoxes');
  }

  window.hvResendOtp = async function () {
    const r = await fetch('/api/customer-auth/forgot-pin', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: _authPhone })
    }).then(x => x.json());
    renderOtpStep(r.demoOtp || '', 'Zalo / SMS');
  };

  window.hvVerifyOtp = async function () {
    const code = Array.from(document.querySelectorAll('#hvOtpBoxes .hv-pin-input')).map(i => i.value).join('');
    if (code.length < 6) return renderOtpStep('', 'Zalo / SMS', 'Vui lòng nhập đủ 6 chữ số OTP.');
    const r = await fetch('/api/customer-auth/verify-otp', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: _authPhone, otp: code })
    }).then(x => x.json());
    if (!r.success) return renderOtpStep('', 'Zalo / SMS', r.error || 'Mã OTP không đúng hoặc đã hết hạn.');
    renderSetPinStep(code);
  };

  function renderSetPinStep(verifiedOtp, errMsg = '') {
    _authStep = 'set_pin';
    _authShowPin = false;
    document.getElementById('hvAuthBackBtn').style.display = 'flex';
    document.getElementById('hvCustAuthBody').innerHTML = `
      <div style="text-align:center; padding-top:8px;">
        <div style="width:56px;height:56px;border-radius:50%;background:#1E3A8A;color:#FFFFFF;font-size:24px;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;">
          <i class="fa-solid fa-lock"></i>
        </div>
        <h3 style="font-size:19px;font-weight:800;color:#0F172A;margin:0 0 6px;">ĐẶT MẬT KHẨU 6 SỐ</h3>
        <p style="font-size:13px;color:#64748B;margin:0 0 10px;">
          Tạo mật khẩu 6 chữ số cho SĐT <strong>${esc(_authPhone)}</strong> để đăng nhập nhanh cho những lần đặt hoa sau.
        </p>
        ${errMsg ? `<div style="background:#FEF2F2;border:1px solid #FECACA;color:#B91C1C;padding:8px 12px;border-radius:10px;font-size:12.5px;margin-bottom:10px;">${esc(errMsg)}</div>` : ''}
        <div class="hv-pin-boxes" id="hvSetPinBoxes">
          ${[0,1,2,3,4,5].map(() => `<input type="password" inputmode="numeric" maxlength="1" class="hv-pin-input">`).join('')}
          <button type="button" onclick="window.hvTogglePinVis('hvSetPinBoxes', this)" style="border:none;background:none;color:#475569;font-size:17px;cursor:pointer;padding:6px;"><i class="fa-regular fa-eye"></i></button>
        </div>
        <button type="button" class="hv-auth-primary-btn" onclick="window.hvSaveNewPin('${esc(verifiedOtp)}')">HOÀN TẤT &amp; ĐĂNG NHẬP</button>
      </div>
    `;
    bindDigitBoxes('hvSetPinBoxes');
  }

  window.hvTogglePinVis = function (boxId, btn) {
    _authShowPin = !_authShowPin;
    document.querySelectorAll(`#${boxId} .hv-pin-input`).forEach(i => { i.type = _authShowPin ? 'tel' : 'password'; });
    btn.innerHTML = _authShowPin ? '<i class="fa-regular fa-eye-slash"></i>' : '<i class="fa-regular fa-eye"></i>';
  };

  window.hvSaveNewPin = async function (otp) {
    const pin = Array.from(document.querySelectorAll('#hvSetPinBoxes .hv-pin-input')).map(i => i.value).join('');
    if (!/^\d{6}$/.test(pin)) return renderSetPinStep(otp, 'Mật khẩu phải gồm đúng 6 chữ số.');
    const r = await fetch('/api/customer-auth/set-pin', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: _authPhone, otp, pin })
    }).then(x => x.json());
    if (!r.success) return renderSetPinStep(otp, r.error || 'Không thể lưu mật khẩu.');
    setSession(r.customer);
    renderAccountDashboard('profile');
  };

  function renderPinLoginStep(errMsg = '') {
    _authStep = 'login_pin';
    _authShowPin = false;
    document.getElementById('hvAuthBackBtn').style.display = 'flex';
    document.getElementById('hvCustAuthBody').innerHTML = `
      <div style="text-align:center; padding-top:8px;">
        <div style="width:56px;height:56px;border-radius:50%;background:#1E3A8A;color:#FFFFFF;font-size:24px;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;">
          <i class="fa-solid fa-lock"></i>
        </div>
        <h3 style="font-size:19px;font-weight:800;color:#0F172A;margin:0 0 6px;">NHẬP MẬT KHẨU</h3>
        <p style="font-size:13px;color:#64748B;margin:0 0 8px;">
          Nhập mật khẩu 6 số của SĐT <strong>${esc(_authPhone)}</strong> hoặc chọn <strong>Quên mật khẩu</strong>.
        </p>
        ${errMsg ? `<div style="background:#FEF2F2;border:1px solid #FECACA;color:#B91C1C;padding:8px 12px;border-radius:10px;font-size:12.5px;margin-bottom:10px;">${esc(errMsg)}</div>` : ''}
        <div class="hv-pin-boxes" id="hvLoginPinBoxes">
          ${[0,1,2,3,4,5].map(() => `<input type="password" inputmode="numeric" maxlength="1" class="hv-pin-input">`).join('')}
          <button type="button" onclick="window.hvTogglePinVis('hvLoginPinBoxes', this)" style="border:none;background:none;color:#475569;font-size:17px;cursor:pointer;padding:6px;"><i class="fa-regular fa-eye"></i></button>
        </div>
        <div style="text-align:right;margin-bottom:16px;">
          <a href="javascript:void(0)" onclick="window.hvResendOtp()" style="font-size:13px;font-weight:700;color:#1D4ED8;text-decoration:none;">Quên mật khẩu</a>
        </div>
        <button type="button" class="hv-auth-primary-btn" onclick="window.hvSubmitPinLogin()">HOÀN TẤT</button>
      </div>
    `;
    bindDigitBoxes('hvLoginPinBoxes', () => window.hvSubmitPinLogin());
  }

  window.hvSubmitPinLogin = async function () {
    const pin = Array.from(document.querySelectorAll('#hvLoginPinBoxes .hv-pin-input')).map(i => i.value).join('');
    if (!/^\d{6}$/.test(pin)) return renderPinLoginStep('Vui lòng nhập đủ 6 chữ số mật khẩu.');
    const r = await fetch('/api/customer-auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: _authPhone, pin })
    }).then(x => x.json());
    if (!r.success) return renderPinLoginStep(r.error || 'Mật khẩu 6 số chưa chính xác.');
    setSession(r.customer);
    renderAccountDashboard('profile');
  };

  window.hvLogoutCustomer = function () {
    setSession(null);
    closeAuthModal();
  };

  async function renderAccountDashboard(activeTab = 'profile') {
    const sess = getSession();
    if (!sess) return renderPhoneStep();
    const modal = document.getElementById('hvCustAuthModal');
    modal.classList.add('wide');
    document.getElementById('hvAuthBackBtn').style.display = 'none';

    const r = await fetch('/api/customer-auth/profile?phone=' + encodeURIComponent(sess.phone)).then(x => x.json());
    const c = r.customer || sess;
    const orders = r.orders || [];
    const favorites = r.favoriteProducts || [];
    setSession(c);

    const tabs = [
      { id: 'profile', icon: 'fa-id-card', label: 'Thông tin & VAT' },
      { id: 'orders', icon: 'fa-clock-rotate-left', label: `Lịch sử giao dịch (${orders.length})` },
      { id: 'vouchers', icon: 'fa-ticket', label: 'Ưu đãi cá nhân' },
      { id: 'favorites', icon: 'fa-heart', label: `Yêu thích (${favorites.length})` },
      { id: 'membership', icon: 'fa-crown', label: 'Blackstones Membership' }
    ];

    let tabHtml = '';
    if (activeTab === 'profile') {
      tabHtml = `
        <form onsubmit="window.hvSaveCustomerProfile(event)">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
            <div class="hv-acct-fg"><label>Họ và tên khách hàng</label><input name="full_name" value="${esc(c.full_name || '')}" required></div>
            <div class="hv-acct-fg"><label>Số điện thoại đăng nhập</label><input value="${esc(c.phone || '')}" disabled style="background:#F8FAFC;color:#64748B;"></div>
            <div class="hv-acct-fg"><label>Email cá nhân / nhận báo giá</label><input name="email" value="${esc(c.email || '')}" placeholder="hr@congty.vn"></div>
          </div>
          <div style="margin-top:12px;padding:14px;border-radius:12px;background:#FAF5F6;border:1.5px solid #F0D5DD;">
            <div style="font-size:13.5px;font-weight:800;color:#54202D;margin-bottom:8px;">
              <i class="fa-solid fa-file-invoice-dollar" style="color:#D4AF37;"></i> Thông Tin Xuất Hóa Đơn VAT Đã Lưu (Tự động điền khi đặt hàng — Tiện lợi cho HR/Admin)
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
              <div class="hv-acct-fg"><label>Tên Công Ty / Đơn vị</label><input name="vat_company_name" value="${esc(c.vat_company_name || c.company_name || '')}" placeholder="Công ty TNHH..."></div>
              <div class="hv-acct-fg"><label>Mã Số Thuế (MST)</label><input name="vat_tax_code" value="${esc(c.vat_tax_code || c.tax_code || '')}" placeholder="031xxxxxxx"></div>
              <div class="hv-acct-fg" style="grid-column:1/-1;"><label>Địa chỉ xuất hóa đơn</label><input name="vat_company_address" value="${esc(c.vat_company_address || c.company_address || '')}" placeholder="Số nhà, Đường, Quận/Huyện, TP.HCM"></div>
              <div class="hv-acct-fg" style="grid-column:1/-1;"><label>Email nhận Hóa đơn điện tử VAT</label><input name="vat_email" value="${esc(c.vat_email || c.email || '')}" placeholder="ketoan@congty.vn"></div>
            </div>
          </div>
          <div id="hvProfileSavedMsg" style="display:none;margin-top:10px;padding:9px 12px;border-radius:9px;background:#DCFCE7;color:#166534;font-size:13px;font-weight:700;"></div>
          <button type="submit" class="hv-auth-primary-btn" style="margin-top:14px;height:44px;"><i class="fa-solid fa-floppy-disk"></i> Lưu Thông Tin &amp; Hóa Đơn VAT</button>
        </form>
      `;
    } else if (activeTab === 'orders') {
      tabHtml = orders.length ? orders.map(o => `
        <div style="border:1px solid #F0D5DD;border-radius:12px;padding:12px 14px;margin-bottom:10px;background:#FFF;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
            <strong style="color:#54202D;font-size:14px;">#${esc(o.order_code)}</strong>
            <span style="font-size:11.5px;font-weight:700;padding:3px 9px;border-radius:99px;background:${o.status==='completed'?'#DCFCE7':'#FEF3C7'};color:${o.status==='completed'?'#15803D':'#92400E'};">${esc(o.status)}</span>
          </div>
          <div style="font-size:12.5px;color:#64748B;margin-bottom:6px;">
            <i class="fa-solid fa-location-dot" style="color:#84384B;"></i> ${esc(o.delivery_address || 'TP.HCM')} • ${String(o.created_at || '').slice(0,10)}
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <strong style="color:#84384B;font-size:15px;">${Number(o.total_amount || 0).toLocaleString('vi-VN')}đ</strong>
            <div style="display:flex;gap:6px;">
              <a href="/tracking.html?code=${encodeURIComponent(o.order_code)}" style="padding:6px 12px;border-radius:8px;background:#84384B;color:#fff;font-size:12px;font-weight:700;text-decoration:none;"><i class="fa-solid fa-truck-fast"></i> Theo dõi đơn</a>
              <a href="/?review_order=${encodeURIComponent(o.order_code)}#open-review" onclick="window.closeCustomerAccountModal()" style="padding:6px 12px;border-radius:8px;background:#FAF5F6;border:1px solid #F0D5DD;color:#54202D;font-size:12px;font-weight:700;text-decoration:none;"><i class="fa-solid fa-star" style="color:#D4AF37;"></i> Đánh giá</a>
            </div>
          </div>
        </div>
      `).join('') : '<div style="text-align:center;padding:28px;color:#94A3B8;">Chưa có giao dịch nào gắn với số điện thoại này.</div>';
    } else if (activeTab === 'vouchers') {
      tabHtml = `
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div style="border:1.5px dashed #D4AF37;background:#FFFDF7;border-radius:12px;padding:14px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div><strong style="color:#54202D;font-size:14.5px;">GIẢM 10% — Tang Lễ Blackstones</strong><div style="font-size:12px;color:#64748B;">Áp dụng cho mọi lễ tang do Blackstones tổ chức</div></div>
              <button type="button" onclick="navigator.clipboard?.writeText('BLACKSTONES10');this.textContent='Đã chép!'" style="padding:7px 12px;border-radius:8px;border:none;background:#84384B;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">BLACKSTONES10</button>
            </div>
          </div>
          <div style="border:1.5px dashed #2D5C45;background:#F2F8F4;border-radius:12px;padding:14px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <div><strong style="color:#1E3E2E;font-size:14.5px;">GIẢM 5% — Hội Viên Trăm Tuổi</strong><div style="font-size:12px;color:#475569;">Đặc quyền thành viên hệ sinh thái Blackstones Life Care</div></div>
              <button type="button" onclick="navigator.clipboard?.writeText('HOIVIEN5');this.textContent='Đã chép!'" style="padding:7px 12px;border-radius:8px;border:none;background:#2D5C45;color:#fff;font-size:12px;font-weight:700;cursor:pointer;">HOIVIEN5</button>
            </div>
          </div>
        </div>
      `;
    } else if (activeTab === 'favorites') {
      tabHtml = favorites.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;">${favorites.map(p => `
        <a href="/product-detail.html?id=${p.id}" style="text-decoration:none;border:1px solid #F0D5DD;border-radius:12px;overflow:hidden;background:#fff;display:block;">
          <img src="${esc(p.image)}" style="width:100%;height:130px;object-fit:cover;display:block;">
          <div style="padding:10px;"><div style="font-size:12.5px;font-weight:700;color:#54202D;line-height:1.3;">${esc(p.name)}</div><div style="font-size:13.5px;font-weight:800;color:#84384B;margin-top:4px;">${Number(p.price).toLocaleString('vi-VN')}đ</div></div>
        </a>`).join('')}</div>`
        : '<div style="text-align:center;padding:28px;color:#94A3B8;">Bạn chưa lưu mẫu hoa yêu thích nào. Hãy khám phá danh mục Hoa Viếng Blackstones!</div>';
    } else if (activeTab === 'membership') {
      const isMem = Boolean(c.is_member_100);
      tabHtml = `
        <div style="border-radius:16px;padding:20px;background:${isMem ? 'linear-gradient(135deg,#1D3F2E,#2D5C45)' : 'linear-gradient(135deg,#54202D,#732B3E)'};color:#FFFDF8;border:2px solid #D4AF37;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
            <div>
              <div style="font-size:11px;letter-spacing:1.4px;color:#F3E5AB;font-weight:800;text-transform:uppercase;">BLACKSTONES LIFE CARE</div>
              <div style="font-size:20px;font-weight:800;margin-top:2px;">Hội Viên Trăm Tuổi</div>
            </div>
            <span style="padding:6px 14px;border-radius:999px;font-size:12px;font-weight:800;background:${isMem ? '#DCFCE7' : 'rgba(255,255,255,0.15)'};color:${isMem ? '#166534' : '#F3E5AB'};">
              ${isMem ? '✓ ĐÃ LÀ HỘI VIÊN TRĂM TUỔI' : 'CHƯA KÍCH HOẠT THÀNH VIÊN'}
            </span>
          </div>
          <p style="font-size:13px;opacity:0.92;line-height:1.55;margin:0 0 14px;">
            ${isMem
              ? 'Chúc mừng Quý khách đang hưởng trọn đặc quyền Hội Viên Trăm Tuổi: Giảm ngay 5% mọi đơn hoa viếng, ưu tiên chăm sóc & giao hỏa tốc 24/7 trong suốt 10 năm.'
              : 'Trở thành Hội Viên Trăm Tuổi để nhận đặc quyền giảm ngay 5% khi đặt hoa viếng, chiết khấu hơn 20 dịch vụ trong hệ sinh thái Blackstones và ưu tiên chăm sóc suốt 10 năm.'}
          </p>
          <a href="tel:0868576777" style="display:inline-flex;align-items:center;gap:8px;padding:10px 18px;border-radius:999px;background:#F3E5AB;color:#4A1A26;font-weight:800;font-size:13px;text-decoration:none;">
            <i class="fa-solid fa-phone-volume"></i> ${isMem ? 'Hotline Ưu Tiên Hội Viên: 0868 57 67 77' : 'Đăng Ký Hội Viên Ngay: 0868 57 67 77'}
          </a>
        </div>
      `;
    }

    document.getElementById('hvCustAuthBody').innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;padding-bottom:14px;margin-bottom:14px;border-bottom:1px solid #F0D5DD;padding-right:36px;">
        <div style="width:48px;height:48px;border-radius:50%;background:linear-gradient(135deg,#84384B,#54202D);color:#F3E5AB;font-size:20px;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
          <i class="fa-solid fa-user-check"></i>
        </div>
        <div style="min-width:0;flex:1;">
          <div style="font-size:17px;font-weight:800;color:#54202D;">${esc(c.full_name || 'Khách hàng Blackstones')}</div>
          <div style="font-size:12.5px;color:#64748B;">${esc(c.phone)} ${c.is_member_100 ? '• <strong style="color:#15803D;">👑 Hội Viên Trăm Tuổi</strong>' : ''}</div>
        </div>
        <button type="button" onclick="window.hvLogoutCustomer()" style="padding:7px 12px;border-radius:8px;border:1px solid #FECACA;background:#FEF2F2;color:#DC2626;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;">
          <i class="fa-solid fa-right-from-bracket"></i> Đăng xuất
        </button>
      </div>
      <div class="hv-acct-nav">
        ${tabs.map(t => `<button type="button" class="hv-acct-tab ${activeTab===t.id?'active':''}" onclick="window.hvSwitchAcctTab('${t.id}')"><i class="fa-solid ${t.icon}"></i> ${t.label}</button>`).join('')}
      </div>
      <div>${tabHtml}</div>
    `;
  }

  window.hvSwitchAcctTab = function (tab) { renderAccountDashboard(tab); };

  window.hvSaveCustomerProfile = async function (e) {
    e.preventDefault();
    const sess = getSession();
    if (!sess) return;
    const body = Object.fromEntries(new FormData(e.target).entries());
    body.phone = sess.phone;
    const r = await fetch('/api/customer-auth/profile', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).then(x => x.json());
    if (r.success && r.customer) {
      setSession(r.customer);
      const m = document.getElementById('hvProfileSavedMsg');
      if (m) { m.style.display = 'block'; m.textContent = '✓ Đã lưu thông tin khách hàng & Hóa đơn VAT thành công!'; }
    }
  };

  // Auto-open Review Modal when arriving from Zalo OA Completed Order link (?review_order=...#open-review)
  function checkZaloReviewDeepLink() {
    const params = new URLSearchParams(window.location.search);
    const revOrder = params.get('review_order');
    const revName = params.get('review_name');
    if (revOrder || window.location.hash === '#open-review') {
      setTimeout(() => {
        if (typeof window.openReviewModal === 'function') {
          window.openReviewModal();
          const nameInp = document.getElementById('revAuthor');
          const contentInp = document.getElementById('revContent');
          if (nameInp && revName) nameInp.value = revName;
          if (contentInp && revOrder && !contentInp.value) {
            contentInp.placeholder = `Cảm nhận của Quý khách về đơn hàng #${revOrder}...`;
          }
        }
      }, 450);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    injectStyles();
    mountHeaderButton();
    checkZaloReviewDeepLink();
  });
})();
