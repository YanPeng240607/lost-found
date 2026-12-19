CREATE TABLE IF NOT EXISTS lost_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  category TEXT,
  location_code TEXT,
  keywords TEXT,
  lost_date TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CLOSED')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (coalesce(length(trim(category)), 0) > 0 OR coalesce(length(trim(keywords)), 0) > 0)
);
CREATE INDEX IF NOT EXISTS idx_lost_reports_user_status ON lost_reports(user_id, status);
CREATE INDEX IF NOT EXISTS idx_lost_reports_active ON lost_reports(id) WHERE status = 'ACTIVE';

CREATE TABLE IF NOT EXISTS match_notifications (
  lost_report_id INTEGER NOT NULL REFERENCES lost_reports(id),
  item_id INTEGER NOT NULL REFERENCES items(id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (lost_report_id, item_id)
);
