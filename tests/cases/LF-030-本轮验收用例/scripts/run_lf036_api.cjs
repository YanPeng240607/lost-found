#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const ROOT = path.resolve(__dirname, '../../../..');
const EVIDENCE = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-036');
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
  const headers = Object.assign({}, opts.headers || {});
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
async function photo(i) {
  return (await require(path.join(ROOT, 'backend/scripts/seed-photos')).seedPhoto(i)).bytes;
}
async function makeReadyItem(base, token, fields, photoIndex) {
  const created = await api(base, 'POST', '/items', {
    token,
    expected: 0,
    body: Object.assign({ photoMaskConfirmed: true }, fields),
  });
  const id = created.json.data.id;
  const bytes = await photo(photoIndex);
  const fd = new FormData();
  fd.append('file', new Blob([bytes], { type: 'image/jpeg' }), 'photo-masked.jpg');
  fd.append('photoMaskConfirmed', 'true');
  const up = await api(base, 'POST', '/items/' + id + '/images', { token, formData: fd, expected: 0 });
  await api(base, 'PATCH', '/items/' + id, {
    token,
    body: { images: [up.json.data.url] },
    expected: 0,
  });
  return id;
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
    note: note || 'LF036',
  };
}
async function toPendingHandover(base, { li, wang, admin }, title) {
  const itemId = await makeReadyItem(
    base,
    li,
    {
      title,
      category: '生活用品',
      pickupPlace: '二教门口',
      pickupDate: '2026-12-11',
      description: 'LF036 交接异常验收用物',
      hiddenFeature: '内侧编号 LF036',
    },
    10
  );
  await api(base, 'POST', '/admin/items/' + itemId + '/approve', {
    token: admin,
    body: {},
    expected: 0,
  });
  const claim = await api(base, 'POST', '/items/' + itemId + '/claims', {
    token: wang,
    body: {
      lostDate: '2026-12-10',
      lostPlace: '二教',
      description: '与发布描述相符的寻找说明',
    },
    expected: 0,
  });
  await api(base, 'POST', '/claims/' + claim.json.data.id + '/approve', {
    token: li,
    body: {},
    expected: 0,
  });
  const apt = await api(base, 'POST', '/items/' + itemId + '/appointments', {
    token: li,
    body: slot(1, 16, 'LF036预约'),
    expected: 0,
  });
  const accepted = await api(base, 'POST', '/appointments/' + apt.json.data.id + '/accept', {
    token: wang,
    body: {},
    expected: 0,
  });
  return {
    itemId,
    claimId: claim.json.data.id,
    handoverId: accepted.json.data.handoverId,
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
  const admin = await login(base, 'admin');

  const seed = {
    item6: sql(dbPath, 'SELECT id, item_status FROM items WHERE id=6')[0],
    ho1: sql(
      dbPath,
      'SELECT id, item_id, started_at, redeemed_at, disputed_at, voided_at FROM handovers WHERE id=1'
    )[0],
    item7: sql(dbPath, 'SELECT id, item_status, custody_confirmed FROM items WHERE id=7')[0],
    ho2: sql(
      dbPath,
      'SELECT id, item_id, started_at, redeemed_at, disputed_at, voided_at FROM handovers WHERE id=2'
    )[0],
    item9: sql(
      dbPath,
      'SELECT id, item_status, close_reason, publisher_declared_returned FROM items WHERE id=9'
    )[0],
    item10: sql(dbPath, 'SELECT id, item_status, close_reason FROM items WHERE id=10')[0],
    reports: sql(
      dbPath,
      'SELECT id, report_type, item_id, handover_id, abnormal_reason, handled_at FROM reports ORDER BY id'
    ),
  };
  save('seed-snapshot.json', seed);

  // ---------- V06-AC2 then AC1 on seed handover 1 (item 6) ----------
  let codeB = null;
  let handoverId = 1;
  try {
    const start = await api(base, 'POST', '/handovers/1/start', {
      token: li,
      body: {},
      expected: 0,
    });
    const codeA = start.json.data.code;
    const regen = await api(base, 'POST', '/handovers/1/code', {
      token: li,
      body: {},
      expected: 0,
    });
    codeB = regen.json.data.code;
    const withOld = await api(base, 'POST', '/handovers/redeem', {
      token: wang,
      headers: { 'Idempotency-Key': 'lf036-old-code-a' },
      body: { handoverId: 1, code: String(codeA), confirmedReceived: true },
    });

    save('ac2-regen.json', {
      codeALen: String(codeA).length,
      codeBLen: String(codeB).length,
      codesDiffer: String(codeA) !== String(codeB),
      withOld: withOld.json,
    });

    const regenOk =
      codeA &&
      codeB &&
      String(codeA) !== String(codeB) &&
      withOld.json.code === 30004;
    record(
      'V06-AC2-REGEN',
      regenOk ? 'PASS' : 'FAIL',
      '旧码核销=' + withOld.json.code + ' codesDiffer=' + (String(codeA) !== String(codeB))
    );
  } catch (e) {
    record('V06-AC2-REGEN', 'FAIL', e.message, e.json);
  }

  try {
    if (!codeB) throw new Error('missing codeB');
    const beforeHos = sql(
      dbPath,
      'SELECT id, redeemed_at FROM handovers WHERE item_id=6'
    );
    const getBefore = await api(base, 'GET', '/handovers/1', { token: wang, expected: 0 });
    const idemKey = 'lf036-redeem-ho1-' + codeB;
    const first = await api(base, 'POST', '/handovers/redeem', {
      token: wang,
      headers: { 'Idempotency-Key': idemKey },
      body: { handoverId: 1, code: String(codeB), confirmedReceived: true },
      expected: 0,
    });
    const getAfter = await api(base, 'GET', '/handovers/1', { token: wang, expected: 0 });
    const replay = await api(base, 'POST', '/handovers/redeem', {
      token: wang,
      headers: { 'Idempotency-Key': idemKey },
      body: { handoverId: 1, code: String(codeB), confirmedReceived: true },
      expected: 0,
    });
    const [c1, c2] = await Promise.all([
      api(base, 'POST', '/handovers/redeem', {
        token: wang,
        headers: { 'Idempotency-Key': idemKey },
        body: { handoverId: 1, code: String(codeB), confirmedReceived: true },
      }),
      api(base, 'POST', '/handovers/redeem', {
        token: wang,
        headers: { 'Idempotency-Key': idemKey },
        body: { handoverId: 1, code: String(codeB), confirmedReceived: true },
      }),
    ]);
    const newKey = await api(base, 'POST', '/handovers/redeem', {
      token: wang,
      headers: { 'Idempotency-Key': 'lf036-redeem-ho1-new-' + Date.now() },
      body: { handoverId: 1, code: String(codeB), confirmedReceived: true },
    });
    const item6 = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=6')[0];
    const afterHos = sql(
      dbPath,
      'SELECT id, redeemed_at FROM handovers WHERE item_id=6'
    );
    const redeemedCount = afterHos.filter((h) => h.redeemed_at).length;

    save('ac1-ac2-redeem.json', {
      getBefore: getBefore.json,
      first: first.json,
      getAfter: getAfter.json,
      replay: replay.json,
      concurrent: { c1: c1.json, c2: c2.json },
      newKey: newKey.json,
      item6,
      beforeHos,
      afterHos,
    });

    const ac1ok =
      first.json.code === 0 &&
      replay.json.code === 0 &&
      c1.json.code === 0 &&
      c2.json.code === 0 &&
      redeemedCount === 1 &&
      item6.item_status === 'RETURNED';
    const ac2ok = newKey.json.code === 30005;
    record(
      'V06-AC1',
      ac1ok ? 'PASS' : 'FAIL',
      '同 key 幂等且仅一条核销; redeemedRows=' + redeemedCount + ' item=' + item6.item_status
    );
    record(
      'V06-AC2-AFTER-SUCCESS',
      ac2ok ? 'PASS' : 'FAIL',
      '成功后再核销 code=' + newKey.json.code + ' (expect 30005)'
    );
    record(
      'V06-SEQ02',
      ac1ok && ac2ok ? 'PASS' : 'FAIL',
      'SEQ-02 同 key 一致 / 换 key→30005'
    );
  } catch (e) {
    record('V06-AC1', 'FAIL', e.message, e.json);
    record('V06-AC2-AFTER-SUCCESS', 'FAIL', e.message, e.json);
    record('V06-SEQ02', 'FAIL', e.message, e.json);
  }

  // 30009 attempts exhausted on a fresh handover
  try {
    const fresh = await toPendingHandover(base, { li, wang, admin }, 'LF036次数用尽测物');
    const started = await api(base, 'POST', '/handovers/' + fresh.handoverId + '/start', {
      token: li,
      body: {},
      expected: 0,
    });
    const realCode = started.json.data.code;
    const attempts = [];
    for (let i = 0; i < 5; i++) {
      const r = await api(base, 'POST', '/handovers/redeem', {
        token: wang,
        headers: { 'Idempotency-Key': 'lf036-lock-' + fresh.handoverId + '-' + i },
        body: {
          handoverId: fresh.handoverId,
          code: '00000' + (i % 10),
          confirmedReceived: true,
        },
      });
      // ensure 6-digit wrong code
      attempts.push(r.json);
    }
    // fix: use proper 6-digit wrong codes
    // If first loop used invalid format, re-do properly on another item
    let lockCode = attempts[attempts.length - 1] && attempts[attempts.length - 1].code;
    let lockAttempts = attempts;
    if (lockCode !== 30009) {
      const fresh2 = await toPendingHandover(base, { li, wang, admin }, 'LF036次数用尽测物2');
      await api(base, 'POST', '/handovers/' + fresh2.handoverId + '/start', {
        token: li,
        body: {},
        expected: 0,
      });
      lockAttempts = [];
      for (let i = 0; i < 5; i++) {
        const wrong = '11111' + String(i);
        const r = await api(base, 'POST', '/handovers/redeem', {
          token: wang,
          headers: { 'Idempotency-Key': 'lf036-lock2-' + fresh2.handoverId + '-' + i },
          body: {
            handoverId: fresh2.handoverId,
            code: wrong.slice(0, 6),
            confirmedReceived: true,
          },
        });
        lockAttempts.push(r.json);
      }
      lockCode = lockAttempts[lockAttempts.length - 1].code;
      const regenAfterLock = await api(base, 'POST', '/handovers/' + fresh2.handoverId + '/code', {
        token: li,
        body: {},
      });
      save('ac2-30009.json', {
        firstPassAttempts: attempts,
        lockAttempts,
        regenAfterLock: regenAfterLock.json,
        itemId: fresh2.itemId,
        handoverId: fresh2.handoverId,
      });
      const ok = lockCode === 30009 && regenAfterLock.json.code === 0;
      record(
        'V06-AC2-30009',
        ok ? 'PASS' : 'FAIL',
        '次数用尽 code=' +
          lockCode +
          ' regen=' +
          regenAfterLock.json.code +
          ' (可重生成，不锁账号)'
      );
    } else {
      const regenAfterLock = await api(base, 'POST', '/handovers/' + fresh.handoverId + '/code', {
        token: li,
        body: {},
      });
      save('ac2-30009.json', {
        lockAttempts,
        regenAfterLock: regenAfterLock.json,
        realCodeLen: String(realCode).length,
      });
      record(
        'V06-AC2-30009',
        lockCode === 30009 && regenAfterLock.json.code === 0 ? 'PASS' : 'FAIL',
        '次数用尽 code=' + lockCode + ' regen=' + regenAfterLock.json.code
      );
    }
  } catch (e) {
    record('V06-AC2-30009', 'FAIL', e.message, e.json);
  }

  // ---------- V06-AC3 seed handover 2 / item 7 ----------
  try {
    const detail = await api(base, 'GET', '/handovers/2', { token: li, expected: 0 });
    const item7 = sql(dbPath, 'SELECT id, item_status, custody_confirmed FROM items WHERE id=7')[0];
    const ho2 = sql(
      dbPath,
      'SELECT id, disputed_at, redeemed_at, voided_at FROM handovers WHERE id=2'
    )[0];
    const claim7 = sql(
      dbPath,
      "SELECT id, claim_status FROM claims WHERE item_id=7 AND claim_status='SELECTED' LIMIT 1"
    )[0];
    const cancel = await api(base, 'POST', '/claims/' + claim7.id + '/cancel', {
      token: li,
      body: { reason: '争议未决时尝试取消认领', custodyConfirmed: true },
    });
    const itemAfter = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=7')[0];
    const audit = await api(base, 'GET', '/admin/items/7', { token: admin, expected: 0 });

    save('ac3-disputed.json', {
      detail: detail.json,
      item7,
      ho2,
      cancel: cancel.json,
      itemAfter,
      auditKeys: audit.json.data && Object.keys(audit.json.data),
      hasLogs: Boolean(audit.json.data && audit.json.data.logs && audit.json.data.logs.length),
      hasAppts: Boolean(
        audit.json.data && audit.json.data.appointments && audit.json.data.appointments.length
      ),
      hasReports: Boolean(
        audit.json.data && audit.json.data.reports && audit.json.data.reports.length
      ),
    });

    const ok =
      item7.item_status !== 'RETURNED' &&
      item7.item_status !== 'AVAILABLE' &&
      ho2 &&
      ho2.disputed_at &&
      !ho2.redeemed_at &&
      cancel.json.code === 30006 &&
      itemAfter.item_status !== 'AVAILABLE' &&
      itemAfter.item_status !== 'RETURNED' &&
      audit.json.data.logs &&
      audit.json.data.logs.length > 0 &&
      audit.json.data.appointments &&
      audit.json.data.appointments.length > 0;
    record(
      'V06-AC3',
      ok ? 'PASS' : 'FAIL',
      '争议冻结不伪造成功/不开放认领; item=' +
        itemAfter.item_status +
        ' cancel=' +
        cancel.json.code +
        ' logs=' +
        (audit.json.data.logs && audit.json.data.logs.length)
    );
  } catch (e) {
    record('V06-AC3', 'FAIL', e.message, e.json);
  }

  // ---------- V06-AC4 item 10 CLOSED_ABNORMAL; cannot force RETURNED; logs kept ----------
  try {
    const item10 = sql(dbPath, 'SELECT id, item_status, close_reason FROM items WHERE id=10')[0];
    const logsBefore = sql(
      dbPath,
      "SELECT id, action, to_status, reason FROM operation_logs WHERE entity_type='ITEM' AND entity_id=10 ORDER BY id"
    );
    const force = await api(base, 'POST', '/admin/items/10/correct', {
      token: admin,
      body: { reason: '试图改判为已归还', targetStatus: 'RETURNED' },
    });
    const itemAfterForce = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=10')[0];
    const logsAfter = sql(
      dbPath,
      "SELECT id, action, to_status, reason FROM operation_logs WHERE entity_type='ITEM' AND entity_id=10 ORDER BY id"
    );
    const audit = await api(base, 'GET', '/admin/items/10', { token: admin, expected: 0 });

    save('ac4-abnormal-close.json', {
      item10,
      force: force.json,
      itemAfterForce,
      logsBefore,
      logsAfter,
      audit: audit.json,
    });

    const ok =
      item10.item_status === 'CLOSED_ABNORMAL' &&
      itemAfterForce.item_status === 'CLOSED_ABNORMAL' &&
      itemAfterForce.item_status !== 'RETURNED' &&
      logsAfter.length >= logsBefore.length &&
      logsBefore.length > 0;
    record(
      'V06-AC4',
      ok ? 'PASS' : 'FAIL',
      '异常关闭保持 CLOSED_ABNORMAL 不能硬判归还; forceCode=' +
        force.json.code +
        ' status=' +
        itemAfterForce.item_status +
        ' logs=' +
        logsBefore.length +
        '→' +
        logsAfter.length
    );
  } catch (e) {
    record('V06-AC4', 'FAIL', e.message, e.json);
  }

  // Publisher close: 线下已归还（发布者声明） vs 平台核销
  try {
    const item9 = sql(
      dbPath,
      'SELECT id, item_status, close_reason, publisher_declared_returned FROM items WHERE id=9'
    )[0];
    // Also close a fresh AVAILABLE item with declaration
    const newId = await makeReadyItem(
      base,
      li,
      {
        title: 'LF036关闭声明测物',
        category: '生活用品',
        pickupPlace: '食堂',
        pickupDate: '2026-12-12',
        description: '用于发布者声明关闭',
        hiddenFeature: '底部贴纸 LF036-CLOSE',
      },
      11
    );
    await api(base, 'POST', '/admin/items/' + newId + '/approve', {
      token: admin,
      body: {},
      expected: 0,
    });
    const closed = await api(base, 'POST', '/items/' + newId + '/close', {
      token: li,
      body: { declaration: 'HANDED_TO_OWNER', reason: '已当面交还失主' },
      expected: 0,
    });
    const closedRow = sql(
      dbPath,
      'SELECT id, item_status, close_reason, publisher_declared_returned FROM items WHERE id=?',
      [newId]
    )[0];
    const redeemReason = sql(
      dbPath,
      "SELECT reason FROM operation_logs WHERE entity_type='ITEM' AND entity_id=6 AND action='REDEEM_SUCCESS' ORDER BY id DESC LIMIT 1"
    )[0];

    save('ac-publisher-close.json', {
      item9,
      closed: closed.json,
      closedRow,
      platformRedeemReason: redeemReason,
    });

    const ok =
      closedRow.item_status === 'CLOSED' &&
      String(closedRow.close_reason || '').includes('线下已归还（发布者声明）') &&
      Number(closedRow.publisher_declared_returned) === 1 &&
      item9 &&
      String(item9.close_reason || '').includes('线下已归还') &&
      redeemReason &&
      String(redeemReason.reason || '').includes('平台核销');
    record(
      'V06-PUBLISHER-CLOSE',
      ok ? 'PASS' : 'FAIL',
      '发布者声明关闭≠平台核销; close=' +
        closedRow.close_reason +
        ' declared=' +
        closedRow.publisher_declared_returned +
        ' redeemLog=' +
        (redeemReason && redeemReason.reason)
    );
  } catch (e) {
    record('V06-PUBLISHER-CLOSE', 'FAIL', e.message, e.json);
  }

  // Admin takedown / RESTRICT_ACCOUNT (A-004) on FAKE_PUBLISH seed report
  try {
    const fake = sql(
      dbPath,
      "SELECT id, item_id, report_type, handled_at, reporter_id FROM reports WHERE report_type='FAKE_PUBLISH' ORDER BY id LIMIT 1"
    )[0];
    if (!fake) throw new Error('no FAKE_PUBLISH report');
    const itemId = fake.item_id;
    const beforeUser = sql(
      dbPath,
      'SELECT id, account_status FROM users WHERE id=(SELECT publisher_id FROM items WHERE id=?)',
      [itemId]
    )[0];
    const handle = await api(base, 'POST', '/admin/reports/' + fake.id + '/handle', {
      token: admin,
      body: {
        action: 'RESTRICT_ACCOUNT',
        reason: '核实存在虚假发布，限制账号',
        targetUserId: beforeUser.id,
      },
    });
    const afterUser = sql(dbPath, 'SELECT id, account_status FROM users WHERE id=?', [
      beforeUser.id,
    ])[0];
    const takedown = await api(base, 'POST', '/admin/items/' + itemId + '/takedown', {
      token: admin,
      body: { reason: '虚假发布下架处理' },
    });
    const itemAfter = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=?', [itemId])[0];
    const restrictLog = sql(
      dbPath,
      "SELECT id, action, to_status, reason FROM operation_logs WHERE entity_type='USER' AND action='RESTRICT_ACCOUNT' ORDER BY id DESC LIMIT 3"
    );

    save('ac-admin-restrict-takedown.json', {
      fake,
      handle: handle.json,
      beforeUser,
      afterUser,
      takedown: takedown.json,
      itemAfter,
      restrictLog,
    });

    const ok =
      handle.json.code === 0 &&
      afterUser.account_status === 'LIMITED' &&
      (takedown.json.code === 0 || itemAfter.item_status === 'CLOSED') &&
      itemAfter.item_status !== 'RETURNED';
    record(
      'V06-A004',
      ok ? 'PASS' : 'FAIL',
      '管理员可限制账号+下架; handle=' +
        handle.json.code +
        ' user=' +
        afterUser.account_status +
        ' item=' +
        itemAfter.item_status
    );
  } catch (e) {
    record('V06-A004', 'FAIL', e.message, e.json);
  }

  const summary = {
    task: 'LF-036-API',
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
  fs.writeFileSync(path.join(RUNS, 'LF036-api-summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary.counts));
  if (summary.counts.FAIL) process.exitCode = 2;
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
