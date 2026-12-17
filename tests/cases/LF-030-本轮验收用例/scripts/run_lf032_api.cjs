#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const ROOT = path.resolve(__dirname, '../../../..');
const EVIDENCE = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-032');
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
    note: note || 'LF032闭环预约',
  };
}
function hasApptLeak(obj) {
  if (!obj || typeof obj !== 'object') return false;
  const s = JSON.stringify(obj);
  return (
    Object.keys(obj).some((k) => /^(place|startAt|endAt|appointment)/i.test(k)) ||
    s.includes('图书馆一楼服务台旁') ||
    s.includes('LF032闭环预约')
  );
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

  const seed6 = {
    item: sql(dbPath, 'SELECT id, item_status FROM items WHERE id=6')[0],
    claims: sql(dbPath, 'SELECT id, user_id, claim_status FROM claims WHERE item_id=6'),
    handovers: sql(
      dbPath,
      'SELECT id, appointment_id, started_at, redeemed_at, voided_at FROM handovers WHERE item_id=6'
    ),
  };
  save('seed-item6.json', seed6);

  let itemId = null;
  let wangClaimId = null;
  let chenClaimId = null;
  let handoverId = null;
  let code = null;

  // ---------- Full loop: new item for AC1～AC5 / SEQ-02 ----------
  try {
    itemId = await makeReadyItem(
      base,
      li,
      {
        title: 'LF032闭环验收徽章',
        category: '生活用品',
        pickupPlace: '一教大厅',
        pickupDate: '2026-12-10',
        description: '圆形金属校徽徽章',
        hiddenFeature: '背面刻 LF032-LOOP',
      },
      9
    );
    await api(base, 'POST', '/admin/items/' + itemId + '/approve', {
      token: admin,
      body: {},
      expected: 0,
    });

    const self = await api(base, 'POST', '/items/' + itemId + '/claims', {
      token: li,
      body: { lostDate: '2026-12-08', lostPlace: '一教', description: '自我认领探测' },
    });
    const cWang = await api(base, 'POST', '/items/' + itemId + '/claims', {
      token: wang,
      body: {
        lostDate: '2026-12-08',
        lostPlace: '一教大厅',
        description: '圆形校徽，边缘有轻微磨损',
      },
      expected: 0,
    });
    const cChen = await api(base, 'POST', '/items/' + itemId + '/claims', {
      token: chen,
      body: {
        lostDate: '2026-12-09',
        lostPlace: '一教门口',
        description: '金属徽章，挂绳已丢失',
      },
      expected: 0,
    });
    wangClaimId = cWang.json.data.id;
    chenClaimId = cChen.json.data.id;

    await api(base, 'POST', '/claims/' + wangClaimId + '/approve', {
      token: li,
      body: {},
      expected: 0,
    });

    const itemAfter = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=?', [itemId])[0];
    const claimsAfter = sql(
      dbPath,
      'SELECT id, user_id, claim_status, end_reason FROM claims WHERE item_id=? ORDER BY id',
      [itemId]
    );
    const selected = claimsAfter.filter((c) => c.claim_status === 'SELECTED');
    const suspended = claimsAfter.filter((c) => c.claim_status === 'SUSPENDED');
    const has冒领 = suspended.some((c) => /冒领/.test(String(c.end_reason || '')));

    save('ac1-select.json', {
      itemId,
      self: self.json,
      cWang: cWang.json,
      cChen: cChen.json,
      itemAfter,
      claimsAfter,
    });

    const ac1ok =
      self.json.code === 30002 &&
      itemAfter.item_status === 'CLAIMING' &&
      selected.length === 1 &&
      selected[0].id === wangClaimId &&
      suspended.length >= 1 &&
      !has冒领;
    record(
      'V02-AC1',
      ac1ok ? 'PASS' : 'FAIL',
      'self=30002 item=' +
        itemAfter.item_status +
        ' selected=' +
        selected.length +
        ' suspended=' +
        suspended.length +
        ' has冒领=' +
        has冒领
    );
  } catch (e) {
    record('V02-AC1', 'FAIL', e.message, e.json);
  }

  // AC2 propose + accept; hall leak check
  try {
    if (!itemId) throw new Error('no itemId');
    const proposed = await api(base, 'POST', '/items/' + itemId + '/appointments', {
      token: li,
      body: slot(1, 14, 'LF032闭环预约'),
      expected: 0,
    });
    const aptId = proposed.json.data.id;
    const accepted = await api(base, 'POST', '/appointments/' + aptId + '/accept', {
      token: wang,
      body: {},
      expected: 0,
    });
    handoverId = accepted.json.data.handoverId;
    const item = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=?', [itemId])[0];
    const hall = await api(base, 'GET', '/items', { token: chen, expected: 0 });
    const list = Array.isArray(hall.json.data)
      ? hall.json.data
      : hall.json.data?.list || hall.json.data?.items || [];
    const pub = list.find((i) => i.id === itemId);
    const detail = await api(base, 'GET', '/items/' + itemId, { token: chen });
    const chenAppts = await api(base, 'GET', '/items/' + itemId + '/appointments', {
      token: chen,
    });
    const parties = await api(base, 'GET', '/items/' + itemId + '/appointments', {
      token: wang,
      expected: 0,
    });

    save('ac2-appointment.json', {
      proposed: proposed.json,
      accepted: accepted.json,
      item,
      pub,
      detail: detail.json,
      chenAppts: chenAppts.json,
      parties: parties.json,
    });

    const leak = hasApptLeak(pub) || hasApptLeak(detail.json.data);
    const ok =
      item.item_status === 'PENDING_HANDOVER' &&
      handoverId &&
      !leak &&
      chenAppts.json.code !== 0;
    record(
      'V02-AC2',
      ok ? 'PASS' : 'FAIL',
      'item=' +
        item.item_status +
        ' handoverId=' +
        handoverId +
        ' hallLeak=' +
        leak +
        ' chenAppts=' +
        chenAppts.json.code
    );
  } catch (e) {
    record('V02-AC2', 'FAIL', e.message, e.json);
  }

  // AC3: code only for publisher; admin cannot start
  try {
    if (!handoverId) throw new Error('no handoverId');
    const start = await api(base, 'POST', '/handovers/' + handoverId + '/start', {
      token: li,
      body: {},
      expected: 0,
    });
    code = start.json.data && start.json.data.code;
    const wangDetail = await api(base, 'GET', '/handovers/' + handoverId, {
      token: wang,
      expected: 0,
    });
    const liDetail = await api(base, 'GET', '/handovers/' + handoverId, {
      token: li,
      expected: 0,
    });
    const adminStart = await api(base, 'POST', '/handovers/' + handoverId + '/start', {
      token: admin,
      body: {},
    });
    const adminRedeem = await api(base, 'POST', '/handovers/redeem', {
      token: admin,
      headers: { 'Idempotency-Key': 'lf032-admin-redeem' },
      body: { handoverId, code: code || '000000', confirmedReceived: true },
    });

    save('ac3-code-visibility.json', {
      start: {
        code: start.json.data && start.json.data.code,
        hasCode: Boolean(code),
        codeLen: code && String(code).length,
      },
      wangDetail: wangDetail.json,
      liDetailNoCodeField: liDetail.json.data && liDetail.json.data.code,
      adminStart: adminStart.json,
      adminRedeem: adminRedeem.json,
    });

    const wangHasCode =
      wangDetail.json.data &&
      (wangDetail.json.data.code != null ||
        JSON.stringify(wangDetail.json).includes('"' + code + '"'));
    const ok =
      code &&
      /^[0-9]{6}$/.test(String(code)) &&
      !wangHasCode &&
      liDetail.json.data.code == null &&
      adminStart.json.code !== 0 &&
      adminRedeem.json.code !== 0;
    record(
      'V02-AC3',
      ok ? 'PASS' : 'FAIL',
      'publisherGotCode=' +
        Boolean(code) +
        ' wangSeesCode=' +
        wangHasCode +
        ' adminStart=' +
        adminStart.json.code +
        ' adminRedeem=' +
        adminRedeem.json.code
    );
  } catch (e) {
    record('V02-AC3', 'FAIL', e.message, e.json);
  }

  // AC4: confirmedReceived required (server rejects with CLAIM_RECEIVE_CONFIRM text)
  try {
    if (!handoverId || !code) throw new Error('missing handover/code');
    const noConfirm = await api(base, 'POST', '/handovers/redeem', {
      token: wang,
      headers: { 'Idempotency-Key': 'lf032-no-confirm' },
      body: { handoverId, code, confirmedReceived: false },
    });
    const missing = await api(base, 'POST', '/handovers/redeem', {
      token: wang,
      headers: { 'Idempotency-Key': 'lf032-missing-confirm' },
      body: { handoverId, code },
    });
    const confirmText = '确认表示你已实际收到物品，请勿提前操作。';
    save('ac4-confirm-required.json', {
      noConfirm: noConfirm.json,
      missing: missing.json,
      expectedText: confirmText,
    });
    const ok =
      noConfirm.json.code !== 0 &&
      missing.json.code !== 0 &&
      (String(noConfirm.json.message || '').includes(confirmText) ||
        String(missing.json.message || '').includes(confirmText) ||
        String(noConfirm.json.message || '').includes('实际收到') ||
        String(missing.json.message || '').includes('实际收到'));
    record(
      'V02-AC4',
      ok ? 'PASS' : 'FAIL',
      'noConfirm=' +
        noConfirm.json.code +
        ' missing=' +
        missing.json.code +
        ' msg=' +
        (noConfirm.json.message || missing.json.message)
    );
  } catch (e) {
    record('V02-AC4', 'FAIL', e.message, e.json);
  }

  // Wrong code + AC5 redeem + SEQ-02 idempotency / 30005
  try {
    if (!handoverId || !code) throw new Error('missing handover/code');
    const wrong = await api(base, 'POST', '/handovers/redeem', {
      token: wang,
      headers: { 'Idempotency-Key': 'lf032-wrong-code' },
      body: { handoverId, code: '000000', confirmedReceived: true },
    });

    const idemKey = 'lf032-redeem-' + handoverId + '-' + code;
    const first = await api(base, 'POST', '/handovers/redeem', {
      token: wang,
      headers: { 'Idempotency-Key': idemKey },
      body: { handoverId, code, confirmedReceived: true },
      expected: 0,
    });
    const replay = await api(base, 'POST', '/handovers/redeem', {
      token: wang,
      headers: { 'Idempotency-Key': idemKey },
      body: { handoverId, code, confirmedReceived: true },
      expected: 0,
    });
    const [c1, c2] = await Promise.all([
      api(base, 'POST', '/handovers/redeem', {
        token: wang,
        headers: { 'Idempotency-Key': idemKey },
        body: { handoverId, code, confirmedReceived: true },
      }),
      api(base, 'POST', '/handovers/redeem', {
        token: wang,
        headers: { 'Idempotency-Key': idemKey },
        body: { handoverId, code, confirmedReceived: true },
      }),
    ]);
    const newKey = await api(base, 'POST', '/handovers/redeem', {
      token: wang,
      headers: { 'Idempotency-Key': 'lf032-redeem-newkey-' + Date.now() },
      body: { handoverId, code, confirmedReceived: true },
    });

    const item = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=?', [itemId])[0];
    const claims = sql(
      dbPath,
      'SELECT id, claim_status, end_reason, completed_at FROM claims WHERE item_id=? ORDER BY id',
      [itemId]
    );
    const hos = sql(
      dbPath,
      'SELECT id, redeemed_at, redeemed_by, voided_at FROM handovers WHERE item_id=? ORDER BY id',
      [itemId]
    );
    const redeemed = hos.filter((h) => h.redeemed_at);
    const selected = claims.find((c) => c.id === wangClaimId);
    const endedSusp = claims.filter(
      (c) => c.claim_status === 'ENDED' && String(c.end_reason || '').includes('物品已归还')
    );

    save('ac5-seq02-redeem.json', {
      wrong: wrong.json,
      first: first.json,
      replay: replay.json,
      concurrent: { c1: c1.json, c2: c2.json },
      newKey: newKey.json,
      item,
      claims,
      hos,
    });

    const wrongOk = wrong.json.code !== 0 && wrong.json.code !== 30005;
    const completeOk =
      item.item_status === 'RETURNED' &&
      selected &&
      selected.claim_status === 'COMPLETED' &&
      selected.completed_at &&
      endedSusp.length >= 1 &&
      redeemed.length === 1;
    const idemOk =
      first.json.code === 0 &&
      replay.json.code === 0 &&
      c1.json.code === 0 &&
      c2.json.code === 0 &&
      newKey.json.code === 30005;

    record(
      'V02-AC5',
      completeOk && wrongOk ? 'PASS' : 'FAIL',
      'item=' +
        item.item_status +
        ' selected=' +
        (selected && selected.claim_status) +
        ' ended归还=' +
        endedSusp.length +
        ' redeemedRows=' +
        redeemed.length +
        ' wrongCode=' +
        wrong.json.code
    );
    record(
      'V02-SEQ02',
      idemOk ? 'PASS' : 'FAIL',
      'idem replay/concurrent ok; newKey=' + newKey.json.code + ' (expect 30005)'
    );
  } catch (e) {
    record('V02-AC5', 'FAIL', e.message, e.json);
    record('V02-SEQ02', 'FAIL', e.message, e.json);
  }

  // Seed shortcut sanity: item6/handover1 still PENDING_HANDOVER (unused by this run's redeem)
  try {
    const item6 = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=6')[0];
    const ho1 = sql(
      dbPath,
      'SELECT id, started_at, redeemed_at FROM handovers WHERE id=1'
    )[0];
    save('seed-handover1-untouched.json', { item6, ho1 });
    record(
      'V02-SEED6-INTACT',
      item6 && item6.item_status === 'PENDING_HANDOVER' && ho1 && !ho1.redeemed_at
        ? 'PASS'
        : 'FAIL',
      'seed item6/handover1 未被动核销 item6=' +
        (item6 && item6.item_status) +
        ' redeemed=' +
        Boolean(ho1 && ho1.redeemed_at)
    );
  } catch (e) {
    record('V02-SEED6-INTACT', 'FAIL', e.message);
  }

  fs.writeFileSync(
    path.join(EVIDENCE, 'loop-ids.json'),
    JSON.stringify({ itemId, wangClaimId, chenClaimId, handoverId, codeLen: code && String(code).length }, null, 2)
  );

  const summary = {
    task: 'LF-032-API',
    sutSha,
    base,
    dbPath,
    itemId,
    handoverId,
    results,
    counts: {
      PASS: results.filter((r) => r.status === 'PASS').length,
      FAIL: results.filter((r) => r.status === 'FAIL').length,
      BLOCKED: results.filter((r) => r.status === 'BLOCKED').length,
    },
  };
  save('api-summary.json', summary);
  fs.writeFileSync(path.join(RUNS, 'LF032-api-summary.json'), JSON.stringify(summary, null, 2));
  // expose ids for browser
  fs.writeFileSync(
    path.join(RUNS, 'LF032-loop-ids.json'),
    JSON.stringify({ itemId, handoverId }, null, 2)
  );
  console.log(JSON.stringify(summary.counts));
  if (summary.counts.FAIL) process.exitCode = 2;
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
