-- 002 会话表：登录后下发 Bearer 令牌，库里只存令牌哈希与过期时间
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS sessions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users (id),
  token_hash  TEXT    NOT NULL,
  expires_at  TEXT    NOT NULL,
  created_at  TEXT    NOT NULL,
  CONSTRAINT uk_sessions_token_hash UNIQUE (token_hash)
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);
