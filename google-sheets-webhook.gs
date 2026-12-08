/**
 * HOA VIẾNG BLACKSTONES — GOOGLE SHEETS REAL-TIME BACKUP (ĐƠN HÀNG & KHÁCH HÀNG)
 * Tự động ghi 2 tab độc lập:
 *   1. "DonHangLive"   — Toàn bộ đơn hàng mới & cập nhật thanh toán PayOS
 *   2. "KhachHangLive" — Toàn bộ data khách hàng mới, thông tin xuất VAT & Hội Viên Trăm Tuổi
 */

const ORDER_SHEET_NAME = 'DonHangLive';
const CUSTOMER_SHEET_NAME = 'KhachHangLive';

function getOrCreateOrderSheet(ss) {
  let sheet = ss.getSheetByName(ORDER_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(ORDER_SHEET_NAME);
    const headers = [
      'Mã Đơn', 'Thời Gian Đặt', 'Sự Kiện', 'Khách Hàng', 'SĐT Khách', 'Email',
      'Người Nhận', 'SĐT Nhận', 'Địa Chỉ Giao', 'Khung Giờ', 'Sản Phẩm',
      'Tổng Tiền (VNĐ)', 'PT Thanh Toán', 'TT Thanh Toán', 'Trạng Thái Đơn',
      'Nội Dung Băng Rôn', 'Công Ty VAT', 'MST VAT', 'Link Theo Dõi', 'Cập Nhật Lúc'
    ];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#54202D').setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getOrCreateCustomerSheet(ss) {
  let sheet = ss.getSheetByName(CUSTOMER_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(CUSTOMER_SHEET_NAME);
    const headers = [
      'SĐT Khách Hàng', 'Họ Và Tên', 'Email', 'Phân Loại', 'Nguồn',
      'Số Đơn', 'Tổng Chi Tiêu (VNĐ)', 'Hội Viên Trăm Tuổi',
      'Tên Công Ty VAT', 'MST VAT', 'Địa Chỉ VAT', 'Email Nhận VAT', 'Cập Nhật Lúc'
    ];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#1E3A8A').setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function upsertByFirstCol(sheet, keyVal, rowValues) {
  const lastRow = sheet.getLastRow();
  let existingRow = -1;
  const target = String(keyVal || '').replace(/^'/, '').trim();
  if (lastRow >= 2 && target) {
    const keys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < keys.length; i++) {
      if (String(keys[i][0]).replace(/^'/, '').trim() === target) {
        existingRow = i + 2;
        break;
      }
    }
  }
  if (existingRow > 0) {
    sheet.getRange(existingRow, 1, 1, rowValues.length).setValues([rowValues]);
    return 'updated';
  }
  sheet.appendRow(rowValues);
  return 'inserted';
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents || '{}');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const nowVN = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

    if (data.type === 'customer') {
      const sheet = getOrCreateCustomerSheet(ss);
      const row = [
        "'" + String(data.phone || ''),
        data.full_name || '',
        data.email || '',
        data.customer_type || 'Khách lẻ',
        data.source || 'Website',
        Number(data.order_count || 0),
        Number(data.total_spent || 0),
        data.is_member_100 ? 'Có (Hội viên -5%)' : 'Chưa',
        data.vat_company_name || data.company_name || '',
        "'" + String(data.vat_tax_code || data.tax_code || ''),
        data.vat_company_address || data.company_address || '',
        data.vat_email || data.email || '',
        nowVN
      ];
      const action = upsertByFirstCol(sheet, data.phone, row);
      return ContentService.createTextOutput(JSON.stringify({ success: true, type: 'customer', phone: data.phone, action }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // Default: Order row (+ optional linked customer upsert if customer object included)
    const orderSheet = getOrCreateOrderSheet(ss);
    const orderRow = [
      data.order_code || '',
      data.created_at || '',
      data.event || 'order_created',
      data.customer_name || '',
      "'" + String(data.customer_phone || ''),
      data.customer_email || '',
      data.recipient_name || '',
      "'" + String(data.recipient_phone || ''),
      data.delivery_address || '',
      data.delivery_time_slot || '',
      data.items_summary || '',
      Number(data.total_amount || 0),
      data.payment_method || '',
      data.payment_status || 'unpaid',
      data.status || 'pending',
      data.ribbon_text || '',
      data.vat_company || '',
      "'" + String(data.vat_tax_code || ''),
      data.tracking_url || '',
      nowVN
    ];
    const action = upsertByFirstCol(orderSheet, data.order_code, orderRow);

    if (data.customer && data.customer.phone) {
      const custSheet = getOrCreateCustomerSheet(ss);
      const c = data.customer;
      upsertByFirstCol(custSheet, c.phone, [
        "'" + String(c.phone || ''),
        c.full_name || data.customer_name || '',
        c.email || data.customer_email || '',
        c.customer_type || 'Khách lẻ',
        c.source || 'Website',
        Number(c.order_count || 1),
        Number(c.total_spent || data.total_amount || 0),
        c.is_member_100 ? 'Có (Hội viên -5%)' : 'Chưa',
        c.vat_company_name || c.company_name || data.vat_company || '',
        "'" + String(c.vat_tax_code || c.tax_code || data.vat_tax_code || ''),
        c.vat_company_address || c.company_address || '',
        c.vat_email || c.email || '',
        nowVN
      ]);
    }

    return ContentService.createTextOutput(JSON.stringify({ success: true, type: 'order', order_code: data.order_code, action }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
