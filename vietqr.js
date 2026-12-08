// vietqr.js - Tích hợp cổng thanh toán VietQR chuẩn Napas247 cho Hoa Viếng Blackstones

const BLACKSTONES_QR_CONFIG = {
  bankId: process.env.VIETQR_BANK_ID || "MB", // Ngân hàng Quân Đội MBBank (hỗ trợ Napas 24/7 tức thì)
  bankName: "Ngân hàng TMCP Quân Đội (MBBank)",
  accountNo: process.env.VIETQR_ACCOUNT_NO || "0868576777", // Đồng bộ hotline doanh nghiệp
  accountName: process.env.VIETQR_ACCOUNT_NAME || "HOA VIENG BLACKSTONES",
  template: process.env.VIETQR_TEMPLATE || "compact2",
};

/**
 * Sinh mã thanh toán VietQR Napas247 theo chuẩn ngân hàng
 * @param {Object} options
 * @param {number} options.amount - Số tiền thực tế sau giảm giá
 * @param {string} options.orderCode - Mã đơn hàng (ví dụ: BST202611130001)
 * @param {string} [options.description] - Nội dung chuyển khoản
 */
function createVietQrPayment({ amount, orderCode, description }) {
  const bankId = process.env.VIETQR_BANK_ID || BLACKSTONES_QR_CONFIG.bankId;
  const accountNo = process.env.VIETQR_ACCOUNT_NO || BLACKSTONES_QR_CONFIG.accountNo;
  const accountName = process.env.VIETQR_ACCOUNT_NAME || BLACKSTONES_QR_CONFIG.accountName;
  const template = process.env.VIETQR_TEMPLATE || BLACKSTONES_QR_CONFIG.template;

  const transferContent = (description || `THANH TOAN ${orderCode}`).toUpperCase().replace(/[^A-Z0-9 ]/g, "");
  
  const qrUrl = `https://img.vietqr.io/image/${bankId}-${accountNo}-${template}.png?amount=${amount}&addInfo=${encodeURIComponent(transferContent)}&accountName=${encodeURIComponent(accountName)}`;

  return {
    qrUrl,
    bankId,
    bankName: BLACKSTONES_QR_CONFIG.bankName,
    accountNo,
    accountName,
    amount,
    transferContent,
    orderCode,
  };
}

module.exports = {
  BLACKSTONES_QR_CONFIG,
  createVietQrPayment,
};
