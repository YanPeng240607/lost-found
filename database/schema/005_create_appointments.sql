-- 005 已生效的预约可与一份待回复改约并存。UTC ISO 时间可直接按字典序比较。
CREATE TABLE IF NOT EXISTS appointments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES items(id),
  claim_id INTEGER NOT NULL,
  proposer_id INTEGER NOT NULL REFERENCES users(id),
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL CHECK (end_at > start_at),
  place TEXT NOT NULL,
  note TEXT,
  appointment_status TEXT NOT NULL CHECK (appointment_status IN (
    'PENDING_REPLY','CONFIRMED','CANCELLED','EXPIRED','SUPERSEDED')),
  replaces_appointment_id INTEGER REFERENCES appointments(id),
  cancel_reason TEXT,
  responded_at TEXT,
  reminded_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (claim_id,item_id) REFERENCES claims(id,item_id),
  UNIQUE (id,claim_id,item_id),
  CHECK (appointment_status <> 'CANCELLED' OR length(trim(coalesce(cancel_reason,''))) > 0)
);
CREATE INDEX IF NOT EXISTS idx_appointments_item ON appointments(item_id, appointment_status);
CREATE UNIQUE INDEX IF NOT EXISTS uk_appointments_item_pending ON appointments(item_id) WHERE appointment_status = 'PENDING_REPLY';
CREATE UNIQUE INDEX IF NOT EXISTS uk_appointments_item_confirmed ON appointments(item_id) WHERE appointment_status = 'CONFIRMED';
