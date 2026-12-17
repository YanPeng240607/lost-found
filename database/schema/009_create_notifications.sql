-- 009 站内通知表：只在平台内提醒，不接微信或短信
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS notifications (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users (id),
  item_id     INTEGER REFERENCES items (id),
  notify_type TEXT    NOT NULL,
  content     TEXT    NOT NULL,
  is_read     INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  created_at  TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, is_read, created_at);
