-- 004 补充和复核在原记录内进行。部分唯一索引防止并发选定两人。
CREATE TABLE IF NOT EXISTS claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES items(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  lost_date TEXT NOT NULL,
  lost_place TEXT NOT NULL,
  description TEXT NOT NULL,
  claim_status TEXT NOT NULL CHECK (claim_status IN (
    'PENDING_VERIFY','PENDING_SUPPLEMENT','SELECTED','SUSPENDED',
    'REJECTED','UNDER_REVIEW','COMPLETED','ENDED')),
  supplement_reason TEXT,
  reject_reason TEXT,
  appealed_at TEXT,
  appeal_reason TEXT,
  end_reason TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (id, item_id),
  CHECK (claim_status <> 'PENDING_SUPPLEMENT' OR length(trim(coalesce(supplement_reason,''))) > 0),
  CHECK (claim_status <> 'REJECTED' OR length(trim(coalesce(reject_reason,''))) > 0),
  CHECK (claim_status <> 'UNDER_REVIEW' OR (appealed_at IS NOT NULL AND length(trim(coalesce(appeal_reason,''))) > 0)),
  CHECK (claim_status <> 'ENDED' OR length(trim(coalesce(end_reason,''))) > 0),
  CHECK ((claim_status = 'COMPLETED') = (completed_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_claims_item_user ON claims(item_id, user_id);
CREATE UNIQUE INDEX IF NOT EXISTS uk_claims_item_selected ON claims(item_id) WHERE claim_status = 'SELECTED';
CREATE UNIQUE INDEX IF NOT EXISTS uk_claims_item_completed ON claims(item_id) WHERE claim_status = 'COMPLETED';
CREATE INDEX IF NOT EXISTS idx_claims_item_status ON claims(item_id, claim_status);
CREATE INDEX IF NOT EXISTS idx_claims_user ON claims(user_id, created_at);

CREATE TRIGGER IF NOT EXISTS trg_claims_no_self
BEFORE INSERT ON claims WHEN NEW.user_id = (SELECT publisher_id FROM items WHERE id = NEW.item_id)
BEGIN
  SELECT RAISE(ABORT, '不能认领自己的物品');
END;
