-- 007 只保存键和请求的带密钥摘要。按申请人隔离，重放只返回该次核销的结果。
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  key_hash TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  handover_id INTEGER NOT NULL REFERENCES handovers(id),
  response_code INTEGER NOT NULL,
  response_message TEXT NOT NULL,
  response_data TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_idempotency_keys_user_key ON idempotency_keys(user_id,key_hash);
CREATE UNIQUE INDEX IF NOT EXISTS uk_idempotency_keys_success ON idempotency_keys(handover_id) WHERE response_code = 0;
