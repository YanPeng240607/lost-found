-- 008 举报、复核与交接异常。管理员处理结论和物品是否归还分别记录。
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER NOT NULL REFERENCES users(id),
  item_id INTEGER NOT NULL REFERENCES items(id),
  claim_id INTEGER REFERENCES claims(id),
  handover_id INTEGER REFERENCES handovers(id),
  report_type TEXT NOT NULL CHECK (report_type IN (
    'HANDOVER_ABNORMAL','FAKE_PUBLISH','MALICIOUS_DELAY','CLAIM_APPEAL','POST_HANDOVER_APPEAL')),
  abnormal_reason TEXT CHECK (abnormal_reason IN ('NOT_MET','HANDED_NOT_CONFIRMED','SUSPECT_IMPERSONATION','OTHER')),
  description TEXT NOT NULL CHECK (length(trim(description)) > 0),
  handled_by INTEGER REFERENCES users(id),
  handled_at TEXT,
  handle_action TEXT CHECK (handle_action IN (
    'FREEZE_HANDOVER','UNFREEZE_HANDOVER','MARK_DISPUTED','CORRECT_RESULT','RESTRICT_ACCOUNT')),
  handle_reason TEXT,
  restricted_user_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (report_type <> 'HANDOVER_ABNORMAL' OR (handover_id IS NOT NULL AND abnormal_reason IS NOT NULL)),
  CHECK (report_type <> 'CLAIM_APPEAL' OR claim_id IS NOT NULL),
  CHECK (report_type <> 'POST_HANDOVER_APPEAL' OR handover_id IS NOT NULL),
  CHECK (handled_at IS NULL OR (handled_by IS NOT NULL AND handle_action IS NOT NULL AND length(trim(coalesce(handle_reason,''))) > 0))
);
CREATE INDEX IF NOT EXISTS idx_reports_item ON reports(item_id, handled_at);
CREATE INDEX IF NOT EXISTS idx_reports_handled ON reports(handled_at, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS uk_reports_pending ON reports(reporter_id,item_id,report_type) WHERE handled_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uk_reports_abnormal ON reports(handover_id) WHERE report_type='HANDOVER_ABNORMAL' AND handled_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uk_reports_appeal ON reports(claim_id) WHERE report_type='CLAIM_APPEAL';
