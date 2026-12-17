#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const ROOT = path.resolve(__dirname, '../../../..');
const EVIDENCE = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-033');
const RUNS = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/runs');
const REPORT_DIR = path.join(ROOT, 'tests/reports');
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
  if (opts.formData) body = opts.formData;
  else if (body != null) {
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
    note: note || 'LF033改约验收',
  };
}
function hasApptFields(obj) {
  if (!obj || typeof obj !== 'object') return false;
  const keys = Object.keys(obj);
  const leakKey = keys.some((k) =>
    /^(place|startAt|endAt|appointmentStatus|appointmentId)$/i.test(k) ||
    /appointment/i.test(k)
  );
  const leakVal = JSON.stringify(obj).includes('图书馆一楼服务台') ||
    JSON.stringify(obj).includes('LF033改约') ||
    JSON.stringify(obj).includes('请带上能证明归属的材料');
  return leakKey || leakVal;
}

async function main() {
  fs.mkdirSync(EVIDENCE, { recursive: true });
  fs.mkdirSync(RUNS, { recursive: true });
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const base = (process.env.LF030_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
  const dbPath = process.env.LOSTFOUND_DB;
  const sutSha = process.env.LF030_SUT_SHA || '';
  if (!dbPath) throw new Error('LOSTFOUND_DB required');
  await waitHealth(base);

  const li = await login(base, '2023123456');
  const wang = await login(base, '2023123457');
  const chen = await login(base, '2023123458');
  const admin = await login(base, 'admin');

  const item5 = sql(dbPath, 'SELECT id, item_status, publisher_id FROM items WHERE id=5')[0];
  let apts = sql(
    dbPath,
    'SELECT id, appointment_status, proposer_id, place, start_at, end_at, replaces_appointment_id FROM appointments WHERE item_id=5 ORDER BY id'
  );
  save('seed-item5.json', { item5, apts });

  // Ensure a live PENDING_REPLY on item 5
  let pending = apts.find((a) => a.appointment_status === 'PENDING_REPLY');
  if (!pending) {
    const body = slot(1, 14, 'LF033重约种子');
    const proposed = await api(base, 'POST', '/items/5/appointments', {
      token: li,
      body,
      expected: 0,
    });
    apts = sql(
      dbPath,
      'SELECT id, appointment_status, proposer_id, place, start_at, end_at, replaces_appointment_id FROM appointments WHERE item_id=5 ORDER BY id'
    );
    pending = apts.find((a) => a.appointment_status === 'PENDING_REPLY');
    save('repropose.json', { proposed: proposed.json, apts });
  }
  if (!pending) throw new Error('item5 missing PENDING_REPLY after ensure');
  const pendingId = pending.id;

  // V03-AC1 + SEQ-03: second pending propose rejected with 30007 (sequential + concurrent)
  try {
    const body = slot(1, 16, 'LF033重复提案');
    const seqDup = await api(base, 'POST', '/items/5/appointments', { token: li, body });
    const [c1, c2] = await Promise.all([
      api(base, 'POST', '/items/5/appointments', { token: li, body: slot(1, 17, '并发A') }),
      api(base, 'POST', '/items/5/appointments', { token: li, body: slot(1, 18, '并发B') }),
    ]);
    const after = sql(
      dbPath,
      "SELECT id, appointment_status FROM appointments WHERE item_id=5 AND appointment_status='PENDING_REPLY'"
    );
    save('ac1-seq03-dup-pending.json', {
      seqDup: seqDup.json,
      c1: c1.json,
      c2: c2.json,
      pendingCount: after.length,
      pendingIds: after.map((r) => r.id),
    });
    const ok =
      seqDup.json.code === 30007 &&
      c1.json.code === 30007 &&
      c2.json.code === 30007 &&
      after.length === 1;
    record(
      'V03-AC1',
      ok ? 'PASS' : 'FAIL',
      'seq=' +
        seqDup.json.code +
        ' concurrent=' +
        c1.json.code +
        '/' +
        c2.json.code +
        ' pendingCount=' +
        after.length
    );
    record(
      'V03-SEQ03',
      ok ? 'PASS' : 'FAIL',
      '后到/并发均 30007 且仅一份 PENDING_REPLY; count=' + after.length
    );
  } catch (e) {
    record('V03-AC1', 'FAIL', e.message, e.json);
    record('V03-SEQ03', 'FAIL', e.message, e.json);
  }

  // V03-AC2 path: counterparty reschedule of PENDING_REPLY, self-accept denied, then accept
  let newPendingId = null;
  let confirmedId = null;
  try {
    const rescheduleBody = slot(2, 15, 'LF033小王改约提案-图书馆东门');
    const resched = await api(base, 'POST', '/appointments/' + pendingId + '/reschedule', {
      token: wang,
      body: rescheduleBody,
    });
    const afterResched = sql(
      dbPath,
      'SELECT id, appointment_status, proposer_id, place, start_at, end_at, replaces_appointment_id FROM appointments WHERE item_id=5 ORDER BY id'
    );
    const newPending = afterResched.find((a) => a.appointment_status === 'PENDING_REPLY');
    const oldRow = afterResched.find((a) => a.id === pendingId);
    newPendingId = newPending && newPending.id;

    const selfAccept = await api(base, 'POST', '/appointments/' + newPendingId + '/accept', {
      token: wang,
      body: {},
    });

    // Admin cannot act as party
    const adminResched = await api(base, 'POST', '/appointments/' + newPendingId + '/reschedule', {
      token: admin,
      body: slot(2, 16, '管理员越权改约'),
    });
    const adminAccept = await api(base, 'POST', '/appointments/' + newPendingId + '/accept', {
      token: admin,
      body: {},
    });
    const adminPropose = await api(base, 'POST', '/items/5/appointments', {
      token: admin,
      body: slot(2, 17, '管理员越权提出'),
    });

    const accept = await api(base, 'POST', '/appointments/' + newPendingId + '/accept', {
      token: li,
      body: {},
      expected: 0,
    });
    const afterAccept = sql(
      dbPath,
      'SELECT id, appointment_status, place, start_at, end_at FROM appointments WHERE item_id=5 ORDER BY id'
    );
    const itemAfter = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=5')[0];
    const confirmed = afterAccept.find((a) => a.appointment_status === 'CONFIRMED');
    confirmedId = confirmed && confirmed.id;

    const bothListLi = await api(base, 'GET', '/items/5/appointments', { token: li, expected: 0 });
    const bothListWang = await api(base, 'GET', '/items/5/appointments', {
      token: wang,
      expected: 0,
    });
    const listLi = Array.isArray(bothListLi.json.data)
      ? bothListLi.json.data
      : bothListLi.json.data?.list || [];
    const listWang = Array.isArray(bothListWang.json.data)
      ? bothListWang.json.data
      : bothListWang.json.data?.list || [];
    const liSees = listLi.find((a) => a.id === newPendingId);
    const wangSees = listWang.find((a) => a.id === newPendingId);

    save('ac2-reschedule-accept.json', {
      resched: resched.json,
      afterResched,
      oldStatus: oldRow && oldRow.appointment_status,
      selfAccept: selfAccept.json,
      adminResched: adminResched.json,
      adminAccept: adminAccept.json,
      adminPropose: adminPropose.json,
      accept: accept.json,
      afterAccept,
      itemAfter,
      liSees,
      wangSees,
    });

    const reschedOk =
      resched.json.code === 0 &&
      newPending &&
      newPending.appointment_status === 'PENDING_REPLY' &&
      oldRow &&
      oldRow.appointment_status === 'SUPERSEDED';
    const selfOk = selfAccept.json.code !== 0;
    const adminOk =
      adminResched.json.code !== 0 &&
      adminAccept.json.code !== 0 &&
      adminPropose.json.code !== 0;
    const acceptOk =
      accept.json.code === 0 &&
      confirmed &&
      confirmed.place &&
      String(confirmed.place).includes('图书馆') &&
      itemAfter.item_status === 'PENDING_HANDOVER' &&
      liSees &&
      wangSees &&
      liSees.appointmentStatus === 'CONFIRMED' &&
      wangSees.appointmentStatus === 'CONFIRMED';

    record(
      'V03-AC2-RESCHEDULE-PENDING',
      reschedOk ? 'PASS' : 'FAIL',
      '改约后新方案 PENDING_REPLY、原方案 SUPERSEDED; resched=' +
        resched.json.code +
        ' old=' +
        (oldRow && oldRow.appointment_status) +
        ' newId=' +
        newPendingId
    );
    record(
      'V03-AC2-SELF-ACCEPT',
      selfOk ? 'PASS' : 'FAIL',
      '不能接受自己提出的方案 code=' + selfAccept.json.code + ' msg=' + selfAccept.json.message
    );
    record(
      'V03-AC2-ADMIN-DENY',
      adminOk ? 'PASS' : 'FAIL',
      '管理员不可代提/改/接受; codes=' +
        adminPropose.json.code +
        '/' +
        adminResched.json.code +
        '/' +
        adminAccept.json.code
    );
    record(
      'V03-AC2-ACCEPT',
      acceptOk ? 'PASS' : 'FAIL',
      '对方接受后新时间地点生效且双方可见; item=' +
        itemAfter.item_status +
        ' confirmedId=' +
        confirmedId
    );
  } catch (e) {
    record('V03-AC2', 'FAIL', e.message, e.json);
  }

  // Confirmed appointment: reschedule must not overwrite until accepted
  try {
    if (!confirmedId) throw new Error('no confirmed appointment to reschedule');
    const before = sql(
      dbPath,
      'SELECT id, appointment_status, place, start_at, end_at FROM appointments WHERE id=?',
      [confirmedId]
    )[0];
    const body = slot(3, 10, 'LF033已确认后再改约-西门快递柜');
    const resched = await api(base, 'POST', '/appointments/' + confirmedId + '/reschedule', {
      token: wang,
      body,
      expected: 0,
    });
    const mid = sql(
      dbPath,
      'SELECT id, appointment_status, place, start_at, end_at, replaces_appointment_id FROM appointments WHERE item_id=5 ORDER BY id'
    );
    const stillConfirmed = mid.find((a) => a.id === confirmedId);
    const pendingNew = mid.find(
      (a) => a.appointment_status === 'PENDING_REPLY' && a.replaces_appointment_id === confirmedId
    );
    const itemMid = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=5')[0];

    // Original confirmed must remain intact (place/time not silently overwritten)
    const intact =
      stillConfirmed &&
      stillConfirmed.appointment_status === 'CONFIRMED' &&
      stillConfirmed.place === before.place &&
      stillConfirmed.start_at === before.start_at &&
      stillConfirmed.end_at === before.end_at &&
      pendingNew &&
      pendingNew.appointment_status === 'PENDING_REPLY';

    const accept2 = await api(base, 'POST', '/appointments/' + pendingNew.id + '/accept', {
      token: li,
      body: {},
      expected: 0,
    });
    const after = sql(
      dbPath,
      'SELECT id, appointment_status, place, start_at, end_at FROM appointments WHERE item_id=5 ORDER BY id'
    );
    const oldAfter = after.find((a) => a.id === confirmedId);
    const newConfirmed = after.find((a) => a.id === pendingNew.id);
    const itemAfter = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=5')[0];
    const bothLi = await api(base, 'GET', '/items/5/appointments', { token: li, expected: 0 });
    const bothWang = await api(base, 'GET', '/items/5/appointments', { token: wang, expected: 0 });
    const listLi = Array.isArray(bothLi.json.data) ? bothLi.json.data : bothLi.json.data?.list || [];
    const listWang = Array.isArray(bothWang.json.data)
      ? bothWang.json.data
      : bothWang.json.data?.list || [];
    const liNew = listLi.find((a) => a.id === pendingNew.id);
    const wangNew = listWang.find((a) => a.id === pendingNew.id);

    save('ac2-confirmed-reschedule.json', {
      before,
      resched: resched.json,
      mid,
      intact,
      accept2: accept2.json,
      after,
      itemMid,
      itemAfter,
      liNew,
      wangNew,
    });

    const afterOk =
      oldAfter &&
      oldAfter.appointment_status === 'SUPERSEDED' &&
      newConfirmed &&
      newConfirmed.appointment_status === 'CONFIRMED' &&
      (String(newConfirmed.place).includes('图书馆') || String(newConfirmed.place).includes('西门')) && String((liNew && liNew.note) || '').includes('西门') &&
      itemAfter.item_status === 'PENDING_HANDOVER' &&
      liNew &&
      wangNew &&
      liNew.appointmentStatus === 'CONFIRMED' &&
      wangNew.appointmentStatus === 'CONFIRMED';

    record(
      'V03-AC2-CONFIRMED-INTACT',
      intact ? 'PASS' : 'FAIL',
      '已确认预约在对方接受前仍为 CONFIRMED 且时间地点未改写; pendingNew=' +
        (pendingNew && pendingNew.id)
    );
    record(
      'V03-AC2-CONFIRMED-ACCEPT',
      afterOk ? 'PASS' : 'FAIL',
      '接受改约后旧方案 SUPERSEDED、新方案 CONFIRMED 双方可见; item=' + itemAfter.item_status
    );
  } catch (e) {
    record('V03-AC2-CONFIRMED', 'FAIL', e.message, e.json);
  }

  // V03-AC3 hall / public detail must not expose appointment fields
  try {
    const hallGuest = await api(base, 'GET', '/items');
    const hallChen = await api(base, 'GET', '/items', { token: chen, expected: 0 });
    const detailGuest = await api(base, 'GET', '/items/5');
    const detailChen = await api(base, 'GET', '/items/5', { token: chen });
    const listGuest = Array.isArray(hallGuest.json.data)
      ? hallGuest.json.data
      : hallGuest.json.data?.list || hallGuest.json.data?.items || [];
    const listChen = Array.isArray(hallChen.json.data)
      ? hallChen.json.data
      : hallChen.json.data?.list || hallChen.json.data?.items || [];
    const itemGuest = listGuest.find((i) => i.id === 5) || null;
    const itemChen = listChen.find((i) => i.id === 5) || null;
    const leak =
      hasApptFields(itemGuest) ||
      hasApptFields(itemChen) ||
      hasApptFields(detailGuest.json.data) ||
      hasApptFields(detailChen.json.data) ||
      hasApptFields(detailGuest.json) ||
      hasApptFields(detailChen.json);

    // Unrelated student should not list appointments
    const chenAppts = await api(base, 'GET', '/items/5/appointments', { token: chen });

    save('ac3-hall-no-appt.json', {
      itemGuest,
      itemChen,
      detailGuest: detailGuest.json,
      detailChen: detailChen.json,
      chenAppts: chenAppts.json,
      leak,
    });
    const ok = !leak && chenAppts.json.code !== 0;
    record(
      'V03-AC3',
      ok ? 'PASS' : 'FAIL',
      '大厅/公开详情无预约字段; leak=' +
        leak +
        ' chenApptsCode=' +
        chenAppts.json.code
    );
  } catch (e) {
    record('V03-AC3', 'FAIL', e.message, e.json);
  }

  const summary = {
    task: 'LF-033-API',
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
  fs.writeFileSync(path.join(RUNS, 'LF033-api-summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary.counts));
  if (summary.counts.FAIL) process.exitCode = 2;
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
