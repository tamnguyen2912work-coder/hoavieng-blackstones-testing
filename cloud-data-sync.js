// cloud-data-sync.js - Independent Cloud Data Storage (Private GitHub Data Repo) + Google Sheets Real-Time Backup
// Zero external dependencies (Node.js 22 native fetch + node:sqlite)

const TRANSACTIONAL_TABLES = [
  'orders',
  'order_items',
  'customers',
  'payos_transactions',
  'crm_invoices',
  'crm_dispatch_logs',
  'crm_complaints',
  'crm_penalties',
  'crm_messaging_logs',
  'leads',
  'reviews',
  'partner_settlements',
  'audit_logs',
  'cms_chat_logs'
];

const getCloudToken = () => (process.env.CLOUD_DATA_TOKEN || process.env.GITHUB_TOKEN || '').trim();
const getCloudRepo = () => (process.env.CLOUD_DATA_REPO || 'tamnguyen2912work-coder/hoa-vieng-blackstones-data').trim();
const getCloudFile = () => (process.env.CLOUD_DATA_FILE || 'cloud-orders-snapshot.json').trim();
const getSheetsWebhook = () => (process.env.GOOGLE_SHEETS_WEBHOOK_URL || '').trim();

let syncTimer = null;
let isSyncing = false;
let pendingReason = '';
let lastSyncAt = null;
let lastRestoreAt = null;
let lastSyncError = null;
let lastCloudSha = null;
let lastSheetsPushAt = null;
let lastSheetsError = null;

function isCloudConfigured() {
  return Boolean(getCloudToken() && getCloudRepo());
}

function ghHeaders() {
  return {
    'Authorization': `Bearer ${getCloudToken()}`,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'HoaViengBlackstones-CloudDataSync',
    'Content-Type': 'application/json'
  };
}

function getExistingTables(db) {
  const rows = db.all("SELECT name FROM sqlite_master WHERE type='table'");
  return new Set(rows.map(r => r.name));
}

function getTableColumns(db, tableName) {
  const cols = db.all(`PRAGMA table_info("${tableName}")`);
  return cols.map(c => c.name);
}

function buildSnapshotObject(db) {
  const existing = getExistingTables(db);
  const tables = {};
  const counts = {};
  for (const t of TRANSACTIONAL_TABLES) {
    if (!existing.has(t)) continue;
    const rows = db.all(`SELECT * FROM "${t}"`);
    tables[t] = rows;
    counts[t] = rows.length;
  }
  return {
    schemaVersion: 1,
    project: 'Hoa Vieng Blackstones',
    updatedAt: new Date().toISOString(),
    counts,
    tables
  };
}

function applySnapshotToDb(db, snapshot) {
  if (!snapshot || !snapshot.tables || typeof snapshot.tables !== 'object') {
    return { restoredTables: 0, totalRows: 0 };
  }
  const existing = getExistingTables(db);
  let restoredTables = 0;
  let totalRows = 0;

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE;');
  try {
    for (const t of TRANSACTIONAL_TABLES) {
      if (!existing.has(t) || !Array.isArray(snapshot.tables[t])) continue;
      const rows = snapshot.tables[t];
      const validCols = new Set(getTableColumns(db, t));
      db.exec(`DELETE FROM "${t}";`);

      if (rows.length > 0) {
        for (const row of rows) {
          const cols = Object.keys(row).filter(k => validCols.has(k));
          if (cols.length === 0) continue;
          const placeholders = cols.map(() => '?').join(', ');
          const sql = `INSERT OR REPLACE INTO "${t}" (${cols.map(c => `"${c}"`).join(', ')}) VALUES (${placeholders})`;
          const vals = cols.map(c => row[c] === undefined ? null : row[c]);
          db.prepare(sql).run(...vals);
          totalRows++;
        }
      }
      restoredTables++;
    }
    db.exec('COMMIT;');
  } catch (err) {
    try { db.exec('ROLLBACK;'); } catch {}
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }

  return { restoredTables, totalRows };
}

