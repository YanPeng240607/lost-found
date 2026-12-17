-- 006 预约取消或被改约替换时作废旧单，保留历史。交接码由服务密钥和随机数推导。
CREATE TABLE IF NOT EXISTS handovers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES items(id),
  claim_id INTEGER NOT NULL REFERENCES claims(id),
  appointment_id INTEGER NOT NULL UNIQUE,
  code_nonce TEXT,
  started_at TEXT,
  code_expires_at TEXT,
  code_attempts INTEGER NOT NULL DEFAULT 0 CHECK (code_attempts >= 0),
  disputed_at TEXT,
  voided_at TEXT,
  redeemed_at TEXT,
  redeemed_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (appointment_id,claim_id,item_id) REFERENCES appointments(id,claim_id,item_id),
  CHECK ((redeemed_at IS NULL) = (redeemed_by IS NULL)),
  CHECK (redeemed_at IS NULL OR (voided_at IS NULL AND disputed_at IS NULL AND started_at IS NOT NULL)),
  CHECK (code_nonce IS NULL OR (started_at IS NOT NULL AND code_expires_at IS NOT NULL AND
                                voided_at IS NULL AND redeemed_at IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uk_handovers_item ON handovers(item_id) WHERE voided_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uk_handovers_claim ON handovers(claim_id) WHERE voided_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uk_handovers_redeemed ON handovers(item_id) WHERE redeemed_at IS NOT NULL;
CREATE TRIGGER IF NOT EXISTS trg_handovers_no_repeat
BEFORE UPDATE ON handovers WHEN OLD.redeemed_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, '核销记录不可重复写入');
END;
CREATE TRIGGER IF NOT EXISTS trg_handovers_no_delete_redeemed
BEFORE DELETE ON handovers WHEN OLD.redeemed_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, '已核销记录不可删除');
END;
CREATE TRIGGER IF NOT EXISTS trg_handovers_no_replace_redeemed
BEFORE INSERT ON handovers WHEN EXISTS (
  SELECT 1 FROM handovers WHERE redeemed_at IS NOT NULL AND
    (id = NEW.id OR appointment_id = NEW.appointment_id OR
     (voided_at IS NULL AND NEW.voided_at IS NULL AND (item_id = NEW.item_id OR claim_id = NEW.claim_id)))
)
BEGIN
  SELECT RAISE(ABORT, '已核销记录不可替换');
END;
