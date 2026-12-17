-- 012 一张未决交接异常只允许对方补充一次独立说明，管理员复核双方材料时使用。
CREATE TABLE IF NOT EXISTS report_statements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id INTEGER NOT NULL REFERENCES reports(id),
  author_id INTEGER NOT NULL REFERENCES users(id),
  content TEXT NOT NULL CHECK (length(trim(content)) > 0),
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_report_statements_report ON report_statements(report_id);
CREATE TRIGGER IF NOT EXISTS trg_report_statements_no_update
BEFORE UPDATE ON report_statements
BEGIN
  SELECT RAISE(ABORT, '交接说明不可覆盖');
END;
CREATE TRIGGER IF NOT EXISTS trg_report_statements_no_delete
BEFORE DELETE ON report_statements
BEGIN
  SELECT RAISE(ABORT, '交接说明不可删除');
END;