async function fetchCloudSnapshotFile() {
  const repo = getCloudRepo();
  const filePath = getCloudFile();
  const url = `https://api.github.com/repos/${repo}/contents/${encodeURIComponent(filePath)}`;
  const res = await fetch(url, { headers: ghHeaders() });
  if (res.status === 404) return null;
  const json = await res.json();
  if (!res.ok) throw new Error(`GitHub GET ${res.status}: ${json.message || 'Unknown error'}`);

  let rawText = '';
  if (json.content && json.encoding === 'base64') {
    rawText = Buffer.from(json.content.replace(/\n/g, ''), 'base64').toString('utf8');
  } else if (json.sha) {
    // Large file (> 1MB): fetch via Git Blobs API
    const blobRes = await fetch(`https://api.github.com/repos/${repo}/git/blobs/${json.sha}`, { headers: ghHeaders() });
    const blobJson = await blobRes.json();
    if (!blobRes.ok) throw new Error(`GitHub Blob GET ${blobRes.status}: ${blobJson.message || ''}`);
    rawText = Buffer.from((blobJson.content || '').replace(/\n/g, ''), 'base64').toString('utf8');
  }
  return { sha: json.sha, snapshot: JSON.parse(rawText) };
}

async function restoreFromCloud(db) {
  if (!isCloudConfigured()) {
    console.log('ℹ️  Cloud Data Sync: Chưa cấu hình CLOUD_DATA_TOKEN — đang dùng SQLite cục bộ.');
    return { restored: false, reason: 'not_configured' };
  }
  try {
    const remote = await fetchCloudSnapshotFile();
    if (!remote) {
      console.log('☁️  Cloud Data Repo chưa có snapshot — đang đẩy bản dữ liệu khởi tạo lên Cloud...');
      const pushed = await syncToCloudNow(db, 'Initial Cloud Data seed');
      return { restored: false, seeded: true, ...pushed };
    }
    lastCloudSha = remote.sha;
    const stats = applySnapshotToDb(db, remote.snapshot);
    lastRestoreAt = new Date().toISOString();
    lastSyncError = null;
    console.log(`☁️  Cloud Data Restored: ${stats.restoredTables} bảng, ${stats.totalRows} bản ghi (Orders: ${remote.snapshot.counts?.orders ?? 0}, Customers: ${remote.snapshot.counts?.customers ?? 0}) từ ${getCloudRepo()}`);
    return { restored: true, ...stats, counts: remote.snapshot.counts || {} };
  } catch (err) {
    lastSyncError = err.message;
    console.error('⚠️  Cloud Data Restore error:', err.message);
    return { restored: false, error: err.message };
  }
}

async function syncToCloudNow(db, reason = 'Auto sync') {
  if (!isCloudConfigured()) return { synced: false, reason: 'not_configured' };
  if (isSyncing) {
    pendingReason = reason;
    return { synced: false, queued: true };
  }
  isSyncing = true;
  try {
    const snapshot = buildSnapshotObject(db);
    const contentB64 = Buffer.from(JSON.stringify(snapshot, null, 2), 'utf8').toString('base64');
    const repo = getCloudRepo();
    const filePath = getCloudFile();
    const url = `https://api.github.com/repos/${repo}/contents/${encodeURIComponent(filePath)}`;

    // Ensure latest SHA before writing
    let sha = lastCloudSha;
    if (!sha) {
      const checkRes = await fetch(url, { headers: ghHeaders() });
      if (checkRes.ok) {
        const j = await checkRes.json();
        sha = j.sha || null;
      }
    }

    const doPut = async (useSha) => {
      const body = {
        message: `[CloudData] ${reason} (orders:${snapshot.counts.orders || 0}, customers:${snapshot.counts.customers || 0})`,
        content: contentB64
      };
      if (useSha) body.sha = useSha;
      return fetch(url, { method: 'PUT', headers: ghHeaders(), body: JSON.stringify(body) });
    };

    let putRes = await doPut(sha);
    if (putRes.status === 409 || putRes.status === 422) {
      // Refresh SHA once on optimistic conflict
      const refRes = await fetch(url, { headers: ghHeaders() });
      if (refRes.ok) {
        const refJson = await refRes.json();
        sha = refJson.sha || null;
        putRes = await doPut(sha);
      }
    }

    const putJson = await putRes.json();
    if (!putRes.ok) {
      throw new Error(`GitHub PUT ${putRes.status}: ${putJson.message || 'Unknown error'}`);
    }

    lastCloudSha = putJson.content?.sha || sha;
    lastSyncAt = new Date().toISOString();
    lastSyncError = null;
    console.log(`☁️  Cloud Data Synced (${reason}): orders=${snapshot.counts.orders || 0}, customers=${snapshot.counts.customers || 0}`);
    return { synced: true, sha: lastCloudSha, counts: snapshot.counts, syncedAt: lastSyncAt };
  } catch (err) {
    lastSyncError = err.message;
    console.error('⚠️  Cloud Data Sync error:', err.message);
    return { synced: false, error: err.message };
  } finally {
    isSyncing = false;
    if (pendingReason) {
      const nextReason = pendingReason;
      pendingReason = '';
      scheduleCloudSync(db, nextReason);
    }
  }
}

