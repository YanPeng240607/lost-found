#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const ROOT = path.resolve(__dirname, '../../../..');
const CASE = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例');
const EVIDENCE = path.join(CASE, 'review/evidence/LF-038');
const RUNS = path.join(CASE, 'runs');
const PRODUCT_SUT = '8a5874b1a7a1450cdd34a0dd7336df19d3ef2e0c';
const PHOTO_MASK = '已检查并涂抹照片中的姓名、学号和电话';
const CLAIM_CONFIRM = '确认表示你已实际收到物品，请勿提前操作。';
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
  if (body != null) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const res = await fetch(base + '/api/v1' + p, { method, headers, body });
  const json = await res.json();
  return { res, json };
}
async function login(base, account) {
  return (await api(base, 'POST', '/auth/login', {
    body: { account, password: 'Lf12345678' },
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

const REPORT_BIND = {
  'V01-AC1': { task: 'LF-031', report: 'tests/reports/LF-031-V01发布审核与图片涂抹脱敏验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-031', commit: '0be4c6d89bf6d266782f95bb2acabb856535d888' },
  'V01-AC2': { task: 'LF-031', report: 'tests/reports/LF-031-V01发布审核与图片涂抹脱敏验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-031', commit: '0be4c6d89bf6d266782f95bb2acabb856535d888' },
  'V01-AC3': { task: 'LF-031', report: 'tests/reports/LF-031-V01发布审核与图片涂抹脱敏验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-031', commit: '0be4c6d89bf6d266782f95bb2acabb856535d888' },
  'V01-AC4': { task: 'LF-031', report: 'tests/reports/LF-031-V01发布审核与图片涂抹脱敏验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-031', commit: '0be4c6d89bf6d266782f95bb2acabb856535d888' },
  'V01-AC5': { task: 'LF-031', report: 'tests/reports/LF-031-V01发布审核与图片涂抹脱敏验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-031', commit: '0be4c6d89bf6d266782f95bb2acabb856535d888' },
  'V01-AC6': { task: 'LF-031', report: 'tests/reports/LF-031-V01发布审核与图片涂抹脱敏验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-031', commit: '0be4c6d89bf6d266782f95bb2acabb856535d888' },
  'V02-AC1': { task: 'LF-032', report: 'tests/reports/LF-032-V02正常归还闭环验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-032', commit: '2d6a7e2146091d1ed27379ed57826c0049530987' },
  'V02-AC2': { task: 'LF-032', report: 'tests/reports/LF-032-V02正常归还闭环验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-032', commit: '2d6a7e2146091d1ed27379ed57826c0049530987' },
  'V02-AC3': { task: 'LF-032', report: 'tests/reports/LF-032-V02正常归还闭环验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-032', commit: '2d6a7e2146091d1ed27379ed57826c0049530987' },
  'V02-AC4': { task: 'LF-032', report: 'tests/reports/LF-032-V02正常归还闭环验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-032', commit: '2d6a7e2146091d1ed27379ed57826c0049530987' },
  'V02-AC5': { task: 'LF-032', report: 'tests/reports/LF-032-V02正常归还闭环验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-032', commit: '2d6a7e2146091d1ed27379ed57826c0049530987' },
  'V03-AC1': { task: 'LF-033', report: 'tests/reports/LF-033-V03对方改约验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-033', commit: '570f7d8574392489f2a6d86569cc751f0ed49cad' },
  'V03-AC2': { task: 'LF-033', report: 'tests/reports/LF-033-V03对方改约验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-033', commit: '570f7d8574392489f2a6d86569cc751f0ed49cad' },
  'V03-AC3': { task: 'LF-033', report: 'tests/reports/LF-033-V03对方改约验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-033', commit: '570f7d8574392489f2a6d86569cc751f0ed49cad' },
  'V04-AC1': { task: 'LF-034', report: 'tests/reports/LF-034-V04到点未交接验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-034', commit: '869197690ed87d02cf5a921a54325f29086a8cc6' },
  'V04-AC2': { task: 'LF-034', report: 'tests/reports/LF-034-V04到点未交接验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-034', commit: '869197690ed87d02cf5a921a54325f29086a8cc6' },
  'V04-AC3': { task: 'LF-034', report: 'tests/reports/LF-034-V04到点未交接验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-034', commit: '869197690ed87d02cf5a921a54325f29086a8cc6' },
  'V05-AC1': { task: 'LF-035', report: 'tests/reports/LF-035-V05多人争领验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-035', commit: '7efb84e464a6ec542f6c64e0a3c35ddb8ee671bb' },
  'V05-AC2': { task: 'LF-035', report: 'tests/reports/LF-035-V05多人争领验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-035', commit: '7efb84e464a6ec542f6c64e0a3c35ddb8ee671bb' },
  'V05-AC3': { task: 'LF-035', report: 'tests/reports/LF-035-V05多人争领验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-035', commit: '7efb84e464a6ec542f6c64e0a3c35ddb8ee671bb' },
  'V05-AC4': { task: 'LF-035', report: 'tests/reports/LF-035-V05多人争领验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-035', commit: '7efb84e464a6ec542f6c64e0a3c35ddb8ee671bb' },
  'V05-AC5': { task: 'LF-035', report: 'tests/reports/LF-035-V05多人争领验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-035', commit: '7efb84e464a6ec542f6c64e0a3c35ddb8ee671bb' },
  'V06-AC1': { task: 'LF-036', report: 'tests/reports/LF-036-V06已交物但确认失败验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-036', commit: '8bf6cf204d02f9c128cdd136b59df8de23f18950' },
  'V06-AC2': { task: 'LF-036', report: 'tests/reports/LF-036-V06已交物但确认失败验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-036', commit: '8bf6cf204d02f9c128cdd136b59df8de23f18950' },
  'V06-AC3': { task: 'LF-036', report: 'tests/reports/LF-036-V06已交物但确认失败验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-036', commit: '8bf6cf204d02f9c128cdd136b59df8de23f18950' },
  'V06-AC4': { task: 'LF-036', report: 'tests/reports/LF-036-V06已交物但确认失败验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-036', commit: '8bf6cf204d02f9c128cdd136b59df8de23f18950' },
  'NFR-AC1': { task: 'LF-037', report: 'tests/reports/LF-037-非功能专项验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-037', commit: '43d1478276beacde20edbc972efe58a603250d1a' },
  'NFR-AC2': { task: 'LF-037', report: 'tests/reports/LF-037-非功能专项验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-037', commit: '43d1478276beacde20edbc972efe58a603250d1a' },
  'NFR-AC3': { task: 'LF-037', report: 'tests/reports/LF-037-非功能专项验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-037', commit: '43d1478276beacde20edbc972efe58a603250d1a' },
  'NFR-AC4': { task: 'LF-037', report: 'tests/reports/LF-037-非功能专项验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-037', commit: '43d1478276beacde20edbc972efe58a603250d1a' },
  'NFR-AC5': { task: 'LF-037', report: 'tests/reports/LF-037-非功能专项验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-037', commit: '43d1478276beacde20edbc972efe58a603250d1a' },
  'NFR-AC6': { task: 'LF-037', report: 'tests/reports/LF-037-非功能专项验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-037', commit: '43d1478276beacde20edbc972efe58a603250d1a' },
  'NFR-AC7': { task: 'LF-037', report: 'tests/reports/LF-037-非功能专项验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-037', commit: '43d1478276beacde20edbc972efe58a603250d1a' },
  'NFR-AC8': { task: 'LF-037', report: 'tests/reports/LF-037-非功能专项验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-037', commit: '43d1478276beacde20edbc972efe58a603250d1a' },
  'NFR-AC9': { task: 'LF-037', report: 'tests/reports/LF-037-非功能专项验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-037', commit: '43d1478276beacde20edbc972efe58a603250d1a' },
  'NFR-AC10': { task: 'LF-037', report: 'tests/reports/LF-037-非功能专项验收.md', evidence: 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-037', commit: '43d1478276beacde20edbc972efe58a603250d1a' },
};

async function main() {
  fs.mkdirSync(EVIDENCE, { recursive: true });
  fs.mkdirSync(RUNS, { recursive: true });
  const base = (process.env.LF030_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
  const dbPath = process.env.LOSTFOUND_DB;
  if (!dbPath) throw new Error('LOSTFOUND_DB required');
  await waitHealth(base);

  // Smoke
  const health = await api(base, 'GET', '/health');
  const li = await login(base, '2023123456');
  const wang = await login(base, '2023123457');
  const chen = await login(base, '2023123458');
  const admin = await login(base, 'admin');
  const hall = await api(base, 'GET', '/items');
  const hallList = Array.isArray(hall.json.data)
    ? hall.json.data
    : hall.json.data?.list || hall.json.data?.items || [];
  save('smoke.json', {
    health: health.json,
    hallCount: hallList.length,
    logins: { li: Boolean(li), wang: Boolean(wang), chen: Boolean(chen), admin: Boolean(admin) },
  });
  record(
    'LF038-SMOKE',
    health.json.data && health.json.data.status === 'up' && hallList.length > 0 && li && admin
      ? 'PASS'
      : 'FAIL',
    'health=' +
      (health.json.data && health.json.data.status) +
      ' hall=' +
      hallList.length +
      ' logins=ok'
  );

  // Key regression: SEQ-04 + privacy + selected unique + fixed copy + no auto return states
  const self = await api(base, 'POST', '/items/3/claims', {
    token: li,
    body: { lostDate: '2026-12-01', lostPlace: '图书馆', description: '自领' },
  });
  const studentAdmin = await api(base, 'GET', '/admin/items', { token: wang });
  const adminStart = await api(base, 'POST', '/handovers/1/start', { token: admin, body: {} });
  const chenRedeem = await api(base, 'POST', '/handovers/redeem', {
    token: chen,
    headers: { 'Idempotency-Key': 'lf038-chen' },
    body: { handoverId: 1, code: '123456', confirmedReceived: true },
  });
  const guest = await api(base, 'GET', '/items/3');
  const leak = guest.json.data && guest.json.data.hiddenFeature;
  const multiSel = sql(
    dbPath,
    "SELECT item_id, count(*) c FROM claims WHERE claim_status='SELECTED' GROUP BY item_id HAVING c>1"
  );
  const item7 = sql(dbPath, 'SELECT item_status FROM items WHERE id=7')[0];
  const be = fs.readFileSync(path.join(ROOT, 'backend/src/constants/messages.js'), 'utf8');
  const copyOk = be.includes(PHOTO_MASK) && be.includes(CLAIM_CONFIRM);
  const noConfirm = await api(base, 'POST', '/handovers/redeem', {
    token: wang,
    headers: { 'Idempotency-Key': 'lf038-noconfirm' },
    body: { handoverId: 1, code: '123456', confirmedReceived: false },
  });

  save('key-regression.json', {
    self: self.json.code,
    studentAdmin: studentAdmin.json.code,
    adminStart: adminStart.json.code,
    chenRedeem: chenRedeem.json.code,
    leak: Boolean(leak),
    multiSel,
    item7: item7 && item7.item_status,
    copyOk,
    noConfirmMsg: noConfirm.json.message,
  });

  const regOk =
    self.json.code === 30002 &&
    studentAdmin.json.code === 20002 &&
    adminStart.json.code === 20002 &&
    chenRedeem.json.code !== 0 &&
    !leak &&
    multiSel.length === 0 &&
    item7.item_status !== 'RETURNED' &&
    item7.item_status !== 'AVAILABLE' &&
    copyOk &&
    String(noConfirm.json.message || '').includes('确认表示你已实际收到物品');
  record(
    'LF038-KEY-REGRESSION',
    regOk ? 'PASS' : 'FAIL',
    'SEQ04+隐私+选定唯一+固定原文+争议非归还'
  );

  // Evidence integrity for all 36 ACs
  const acs = JSON.parse(fs.readFileSync(path.join(CASE, 'acs.json'), 'utf8'));
  const matrix = [];
  let missing = 0;
  for (const item of acs.items) {
    const bind = REPORT_BIND[item.ac_id];
    const reportOk = bind && fs.existsSync(path.join(ROOT, bind.report));
    const evOk = bind && fs.existsSync(path.join(ROOT, bind.evidence));
    const status = reportOk && evOk ? 'PASS' : 'FAIL';
    if (status === 'FAIL') missing += 1;
    matrix.push({
      ac_id: item.ac_id,
      case_id: item.case_id,
      kind: item.kind,
      result: status,
      productSutSha: PRODUCT_SUT,
      evidenceCommitSha: bind && bind.commit,
      task: bind && bind.task,
      report: bind && bind.report,
      evidenceDir: bind && bind.evidence,
      reportExists: reportOk,
      evidenceExists: evOk,
    });
  }
  save('ac-traceability-matrix.json', { productSutSha: PRODUCT_SUT, count: matrix.length, missing, matrix });
  record(
    'LF038-AC-MATRIX',
    missing === 0 && matrix.length === 36 ? 'PASS' : 'FAIL',
    'acs.json ' + matrix.length + ' ACs bound; missingEvidence=' + missing
  );

  // Product tree identical to candidate
  const { execSync } = require('node:child_process');
  let identical = false;
  try {
    execSync(
      'git diff --quiet ' + PRODUCT_SUT + ' HEAD -- backend frontend database shared start-demo.cjs',
      { cwd: ROOT, stdio: 'ignore' }
    );
    identical = true;
  } catch {
    identical = false;
  }
  record(
    'LF038-PRODUCT-SUT',
    identical ? 'PASS' : 'FAIL',
    'backend/frontend/database/shared/start-demo identical to ' + PRODUCT_SUT
  );

  const summary = {
    task: 'LF-038',
    productSutSha: PRODUCT_SUT,
    base,
    dbPath,
    results,
    matrixCount: matrix.length,
    matrixMissing: missing,
    counts: {
      PASS: results.filter((r) => r.status === 'PASS').length,
      FAIL: results.filter((r) => r.status === 'FAIL').length,
      BLOCKED: results.filter((r) => r.status === 'BLOCKED').length,
    },
  };
  save('regression-summary.json', summary);
  fs.writeFileSync(path.join(RUNS, 'LF038-regression-summary.json'), JSON.stringify(summary, null, 2));
  fs.writeFileSync(
    path.join(RUNS, 'LF038-ac-matrix.json'),
    JSON.stringify({ productSutSha: PRODUCT_SUT, matrix }, null, 2)
  );
  console.log(JSON.stringify(summary.counts));
  if (summary.counts.FAIL) process.exitCode = 2;
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
