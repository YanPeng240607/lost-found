-- 010 操作记录表：只增不改，触发器禁止 UPDATE / DELETE
-- operator_id 为 NULL 表示系统自动动作（如提案超时失效）
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS operation_logs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT    NOT NULL CHECK (entity_type IN (
                'ITEM', 'CLAIM', 'APPOINTMENT', 'HANDOVER', 'REPORT', 'USER')),
  entity_id   INTEGER NOT NULL,
  action      TEXT    NOT NULL,
  from_status TEXT,
  to_status   TEXT,
  operator_id INTEGER REFERENCES users (id),
  reason      TEXT,
  detail      TEXT,
  created_at  TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_logs_entity ON operation_logs (entity_type, entity_id, id);

CREATE TRIGGER IF NOT EXISTS trg_operation_logs_no_update
BEFORE UPDATE ON operation_logs
BEGIN
  SELECT RAISE(ABORT, 'operation_logs 只增不改');
END;

CREATE TRIGGER IF NOT EXISTS trg_operation_logs_no_delete
BEFORE DELETE ON operation_logs
BEGIN
  SELECT RAISE(ABORT, 'operation_logs 只增不改');
END;

-- 防止 SQLite 的 INSERT OR REPLACE 复用已有主键绕过普通更新入口。
CREATE TRIGGER IF NOT EXISTS trg_operation_logs_no_replace
BEFORE INSERT ON operation_logs WHEN EXISTS (SELECT 1 FROM operation_logs WHERE id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'operation_logs 只增不改');
END;