function scheduleCloudSync(db, reason = 'Data updated') {
  if (!isCloudConfigured()) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    syncToCloudNow(db, reason);
  }, 2500);
}

async function pushOrderToGoogleSheets(db, orderCode, eventType = 'order_created') {
  const webhookUrl = getSheetsWebhook();
  if (!webhookUrl || !orderCode) return { pushed: false, reason: 'not_configured' };
  try {
    const ord = db.get('SELECT * FROM orders WHERE order_code = ?', [orderCode]);
    if (!ord) return { pushed: false, reason: 'order_not_found' };
    const items = db.all('SELECT product_name, quantity, price FROM order_items WHERE order_id = ?', [ord.id]);
    const itemsSummary = items.map(i => `${i.product_name} (x${i.quantity})`).join('; ');
    const cust = ord.customer_phone ? db.get('SELECT * FROM customers WHERE phone = ?', [ord.customer_phone]) : null;

    const payload = {
      type: 'order',
      event: eventType,
      timestamp: new Date().toISOString(),
      order_code: ord.order_code,
      created_at: ord.created_at || new Date().toISOString(),
      customer_name: ord.customer_name || '',
      customer_phone: ord.customer_phone || '',
      customer_email: ord.customer_email || '',
      recipient_name: ord.recipient_name || '',
      recipient_phone: ord.recipient_phone || '',
      delivery_address: ord.delivery_address || '',
      delivery_time_slot: ord.delivery_time_slot || '',
      items_summary: itemsSummary,
      total_amount: Number(ord.total_amount || 0),
      payment_method: ord.payment_method || '',
      payment_status: ord.payment_status || 'unpaid',
      status: ord.status || 'pending',
      ribbon_text: ord.ribbon_text || '',
      note: ord.note || '',
      vat_company: ord.vat_company_name || '',
      vat_tax_code: ord.vat_tax_code || '',
      tracking_url: `https://hoavieng.blackstones.vn/tracking.html?code=${encodeURIComponent(ord.order_code)}`,
      customer: cust || null
    };

    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'follow'
    });
    lastSheetsPushAt = new Date().toISOString();
    lastSheetsError = res.ok ? null : `HTTP ${res.status}`;
    if (res.ok) {
      console.log(`📊 Google Sheets Backup OK: ${ord.order_code} (${eventType})`);
    }
    return { pushed: res.ok, status: res.status };
  } catch (err) {
    lastSheetsError = err.message;
    console.error('⚠️  Google Sheets Backup error:', err.message);
    return { pushed: false, error: err.message };
  }
}

