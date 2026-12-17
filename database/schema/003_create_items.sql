-- 003 物品与申请各有自己的状态。审核退回时保留内容摘要，防止未经修改反复送审。
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  publisher_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  category TEXT NOT NULL,
  pickup_place TEXT NOT NULL,
  pickup_date TEXT NOT NULL,
  description TEXT NOT NULL,
  hidden_feature TEXT NOT NULL,
  item_status TEXT NOT NULL CHECK (item_status IN (
    'PENDING_AUDIT','SENT_BACK','AVAILABLE','CLAIMING','PENDING_HANDOVER',
    'RETURNED','CLOSED','CLOSED_ABNORMAL')),
  mask_confirmed INTEGER NOT NULL CHECK (mask_confirmed = 1),
  send_back_reason TEXT,
  sent_back_hash TEXT,
  close_reason TEXT,
  publisher_declared_returned INTEGER NOT NULL DEFAULT 0 CHECK (publisher_declared_returned IN (0,1)),
  custody_confirmed INTEGER NOT NULL DEFAULT 1 CHECK (custody_confirmed IN (0,1)),
  submitted_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (item_status <> 'SENT_BACK' OR length(trim(coalesce(send_back_reason,''))) > 0),
  CHECK (item_status NOT IN ('CLOSED','CLOSED_ABNORMAL') OR length(trim(coalesce(close_reason,''))) > 0),
  CHECK (publisher_declared_returned = 0 OR item_status = 'CLOSED'),
  CHECK (item_status <> 'AVAILABLE' OR custody_confirmed = 1)
);
CREATE INDEX IF NOT EXISTS idx_items_status_date ON items(item_status, pickup_date);
CREATE INDEX IF NOT EXISTS idx_items_publisher ON items(publisher_id, created_at);
