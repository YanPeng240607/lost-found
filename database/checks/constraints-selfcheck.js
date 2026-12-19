// LF-004 单独建库。负向用例必须命中特定约束，不能用任意 SQL 报错代表通过。
const assert = require('node:assert/strict');
const { sandbox, suite } = require('../../backend/scripts/checks');
const cleanup = sandbox('constraints');
const { seed } = require('../seed/seed');
const { getDb } = require('../../backend/src/db/database');
const { applySchema } = require('../../backend/src/db/migrate');
const { section, check, finish } = suite('LF-004 数据库约束自检记录', 'db:check', 'LF-004-数据库约束自检记录.md');

async function main() {
  const db = getDb();
  const scalar = (sql) => Object.values(db.prepare(sql).get())[0];
  const none = (sql) => db.prepare(sql).all().length === 0;
  function blocked(name, sql, expected) {
    db.exec('SAVEPOINT negative_case');
    try {
      assert.throws(() => db.exec(sql), expected, name);
      check(name, true);
    } finally {
      db.exec('ROLLBACK TO negative_case; RELEASE negative_case');
    }
  }

  section('初始化与演示数据');
  check('在空库完成建表、种子写入', await seed());
  check('按序重复执行增量迁移无冲突', applySchema().includes('014_create_lost_reports.sql') &&
    scalar('PRAGMA user_version') === 2);
  const total = scalar('SELECT count(*) FROM operation_logs');
  check('再次初始化不重复生成或重置记录', !(await seed()) && total > 0 &&
    total === scalar('SELECT count(*) FROM operation_logs'));
  check('样本包含学生、管理员、受限账号与 12 件物品',
    scalar('SELECT count(*) FROM users') === 7 && scalar("SELECT count(*) FROM users WHERE role='ADMIN'") === 1 &&
    scalar("SELECT count(*) FROM users WHERE account_status='LIMITED'") === 1 && scalar('SELECT count(*) FROM items') === 12);
  check('覆盖全部 8 种物品状态、8 种申请状态', scalar('SELECT count(DISTINCT item_status) FROM items') === 8 &&
    scalar('SELECT count(DISTINCT claim_status) FROM claims') === 8);
  check('外键强制开启，参照完整性检查无异常', scalar('PRAGMA foreign_keys') === 1 && none('PRAGMA foreign_key_check'));
  check('SQLite 完整性检查返回 ok', scalar('PRAGMA integrity_check') === 'ok');
  check('演示物品已归类，模糊地点保留原始文本',
    scalar('SELECT location_code FROM items WHERE id=1') === 'LIBRARY' &&
    scalar("SELECT location_code FROM items WHERE pickup_place='理科楼 204'") === 'OTHER' &&
    none('SELECT id FROM items WHERE location_code IS NULL'));
  check('演示订阅与匹配通知均已写入',
    scalar("SELECT count(*) FROM lost_reports WHERE status='ACTIVE'") === 2 &&
    scalar("SELECT count(*) FROM notifications WHERE notify_type='MATCH_FOUND' AND item_id=4") === 1);
  check('每件物品都有已确认且已关联的 JPEG 处理图',
    none(`SELECT i.id FROM items i WHERE mask_confirmed<>1 OR NOT EXISTS
      (SELECT 1 FROM item_images m WHERE m.item_id=i.id AND m.position=0 AND hex(substr(m.image,1,2))='FFD8')`));
  check('相同演示密码使用独立随机盐和摘要', scalar('SELECT count(DISTINCT password_salt) FROM users') === 7 &&
    scalar('SELECT count(DISTINCT password_hash) FROM users') === 7 &&
    none("SELECT id FROM users WHERE password_hash='Lf12345678'"));
  check('会话、交接、幂等表无明文凭证列', ['sessions','handovers','idempotency_keys'].every((table) =>
    db.prepare('PRAGMA table_info(' + table + ')').all().every(({ name }) => !['token','code','raw_code','key'].includes(name))));
  check('幂等键和请求只保存摘要', scalar('SELECT count(*) FROM idempotency_keys') > 0 &&
    none('SELECT id FROM idempotency_keys WHERE length(key_hash)<>64 OR length(request_hash)<>64'));

  section('基础约束');
  blocked('寻物订阅拒绝非法状态', "UPDATE lost_reports SET status='INVALID'", /CHECK constraint failed/);
  blocked('寻物订阅必须至少有类别或关键词', 'UPDATE lost_reports SET category=NULL, keywords=NULL', /CHECK constraint failed/);
  blocked('同一订阅与物品拒绝重复写入匹配去重记录',
    'INSERT INTO match_notifications SELECT * FROM match_notifications',
    /UNIQUE constraint failed: match_notifications.lost_report_id, match_notifications.item_id/);
  blocked('无效角色不能入库', "UPDATE users SET role='OWNER' WHERE id=2", /CHECK constraint failed/);
  blocked('重复学号不能注册', "UPDATE users SET username='2023123456' WHERE id=3", /UNIQUE constraint failed: users.username/);
  blocked('不允许不存在的发布者', 'UPDATE items SET publisher_id=999 WHERE id=3', /FOREIGN KEY constraint failed/);
  blocked('物品不能使用申请状态值', "UPDATE items SET item_status='SELECTED' WHERE id=3", /CHECK constraint failed/);
  blocked('申请不能使用物品状态值', "UPDATE claims SET claim_status='RETURNED' WHERE id=1", /CHECK constraint failed/);
  blocked('不允许取消处理图确认标志', 'UPDATE items SET mask_confirmed=0 WHERE id=3', /CHECK constraint failed/);
  blocked('退回须有原因', "UPDATE items SET send_back_reason='  ' WHERE id=2", /CHECK constraint failed/);
  blocked('关闭须有原因', 'UPDATE items SET close_reason=NULL WHERE id=9', /CHECK constraint failed/);
  blocked('待认领必须确认仍在保管', 'UPDATE items SET custody_confirmed=0 WHERE id=3', /CHECK constraint failed/);
  blocked('线下声明不能写入平台核销记录', 'UPDATE items SET publisher_declared_returned=1 WHERE id=8', /CHECK constraint failed/);
  blocked('不允许无原因的已拒绝申请', "UPDATE claims SET claim_status='REJECTED' WHERE id=1", /CHECK constraint failed/);
  blocked('不允许无原因的已结束申请', "UPDATE claims SET claim_status='ENDED' WHERE id=1", /CHECK constraint failed/);
  blocked('已完成必须有完成时间', "UPDATE claims SET claim_status='COMPLETED' WHERE id=1", /CHECK constraint failed/);
  blocked('交接异常必须有关联单号和原因', 'UPDATE reports SET abnormal_reason=NULL WHERE id=1', /CHECK constraint failed/);

  section('唯一性与防重');
  const insertClaim = `INSERT INTO claims(item_id,user_id,lost_date,lost_place,description,claim_status,created_at,updated_at)
    SELECT item_id,USER,lost_date,lost_place,description,claim_status,created_at,updated_at FROM claims WHERE id=1`;
  check('存在 uk_claims_item_user 唯一索引',
    scalar(`SELECT count(*) FROM pragma_index_list('claims') WHERE name='uk_claims_item_user' AND "unique"=1`) === 1);
  blocked('同一学生同一物品拒绝第二份申请', insertClaim.replace('USER','user_id'),
    /UNIQUE constraint failed: claims.item_id, claims.user_id/);
  blocked('数据库拒绝发布者自我认领', insertClaim.replace('USER','2'), /不能认领自己的物品/);
  blocked('同一物品拒绝第二条 SELECTED', "UPDATE claims SET claim_status='SELECTED' WHERE item_id=5 AND claim_status='SUSPENDED'",
    /UNIQUE constraint failed: claims.item_id/);
  const copyAppointment = `INSERT INTO appointments(item_id,claim_id,proposer_id,start_at,end_at,place,appointment_status,created_at,updated_at)
    SELECT item_id,claim_id,proposer_id,start_at,end_at,place,appointment_status,created_at,updated_at FROM appointments WHERE id=`;
  blocked('同一物品拒绝第二条待回复方案', copyAppointment + '1', /UNIQUE constraint failed: appointments.item_id/);
  blocked('同一物品拒绝第二条已生效预约', copyAppointment + '2', /UNIQUE constraint failed: appointments.item_id/);
  blocked('结束时间不能早于或等于开始时间', 'UPDATE appointments SET end_at=start_at WHERE id=1', /CHECK constraint failed/);
  blocked('预约不能指向其他物品的申请', 'UPDATE appointments SET claim_id=1 WHERE id=1', /FOREIGN KEY constraint failed/);
  blocked('交接单不得错配预约、申请和物品', 'UPDATE handovers SET claim_id=1 WHERE id=1', /FOREIGN KEY constraint failed/);
  blocked('同一预约不能重复生成交接单',
    `INSERT INTO handovers(item_id,claim_id,appointment_id,created_at,updated_at)
     SELECT item_id,claim_id,appointment_id,created_at,updated_at FROM handovers WHERE id=1`, /UNIQUE constraint failed: handovers/);
  blocked('已核销单拒绝再次写入', "UPDATE handovers SET redeemed_at='again' WHERE id=3", /核销记录不可重复写入/);
  blocked('已核销单不能被删除后重建', 'DELETE FROM handovers WHERE id=3', /已核销记录不可删除/);
  blocked('已核销单不能被 REPLACE 覆盖', 'INSERT OR REPLACE INTO handovers SELECT * FROM handovers WHERE id=3', /已核销记录不可替换/);
  const copyKey = `INSERT INTO idempotency_keys(user_id,key_hash,request_hash,handover_id,response_code,response_message,response_data,created_at)
    SELECT user_id,KEY_VALUE,request_hash,handover_id,RESULT,response_message,response_data,created_at FROM idempotency_keys LIMIT 1`;
  blocked('同一人不能写入第二份同键结果', copyKey.replace('KEY_VALUE','key_hash').replace('RESULT','30004'),
    /UNIQUE constraint failed: idempotency_keys.user_id, idempotency_keys.key_hash/);
  blocked('不同键也不能再写核销成功结果', copyKey.replace('KEY_VALUE',"'different'").replace('RESULT','0'),
    /UNIQUE constraint failed: idempotency_keys.handover_id/);

  section('追加记录与业务不变量');
  blocked('历史日志禁止修改', "UPDATE operation_logs SET reason='x' WHERE id=1", /operation_logs 只增不改/);
  blocked('历史日志禁止删除', 'DELETE FROM operation_logs WHERE id=1', /operation_logs 只增不改/);
  blocked('历史日志禁止覆盖写入', 'INSERT OR REPLACE INTO operation_logs SELECT * FROM operation_logs WHERE id=1', /operation_logs 只增不改/);
  check('选定人数与物品处理阶段一致', none(`SELECT i.id FROM items i WHERE
    (SELECT count(*) FROM claims WHERE item_id=i.id AND claim_status='SELECTED')
      <> (i.item_status IN ('CLAIMING','PENDING_HANDOVER'))`));
  check('已归还、已完成、交接双方及核销时间一一对应', scalar("SELECT count(*) FROM items WHERE item_status='RETURNED'") > 0 &&
    none(`SELECT i.id FROM items i WHERE (i.item_status='RETURNED') <>
      (SELECT count(*) FROM claims c JOIN handovers h ON h.claim_id=c.id WHERE c.item_id=i.id AND c.claim_status='COMPLETED'
        AND h.redeemed_by=c.user_id AND h.redeemed_at IS NOT NULL AND i.publisher_id<>c.user_id)`) &&
    none(`SELECT c.id FROM claims c JOIN items i ON i.id=c.item_id WHERE c.claim_status='COMPLETED' AND i.item_status<>'RETURNED'`));
  check('核销后其余暂挂均按物品已归还结束',
    scalar("SELECT count(*) FROM claims WHERE item_id=8 AND claim_status='ENDED' AND end_reason='物品已归还'") === 1 &&
    none("SELECT id FROM claims WHERE item_id=8 AND claim_status='SUSPENDED'"));
  check('发布者线下归还声明无平台核销记录', scalar('SELECT publisher_declared_returned FROM items WHERE id=9') === 1 &&
    none('SELECT id FROM handovers WHERE item_id=9 AND redeemed_at IS NOT NULL'));
  check('争议保留待交接，证据不足只异常关闭', none(`SELECT i.id FROM items i JOIN handovers h ON i.id=h.item_id
    WHERE h.disputed_at IS NOT NULL AND h.voided_at IS NULL AND i.item_status<>'PENDING_HANDOVER'`) &&
    scalar("SELECT count(*) FROM items WHERE id=10 AND item_status='CLOSED_ABNORMAL'") === 1);
  for (const [table, kind, field] of [['items','ITEM','item_status'], ['claims','CLAIM','claim_status'],
    ['appointments','APPOINTMENT','appointment_status']]) {
    check(table + ' 最新状态与追加记录相符', none(`SELECT r.id FROM ${table} r WHERE r.${field} IS NOT
      (SELECT to_status FROM operation_logs l WHERE l.entity_type='${kind}' AND l.entity_id=r.id AND l.to_status IS NOT NULL
       ORDER BY l.id DESC LIMIT 1)`));
  }
  finish();
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(cleanup);