async function pushCustomerToGoogleSheets(db, phone) {
  const webhookUrl = getSheetsWebhook();
  if (!webhookUrl || !phone) return { pushed: false, reason: 'not_configured' };
  try {
    const cust = db.get('SELECT * FROM customers WHERE phone = ?', [phone]);
    if (!cust) return { pushed: false, reason: 'customer_not_found' };
    const payload = { type: 'customer', ...cust };
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'follow'
    });
    lastSheetsPushAt = new Date().toISOString();
    lastSheetsError = res.ok ? null : `HTTP ${res.status}`;
    if (res.ok) console.log(`📊 Google Sheets Customer Sync OK: ${cust.phone}`);
    return { pushed: res.ok, status: res.status };
  } catch (err) {
    lastSheetsError = err.message;
    console.error('⚠️  Google Sheets Customer Sync error:', err.message);
    return { pushed: false, error: err.message };
  }
}

function exportOrdersCsv(db) {
  const orders = db.all('SELECT * FROM orders ORDER BY id DESC');
  const headers = [
    'Mã Đơn', 'Ngày Tạo', 'Khách Hàng', 'SĐT Khách', 'Người Nhận', 'SĐT Nhận',
    'Địa Chỉ Giao', 'Khung Giờ', 'Tổng Tiền (VNĐ)', 'Thanh Toán', 'TT Thanh Toán',
    'Trạng Thái Đơn', 'Nội Dung Băng Rôn', 'Công Ty VAT', 'MST VAT'
  ];
  const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(escCsv).join(',')];
  for (const o of orders) {
    lines.push([
      o.order_code, o.created_at, o.customer_name, o.customer_phone, o.recipient_name,
      o.recipient_phone, o.delivery_address, o.delivery_time_slot, o.total_amount,
      o.payment_method, o.payment_status, o.status, o.ribbon_text,
      o.vat_company_name || '', o.vat_tax_code || ''
    ].map(escCsv).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}

function exportCustomersCsv(db) {
  const customers = db.all('SELECT * FROM customers ORDER BY id DESC');
  const headers = [
    'ID', 'Họ Và Tên', 'SĐT Khách Hàng', 'Email', 'Phân Loại', 'Nguồn',
    'Số Đơn', 'Tổng Chi Tiêu (VNĐ)', 'Hội Viên Trăm Tuổi',
    'Tên Công Ty VAT', 'MST VAT', 'Địa Chỉ VAT', 'Email Nhận VAT', 'Ngày Tạo'
  ];
  const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(escCsv).join(',')];
  for (const c of customers) {
    lines.push([
      c.id, c.full_name, "'" + String(c.phone || ''), c.email || '',
      c.customer_type || 'Khách lẻ', c.source || 'Website',
      Number(c.order_count || 0), Number(c.total_spent || 0),
      c.is_member_100 ? 'Có (Hội viên -5%)' : 'Chưa',
      c.vat_company_name || c.company_name || '',
      c.vat_tax_code || c.tax_code || '',
      c.vat_company_address || c.company_address || '',
      c.vat_email || c.email || '',
      c.created_at || ''
    ].map(escCsv).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}

function getCloudStatus(db) {
  const ordersCount = db.get('SELECT COUNT(*) as c FROM orders')?.c || 0;
  const customersCount = db.get('SELECT COUNT(*) as c FROM customers')?.c || 0;
  return {
    cloudConfigured: isCloudConfigured(),
    cloudRepo: getCloudRepo(),
    cloudFile: getCloudFile(),
    sheetsConfigured: Boolean(getSheetsWebhook()),
    lastRestoreAt,
    lastSyncAt,
    lastSyncError,
    lastSheetsPushAt,
    lastSheetsError,
    liveCounts: { orders: ordersCount, customers: customersCount }
  };
}

module.exports = {
  TRANSACTIONAL_TABLES,
  isCloudConfigured,
  restoreFromCloud,
  syncToCloudNow,
  scheduleCloudSync,
  pushOrderToGoogleSheets,
  pushCustomerToGoogleSheets,
  exportOrdersCsv,
  exportCustomersCsv,
  getCloudStatus
};
