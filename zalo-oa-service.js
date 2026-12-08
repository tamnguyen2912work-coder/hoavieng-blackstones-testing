/**
 * Hoa Viếng Blackstones — Zalo OA / ZNS Automated Messaging Service
 * Ready for production Zalo OA API integration:
 * Just set ZALO_OA_ACCESS_TOKEN (and optional ZALO_OA_APP_URL) in environment variables.
 * When token is not set, operates in Preview/Sandbox mode and logs rich payload cards to crm_messaging_logs.
 */

const SITE_BASE = (process.env.PUBLIC_SITE_URL || 'https://hoavieng.blackstones.vn').replace(/\/$/, '');

function buildOrderConfirmMessage(order) {
  const code = order.order_code || '';
  const trackUrl = `${SITE_BASE}/tracking.html?code=${encodeURIComponent(code)}`;
  const amount = Number(order.total_amount || 0).toLocaleString('vi-VN') + 'đ';
  const text = [
    `[HOA VIẾNG BLACKSTONES] XÁC NHẬN ĐƠN HÀNG #${code}`,
    `Kính chào Quý khách ${order.customer_name || ''},`,
    `Đơn hàng hoa viếng của Quý khách đã được tiếp nhận & xác nhận.`,
    `• Tổng giá trị: ${amount}`,
    `• Địa điểm giao: ${order.delivery_address || 'TP.HCM'}`,
    `• Thời gian: ${order.delivery_time_slot || 'Giao hỏa tốc 90–120 phút'}`,
    `Quý khách có thể theo dõi tiến độ cắm hoa & ảnh duyệt QC 2 chiều trực tiếp tại nút bên dưới.`
  ].join('\n');

  return {
    template_type: 'order_confirmed',
    title: `Xác nhận đơn hàng #${code}`,
    recipient_phone: order.customer_phone || '',
    order_code: code,
    message_text: text,
    buttons: [
      { label: 'Theo dõi đơn hàng (Track)', type: 'oa.open.url', url: trackUrl, style: 'primary' }
    ],
    zalo_oa_payload: {
      recipient: { phone: order.customer_phone || '' },
      message: {
        attachment: {
          type: 'template',
          payload: {
            template_type: 'list',
            elements: [
              { title: `Xác nhận đơn #${code} — Hoa Viếng Blackstones`, subtitle: `${amount} • ${order.delivery_address || ''}` }
            ],
            buttons: [
              { title: 'Theo dõi đơn hàng', type: 'oa.open.url', payload: { url: trackUrl } }
            ]
          }
        }
      }
    }
  };
}

function buildOrderCompletedMessage(order) {
  const code = order.order_code || '';
  const confirmUrl = `${SITE_BASE}/tracking.html?code=${encodeURIComponent(code)}#confirm`;
  const reviewUrl = `${SITE_BASE}/?review_order=${encodeURIComponent(code)}&review_name=${encodeURIComponent(order.customer_name || '')}#open-review`;
  const text = [
    `[HOA VIẾNG BLACKSTONES] HOÀN TẤT GIAO HOA #${code}`,
    `Kính chào Quý khách ${order.customer_name || ''},`,
    `Đơn hoa viếng #${code} đã được đội ngũ Blackstones bàn giao trang trọng tại ${order.delivery_address || 'lễ viếng'}.`,
    `Kính mời Quý khách bấm nút Xác nhận đã nhận hoa và gửi Đánh giá dịch vụ để Blackstones phục vụ ngày càng chu toàn hơn.`
  ].join('\n');

  return {
    template_type: 'order_completed',
    title: `Hoàn tất đơn hàng #${code}`,
    recipient_phone: order.customer_phone || '',
    order_code: code,
    message_text: text,
    buttons: [
      { label: 'Xác nhận đã nhận hoa', type: 'oa.open.url', url: confirmUrl, style: 'success' },
      { label: 'Đánh giá dịch vụ', type: 'oa.open.url', url: reviewUrl, style: 'gold' }
    ],
    zalo_oa_payload: {
      recipient: { phone: order.customer_phone || '' },
      message: {
        attachment: {
          type: 'template',
          payload: {
            template_type: 'list',
            elements: [
              { title: `Đã hoàn tất giao hoa #${code}`, subtitle: order.delivery_address || 'Hoa Viếng Blackstones' }
            ],
            buttons: [
              { title: 'Xác nhận đã nhận hoa', type: 'oa.open.url', payload: { url: confirmUrl } },
              { title: 'Đánh giá dịch vụ', type: 'oa.open.url', payload: { url: reviewUrl } }
            ]
          }
        }
      }
    }
  };
}

async function dispatchZaloOA(db, msgObj) {
  const token = process.env.ZALO_OA_ACCESS_TOKEN || '';
  let status = 'queued_sandbox';
  let channelLabel = 'Zalo OA (Sẵn sàng kết nối)';

  if (token) {
    try {
      const resp = await fetch('https://openapi.zalo.me/v3.0/oa/message/cs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'access_token': token },
        body: JSON.stringify(msgObj.zalo_oa_payload)
      });
      status = resp.ok ? 'sent_live' : 'failed_live';
      channelLabel = 'Zalo OA Live';
    } catch (e) {
      status = 'failed_live';
    }
  }

  try {
    db.run(
      `INSERT INTO crm_messaging_logs (channel, recipient, order_code, template_name, message_body, status) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        channelLabel,
        msgObj.recipient_phone || '',
        msgObj.order_code || '',
        msgObj.template_type,
        JSON.stringify({ text: msgObj.message_text, buttons: msgObj.buttons }),
        status
      ]
    );
  } catch (e) {}

  return { success: true, mode: token ? 'live' : 'sandbox', status, message: msgObj };
}

module.exports = {
  buildOrderConfirmMessage,
  buildOrderCompletedMessage,
  dispatchZaloOA
};
