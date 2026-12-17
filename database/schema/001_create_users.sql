-- 001 账号表：学生与管理员，role 区分，管理员不分级
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  username        TEXT    NOT NULL,
  display_name    TEXT    NOT NULL,
  role            TEXT    NOT NULL CHECK (role IN ('STUDENT', 'ADMIN')),
  account_status  TEXT    NOT NULL DEFAULT 'ACTIVE' CHECK (account_status IN ('ACTIVE', 'LIMITED')),
  password_hash   TEXT    NOT NULL,
  password_salt   TEXT    NOT NULL,
  created_at      TEXT    NOT NULL,
  updated_at      TEXT    NOT NULL,
  CONSTRAINT uk_users_username UNIQUE (username)
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
