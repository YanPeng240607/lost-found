#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const ROOT = path.resolve(__dirname, '../../../..');
const EVIDENCE = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-034');
const RUNS = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/runs');
const PASSWORD = 'Lf12345678';
const results = [];
function record(ac, status, detail, extra) {
  results.push({ ac, status, detail, extra: extra || null });
  console.log('[' + status + '] ' + ac + ': ' + detail);
}
function save(name, obj) {
  fs.mkdirSync(EVIDENCE, { recursive: true });
  fs.writeFileSync(path.join(EVIDENCE, name), JSON.stringify(obj, null, 2));
}
async function api(base, method, p, opts = {}) {
  const headers = {};
  if (opts.token) headers.Authorization = 'Bearer ' + opts.token;
  let body = opts.body;
  if (body != null) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const res = await fetch(base + '/api/v1' + p, { method, headers, body });
  const json = await res.json();
  if (opts.expected != null && json.code !== opts.expected) {
    const err = new Error(method + ' ' + p + ' => ' + json.code + ' ' + json.message);
    err.json = json;
    throw err;
  }
  return { res, json };
}
async function login(base, account) {
  return (await api(base, 'POST', '/auth/login', {
    body: { account, password: PASSWORD },
    expected: 0,
  })).json.data.token;
}
function sql(dbPath, q, params = []) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    return db.prepare(q).all(...params);
  } finally {
    db.close();
  }
}
function backdate(dbPath, fn) {
  // Use app DB helper so WAL/key path matches the running server.
  const prev = process.env.LOSTFOUND_DB;
  process.env.LOSTFOUND_DB = dbPath;
  const { getDb, closeDb } = require(path.join(ROOT, 'backend/src/db/database'));
  const { addHoursIso } = require(path.join(ROOT, 'backend/src/utils/time'));
  try {
    const db = getDb();
    fn(db, addHoursIso);
  } finally {
    closeDb();
    if (prev == null) delete process.env.LOSTFOUND_DB;
    else process.env.LOSTFOUND_DB = prev;
  }
}
async function waitHealth(base) {
  for (let i = 0; i < 120; i++) {
    try {
      const h = await api(base, 'GET', '/health');
      if (h.json.code === 0 && h.json.data.status === 'up') return;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('health timeout');
}
function slot(dayOffset, hour, note) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h1 = String(hour).padStart(2, '0');
  const h2 = String(hour + 1).padStart(2, '0');
  return {
    place: '图书馆一楼服务台旁',
    startAt: y + '-' + m + '-' + day + 'T' + h1 + ':00:00+08:00',
    endAt: y + '-' + m + '-' + day + 'T' + h2 + ':00:00+08:00',
    note: note || 'LF034重约',
  };
}

async function main() {
  fs.mkdirSync(EVIDENCE, { recursive: true });
  fs.mkdirSync(RUNS, { recursive: true });
  const base = (process.env.LF030_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
  const dbPath = process.env.LOSTFOUND_DB;
  const sutSha = process.env.LF030_SUT_SHA || '';
  if (!dbPath) throw new Error('LOSTFOUND_DB required');
  await waitHealth(base);

  const li = await login(base, '2023123456');
  const wang = await login(base, '2023123457');
  const chen = await login(base, '2023123458');

  const seed6 = {
    item: sql(dbPath, 'SELECT id, item_status, custody_confirmed FROM items WHERE id=6')[0],
    apts: sql(
      dbPath,
      'SELECT id, appointment_status, start_at, end_at, reminded_at FROM appointments WHERE item_id=6 ORDER BY id'
    ),
    claims: sql(
      dbPath,
      'SELECT id, user_id, claim_status FROM claims WHERE item_id=6 ORDER BY id'
    ),
    handovers: sql(
      dbPath,
      'SELECT id, appointment_id, started_at, voided_at, disputed_at FROM handovers WHERE item_id=6'
    ),
  };
  const seed5 = {
    item: sql(dbPath, 'SELECT id, item_status FROM items WHERE id=5')[0],
    apts: sql(
      dbPath,
      'SELECT id, appointment_status, created_at, end_at FROM appointments WHERE item_id=5 ORDER BY id'
    ),
    claims: sql(
      dbPath,
      'SELECT id, user_id, claim_status FROM claims WHERE item_id=5 ORDER BY id'
    ),
  };
  const seed7 = {
    item: sql(dbPath, 'SELECT id, item_status, custody_confirmed FROM items WHERE id=7')[0],
    apts: sql(
      dbPath,
      'SELECT id, appointment_status FROM appointments WHERE item_id=7 ORDER BY id'
    ),
    claims: sql(
      dbPath,
      'SELECT id, user_id, claim_status FROM claims WHERE item_id=7 ORDER BY id'
    ),
    handovers: sql(
      dbPath,
      'SELECT id, started_at, voided_at, disputed_at FROM handovers WHERE item_id=7'
    ),
  };
  save('seed-items.json', { seed5, seed6, seed7 });

  // ---------- V04-AC2: PENDING_REPLY timeout only expires proposal ----------
  try {
    let pending5 = seed5.apts.find((a) => a.appointment_status === 'PENDING_REPLY');
    if (!pending5) throw new Error('item5 missing PENDING_REPLY');
    backdate(dbPath, (db, addHoursIso) => {
      // Only age created_at past APPOINTMENT_REPLY_HOURS; keep end_at>start_at constraint.
      db.prepare(
        'UPDATE appointments SET created_at=?, reminded_at=NULL, updated_at=? WHERE id=?'
      ).run(addHoursIso(-30), addHoursIso(0), pending5.id);
    });
    const listed = await api(base, 'GET', '/items/5/appointments', { token: li, expected: 0 });
    const afterApt = sql(
      dbPath,
      'SELECT id, appointment_status FROM appointments WHERE id=?',
      [pending5.id]
    )[0];
    const afterItem = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=5')[0];
    const afterClaims = sql(
      dbPath,
      'SELECT id, claim_status FROM claims WHERE item_id=5 ORDER BY id'
    );
    const selected = afterClaims.filter((c) => c.claim_status === 'SELECTED');
    const notices = await api(base, 'GET', '/notifications', { token: li });
    const noticeList = Array.isArray(notices.json.data)
      ? notices.json.data
      : notices.json.data?.list || notices.json.data?.items || [];
    const replyExpired = noticeList.some(
      (n) => n.type === 'REPLY_EXPIRED' || String(n.content || '').includes('超时')
    );
    save('ac2-pending-reply-expire.json', {
      listed: listed.json,
      afterApt,
      afterItem,
      afterClaims,
      noticesSample: noticeList.slice(0, 5),
      replyExpired,
    });
    const ok =
      afterApt.appointment_status === 'EXPIRED' &&
      afterItem.item_status !== 'RETURNED' &&
      afterItem.item_status !== 'AVAILABLE' &&
      selected.length >= 1;
    record(
      'V04-AC2',
      ok ? 'PASS' : 'FAIL',
      'PENDING_REPLY→EXPIRED; item=' +
        afterItem.item_status +
        ' selected=' +
        selected.length +
        ' apt=' +
        afterApt.appointment_status +
        ' replyNotice=' +
        replyExpired
    );

    // After expire, publisher can re-propose (still SELECTED / CLAIMING)
    const repropose = await api(base, 'POST', '/items/5/appointments', {
      token: li,
      body: slot(1, 14, 'LF034-AC2重约'),
    });
    save('ac2-repropose.json', { repropose: repropose.json });
    record(
      'V04-AC2-REPROPOSE',
      repropose.json.code === 0 ? 'PASS' : 'FAIL',
      '待回复超时后可重约 code=' + repropose.json.code
    );
  } catch (e) {
    record('V04-AC2', 'FAIL', e.message, e.json);
  }

  // ---------- V04-AC1: meeting overdue, not auto RETURNED; can repropose ----------
  try {
    const confirmed = seed6.apts.find((a) => a.appointment_status === 'CONFIRMED');
    if (!confirmed) throw new Error('item6 missing CONFIRMED');
    backdate(dbPath, (db, addHoursIso) => {
      db.prepare(
        'UPDATE appointments SET start_at=?, end_at=?, reminded_at=NULL, updated_at=? WHERE id=?'
      ).run(addHoursIso(-3), addHoursIso(-1), addHoursIso(0), confirmed.id);
    });
    const listed = await api(base, 'GET', '/items/6/appointments', { token: li, expected: 0 });
    const afterApt = sql(
      dbPath,
      'SELECT id, appointment_status, reminded_at FROM appointments WHERE id=?',
      [confirmed.id]
    )[0];
    const afterItem = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=6')[0];
    const afterClaims = sql(
      dbPath,
      'SELECT id, claim_status, completed_at FROM claims WHERE item_id=6 ORDER BY id'
    );
    const selected = afterClaims.find((c) => c.claim_status === 'SELECTED');
    const handover = sql(
      dbPath,
      'SELECT id, voided_at, started_at FROM handovers WHERE item_id=6 ORDER BY id DESC'
    );
    const noticesWang = await api(base, 'GET', '/notifications', { token: wang });
    const nList = Array.isArray(noticesWang.json.data)
      ? noticesWang.json.data
      : noticesWang.json.data?.list || [];
    const overdueNotice = nList.some(
      (n) => n.type === 'MEETING_OVERDUE' || String(n.content || '').includes('预约时间已过')
    );

    const repropose = await api(base, 'POST', '/items/6/appointments', {
      token: li,
      body: slot(1, 15, 'LF034-AC1到点后重约'),
    });

    save('ac1-meeting-overdue.json', {
      listed: listed.json,
      afterApt,
      afterItem,
      afterClaims,
      handover,
      overdueNotice,
      repropose: repropose.json,
    });

    const notReturned =
      afterItem.item_status !== 'RETURNED' &&
      (!selected || !selected.completed_at) &&
      selected &&
      selected.claim_status === 'SELECTED';
    const expiredOk = afterApt.appointment_status === 'EXPIRED';
    const reproposeOk = repropose.json.code === 0;
    record(
      'V04-AC1',
      notReturned && expiredOk && reproposeOk ? 'PASS' : 'FAIL',
      '到点未交接不自动归还; item=' +
        afterItem.item_status +
        ' apt=' +
        afterApt.appointment_status +
        ' repropose=' +
        repropose.json.code +
        ' overdueNotice=' +
        overdueNotice
    );
  } catch (e) {
    record('V04-AC1', 'FAIL', e.message, e.json);
  }

  // ---------- Cancel claim: without custody stays frozen; with custody restores ----------
  // Use item5: accept the AC2 re-proposal first so we have PENDING_HANDOVER, then cancel paths.
  try {
    const pending = sql(
      dbPath,
      "SELECT id FROM appointments WHERE item_id=5 AND appointment_status='PENDING_REPLY' ORDER BY id DESC LIMIT 1"
    )[0];
    if (!pending) throw new Error('item5 no PENDING_REPLY to accept for cancel path');
    await api(base, 'POST', '/appointments/' + pending.id + '/accept', {
      token: wang,
      body: {},
      expected: 0,
    });
    const claim = sql(
      dbPath,
      "SELECT id FROM claims WHERE item_id=5 AND claim_status='SELECTED' LIMIT 1"
    )[0];
    const before = sql(dbPath, 'SELECT id, item_status, custody_confirmed FROM items WHERE id=5')[0];
    const bad = await api(base, 'POST', '/claims/' + claim.id + '/cancel', {
      token: li,
      body: { reason: '对方未到场，取消本次认领' },
    });
    const mid = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=5')[0];
    const good = await api(base, 'POST', '/claims/' + claim.id + '/cancel', {
      token: li,
      body: {
        reason: '对方未到场，确认物品仍在发布者手中',
        custodyConfirmed: true,
      },
    });
    const after = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=5')[0];
    const claimAfter = sql(dbPath, 'SELECT id, claim_status, end_reason FROM claims WHERE id=?', [
      claim.id,
    ])[0];
    save('ac1-cancel-claim.json', {
      before,
      bad: bad.json,
      mid,
      good: good.json,
      after,
      claimAfter,
    });
    const badOk = bad.json.code === 30006 || bad.json.code !== 0;
    const midOk = mid.item_status !== 'AVAILABLE' && mid.item_status !== 'RETURNED';
    const goodOk =
      good.json.code === 0 &&
      after.item_status === 'AVAILABLE' &&
      claimAfter.claim_status === 'ENDED';
    record(
      'V04-AC1-CANCEL',
      badOk && midOk && goodOk ? 'PASS' : 'FAIL',
      '无保管确认不恢复待认领 code=' +
        bad.json.code +
        ' mid=' +
        mid.item_status +
        '; 确认后 code=' +
        good.json.code +
        ' item=' +
        after.item_status
    );
  } catch (e) {
    record('V04-AC1-CANCEL', 'FAIL', e.message, e.json);
  }

  // ---------- V04-AC3: disputed / custody uncertain must not auto AVAILABLE ----------
  try {
    const claim7 = seed7.claims.find((c) => c.claim_status === 'SELECTED');
    if (!claim7) throw new Error('item7 missing SELECTED claim');
    const cancelDisputed = await api(base, 'POST', '/claims/' + claim7.id + '/cancel', {
      token: li,
      body: { reason: '尝试在争议未决时恢复待认领', custodyConfirmed: true },
    });
    const itemAfter7 = sql(dbPath, 'SELECT id, item_status, custody_confirmed FROM items WHERE id=7')[0];

    // Also: start handover on item6's new pending (accept first), then cancel without custody
    let startedPath = null;
    const pending6 = sql(
      dbPath,
      "SELECT id FROM appointments WHERE item_id=6 AND appointment_status='PENDING_REPLY' ORDER BY id DESC LIMIT 1"
    )[0];
    if (pending6) {
      await api(base, 'POST', '/appointments/' + pending6.id + '/accept', {
        token: wang,
        body: {},
        expected: 0,
      });
      const ho = sql(
        dbPath,
        'SELECT id FROM handovers WHERE item_id=6 AND voided_at IS NULL ORDER BY id DESC LIMIT 1'
      )[0];
      const start = await api(base, 'POST', '/handovers/' + ho.id + '/start', {
        token: li,
        body: {},
      });
      const claim6 = sql(
        dbPath,
        "SELECT id FROM claims WHERE item_id=6 AND claim_status='SELECTED' LIMIT 1"
      )[0];
      const cancelStarted = await api(base, 'POST', '/claims/' + claim6.id + '/cancel', {
        token: li,
        body: { reason: '交接已开始但对方未确认，尝试取消' },
      });
      const item6mid = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=6')[0];
      startedPath = {
        start: start.json,
        cancelStarted: cancelStarted.json,
        item6mid,
      };
    }

    save('ac3-custody-uncertain.json', {
      seed7,
      cancelDisputed: cancelDisputed.json,
      itemAfter7,
      startedPath,
    });

    const disputedBlocked =
      cancelDisputed.json.code === 30006 || cancelDisputed.json.code !== 0;
    const item7Frozen =
      itemAfter7.item_status !== 'AVAILABLE' && itemAfter7.item_status !== 'RETURNED';
    const startedBlocked =
      !startedPath ||
      (startedPath.cancelStarted.code === 30006 || startedPath.cancelStarted.code !== 0);
    const item6Frozen =
      !startedPath ||
      (startedPath.item6mid.item_status !== 'AVAILABLE' &&
        startedPath.item6mid.item_status !== 'RETURNED');

    record(
      'V04-AC3',
      disputedBlocked && item7Frozen && startedBlocked && item6Frozen ? 'PASS' : 'FAIL',
      '争议/保管不清不得自动待认领; disputeCancel=' +
        cancelDisputed.json.code +
        ' item7=' +
        itemAfter7.item_status +
        ' startedCancel=' +
        (startedPath && startedPath.cancelStarted.code) +
        ' item6=' +
        (startedPath && startedPath.item6mid.item_status)
    );
  } catch (e) {
    record('V04-AC3', 'FAIL', e.message, e.json);
  }

  const summary = {
    task: 'LF-034-API',
    sutSha,
    base,
    dbPath,
    results,
    counts: {
      PASS: results.filter((r) => r.status === 'PASS').length,
      FAIL: results.filter((r) => r.status === 'FAIL').length,
      BLOCKED: results.filter((r) => r.status === 'BLOCKED').length,
    },
  };
  save('api-summary.json', summary);
  fs.writeFileSync(path.join(RUNS, 'LF034-api-summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary.counts));
  if (summary.counts.FAIL) process.exitCode = 2;
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
