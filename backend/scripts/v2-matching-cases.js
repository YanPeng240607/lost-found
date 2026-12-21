const assert = require('node:assert/strict');
const { cases } = require('../../tests/cases/LF-077-智能匹配规则测试集/cases.json');
const { transaction } = require('../src/db/database');
const { one, all, run } = require('../src/utils/sql');
const itemRepo = require('../src/repos/items.repo');
const reportRepo = require('../src/repos/lost-reports.repo');
const reports = require('../src/services/lost-reports.service');
const { approveItem } = require('../src/services/admin.service');
const { scoreMatch } = require('../src/services/matching.service');
const { nowIso } = require('../src/utils/time');
const { LOST_REPORT_ACTIVE_LIMIT_PER_USER } = require('../src/config/app.config');

function runCase({ users, reports: subscriptions, items, events, expected }) {
  run("UPDATE lost_reports SET status='CLOSED'");
  const now = nowIso();
  const admin = one("SELECT id FROM users WHERE role='ADMIN'");
  const owners = new Map(Object.entries(users).map(([name, user]) => [name,
    one('SELECT id FROM users WHERE username=?', user.account).id]));
  const reportIds = new Map();
  const itemIds = new Map();
  const scores = [];
  function addReport({ id, userId, ...fields }, persisted) {
    const actor = { id: owners.get(userId) };
    const { status, ...form } = fields;
    return persisted ? reportRepo.insert({ ...form, status, userId: actor.id, createdAt: now, updatedAt: now })
      : reports.create(actor, form).id;
  }
  for (const report of subscriptions) reportIds.set(report.id, addReport(report, true));
  for (const { id, publisherId, hiddenFeature, ...fields } of items) {
    const itemId = itemRepo.insert({ ...fields, publisherId: owners.get(publisherId), hiddenFeature: hiddenFeature ?? '核验内容',
      maskConfirmed: 1, submittedAt: now, createdAt: now, updatedAt: now });
    itemIds.set(id, itemId);
    run(`INSERT INTO item_images(item_id,path,content_hash,image,created_at,position)
      SELECT ?,?,content_hash,image,?,0 FROM item_images WHERE item_id=1 AND position=0`,
    itemId, `/uploads/items/${itemId}_fixture.jpg`, now);
  }

  for (const event of events) {
    const itemId = itemIds.get(event.itemId);
    const reportId = reportIds.get(event.reportId);
    const isLimited = expected.evaluations.some((entry) => entry.result === 'REJECTED_LIMIT' &&
      entry.event === event.type && entry.reportId === (event.reportId ?? event.report?.id));
    switch (event.type) {
      case 'AUDIT_APPROVE': {
        const item = itemRepo.findById(itemId);
        if (item.itemStatus === 'PENDING_AUDIT') {
          for (const [name, id] of reportIds) {
            const report = reportRepo.findById(id);
            const user = one('SELECT account_status FROM users WHERE id=?', report.userId);
            if (report.status !== 'ACTIVE' || report.userId === item.publisherId || user.accountStatus !== 'ACTIVE') continue;
            scores.push({ itemId: event.itemId, reportId: name, ...scoreMatch(report, item) });
          }
        }
        approveItem(admin, itemId);
        break;
      }
      case 'SET_ITEM_STATUS':
        itemRepo.update(itemId, { itemStatus: event.status, sendBackReason: '回归样本', closeReason: '回归样本' });
        break;
      case 'EDIT_ITEM':
        itemRepo.update(itemId, event.changes);
        break;
      case 'CREATE_REPORT':
        if (isLimited) {
          assert.throws(() => addReport(event.report, false), { code: 10001 });
        } else {
          reportIds.set(event.report.id, addReport(event.report, false));
        }
        break;
      case 'REOPEN_REPORT': {
        const actor = { id: reportRepo.findById(reportId).userId };
        const active = reportRepo.countActive(actor.id);
        // 同一条订阅可能在释放名额之前和之后分别重开。
        if (isLimited && active >= LOST_REPORT_ACTIVE_LIMIT_PER_USER) {
          assert.throws(() => reports.reopen(actor, reportId), { code: 10001 });
        } else {
          assert.equal(reports.reopen(actor, reportId).status, 'ACTIVE');
        }
        break;
      }
      case 'EDIT_REPORT':
        reports.edit({ id: reportRepo.findById(reportId).userId }, reportId, event.changes);
        break;
      case 'CLOSE_REPORT':
        reports.close({ id: reportRepo.findById(reportId).userId }, reportId);
        break;
      default:
        throw new Error('未知测试事件 ' + event.type);
    }
  }
  assert.deepEqual(scores, expected.evaluations.filter(({ total }) => total !== undefined)
    .map(({ itemId, reportId, category, location, keyword, date, total }) =>
      ({ itemId, reportId, category, location, keyword, date, total })));

  const placeholders = [...itemIds.values()].map(() => '?').join(',');
  const notices = items.length ? all(`SELECT user_id,item_id,notify_type FROM notifications
    WHERE notify_type='MATCH_FOUND' AND item_id IN (${placeholders}) ORDER BY id`, ...itemIds.values()) : [];
  const distinct = items.length ? all(`SELECT lost_report_id,item_id FROM match_notifications
    WHERE item_id IN (${placeholders}) ORDER BY rowid`, ...itemIds.values()) : [];
  assert.equal(notices.length, expected.notificationCount);
  assert.deepEqual(notices, expected.notifications.map(({ userId, itemId, notifyType }) =>
    ({ userId: owners.get(userId), itemId: itemIds.get(itemId), notifyType })));
  assert.deepEqual(distinct, expected.notifications.map(({ reportId, itemId }) =>
    ({ lostReportId: reportIds.get(reportId), itemId: itemIds.get(itemId) })));
}

function checkMatchingCases(check) {
  const rollback = Symbol('复原用例数据');
  for (const fixture of cases) {
    assert.throws(() => transaction(() => {
      runCase(fixture);
      throw rollback;
    }), (error) => {
      if (error !== rollback) throw error;
      return true;
    }, fixture.id);
    check(fixture.id + ' ' + fixture.title, true);
  }
}

module.exports = { checkMatchingCases };
