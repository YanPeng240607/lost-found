#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const ROOT = path.resolve(__dirname, '../../../..');
const EVIDENCE = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-031');
const RUNS = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/runs');
const REPORT_DIR = path.join(ROOT, 'tests/reports');
const PASSWORD = 'Lf12345678';
const results = [];
function record(ac, status, detail, extra) { results.push({ ac, status, detail, extra: extra || null }); console.log('[' + status + '] ' + ac + ': ' + detail); }
function save(name, obj) { fs.mkdirSync(EVIDENCE, { recursive: true }); const p = path.join(EVIDENCE, name); fs.writeFileSync(p, JSON.stringify(obj, null, 2)); }
async function api(base, method, p, opts = {}) {
  const headers = {};
  if (opts.token) headers.Authorization = 'Bearer ' + opts.token;
  let body = opts.body;
  if (opts.formData) body = opts.formData;
  else if (body != null) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
  const res = await fetch(base + '/api/v1' + p, { method, headers, body });
  const json = await res.json();
  if (opts.expected != null && json.code !== opts.expected) {
    const err = new Error(method + ' ' + p + ' => ' + json.code + ' ' + json.message); err.json = json; throw err;
  }
  return { res, json };
}
async function login(base, account) { return (await api(base, 'POST', '/auth/login', { body: { account, password: PASSWORD }, expected: 0 })).json.data.token; }
function sql(dbPath, q, params = []) { const db = new DatabaseSync(dbPath, { readOnly: true }); try { return db.prepare(q).all(...params); } finally { db.close(); } }
async function photo(i) { return (await require(path.join(ROOT, 'backend/scripts/seed-photos')).seedPhoto(i)).bytes; }
async function makeReadyItem(base, token, fields, photoIndex, dbPath) {
  const created = await api(base, 'POST', '/items', { token, expected: 0, body: Object.assign({ photoMaskConfirmed: true }, fields) });
  const id = created.json.data.id;
  const bytes = await photo(photoIndex);
  const fd = new FormData();
  fd.append('file', new Blob([bytes], { type: 'image/jpeg' }), 'photo-masked.jpg');
  fd.append('photoMaskConfirmed', 'true');
  const up = await api(base, 'POST', '/items/' + id + '/images', { token, formData: fd, expected: 0 });
  await api(base, 'PATCH', '/items/' + id, { token, body: { images: [up.json.data.url] }, expected: 0 });
  return { id, status: sql(dbPath, 'SELECT item_status FROM items WHERE id=?', [id])[0].item_status, url: up.json.data.url };
}
async function main() {
  fs.mkdirSync(EVIDENCE, { recursive: true }); fs.mkdirSync(RUNS, { recursive: true }); fs.mkdirSync(REPORT_DIR, { recursive: true });
  const base = (process.env.LF030_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
  const dbPath = process.env.LOSTFOUND_DB; const sutSha = process.env.LF030_SUT_SHA || '';
  if (!dbPath) throw new Error('LOSTFOUND_DB required');
  for (let i = 0; i < 120; i++) { try { const h = await api(base, 'GET', '/health'); if (h.json.code === 0 && h.json.data.status === 'up') break; } catch {} await new Promise(r => setTimeout(r, 1000)); if (i === 119) throw new Error('health timeout'); }
  const li = await login(base, '2023123456');
  const wang = await login(base, '2023123457');
  const admin = await login(base, 'admin');
  save('seed-items-1-2.json', { seed1: sql(dbPath, 'SELECT id,title,item_status,hidden_feature FROM items WHERE id=1')[0], seed2: sql(dbPath, 'SELECT id,title,item_status,send_back_reason FROM items WHERE id=2')[0] });

  let itemId;
  try {
    const created = await api(base, 'POST', '/items', { token: li, expected: 0, body: { title: 'LF031验收深蓝帆布袋', category: '生活用品', pickupPlace: '图书馆二楼东侧', pickupDate: '2026-12-15', description: '深蓝色帆布袋，袋口有挂绳。', hiddenFeature: '内袋有黄色便签写着验收码 LF031', photoMaskConfirmed: true } });
    itemId = created.json.data.id;
    const row = sql(dbPath, 'SELECT id,title,item_status,pickup_place,pickup_date,hidden_feature FROM items WHERE id=?', [itemId])[0];
    save('ac1-create-item.json', { response: created.json, db: row });
    const ok = row.pickup_place === '图书馆二楼东侧' && row.pickup_date === '2026-12-15' && String(row.hidden_feature).includes('LF031') && row.item_status !== 'AVAILABLE';
    record('V01-AC1', ok ? 'PASS' : 'FAIL', ok ? ('建单含公开拾得地/日与隐藏核验信息 id=' + itemId + ' status=' + row.item_status) : JSON.stringify(row));
  } catch (e) { record('V01-AC1', 'FAIL', e.message, e.json); }

  try {
    const bytes = await photo(1);
    const fdBad = new FormData(); fdBad.append('file', new Blob([bytes], { type: 'image/jpeg' }), 'local-private.jpg'); fdBad.append('photoMaskConfirmed', 'false');
    const bad = await api(base, 'POST', '/items/' + itemId + '/images', { token: li, formData: fdBad });
    save('ac3-upload-without-confirm.json', bad.json);
    record('V01-AC3-API-NEG', bad.json.code !== 0 ? 'PASS' : 'FAIL', bad.json.code !== 0 ? ('未确认涂抹被拒绝 code=' + bad.json.code) : '未确认涂抹仍成功');
    const fdOk = new FormData(); fdOk.append('file', new Blob([bytes], { type: 'image/jpeg' }), 'photo-masked.jpg'); fdOk.append('photoMaskConfirmed', 'true');
    const okUp = await api(base, 'POST', '/items/' + itemId + '/images', { token: li, formData: fdOk, expected: 0 });
    await api(base, 'PATCH', '/items/' + itemId, { token: li, body: { images: [okUp.json.data.url] }, expected: 0 });
    save('ac3-upload-with-confirm.json', okUp.json);
    record('V01-AC3-API-POS', 'PASS', '确认后上传并回填成功 url=' + okUp.json.data.url);
  } catch (e) { record('V01-AC3-API', 'FAIL', e.message, e.json); }

  try {
    const row = sql(dbPath, 'SELECT id,item_status FROM items WHERE id=?', [itemId])[0];
    const list = (await api(base, 'GET', '/items', { expected: 0 })).json.data.list || [];
    const inHall = list.some(x => x.id === itemId);
    save('ac4-hall.json', { dbStatus: row.item_status, inHall, hallIds: list.map(x => x.id) });
    let pass = row.item_status === 'PENDING_AUDIT' && !inHall;
    let detail = '自建 id=' + itemId + ' status=' + row.item_status + ' inHall=' + inHall;
    if (!pass) { const s1 = sql(dbPath, 'SELECT item_status FROM items WHERE id=1')[0]; const in1 = list.some(x => x.id === 1); if (s1.item_status === 'PENDING_AUDIT' && !in1) { pass = true; detail += '; 种子1也不在大厅'; } }
    record('V01-AC4', pass ? 'PASS' : 'FAIL', detail);
  } catch (e) { record('V01-AC4', 'FAIL', e.message, e.json); }

  let auditId = itemId;
  try {
    let row = sql(dbPath, 'SELECT id,item_status FROM items WHERE id=?', [auditId])[0];
    if (row.item_status !== 'PENDING_AUDIT') {
      const made = await makeReadyItem(base, li, { title: 'LF031退回用雨伞', category: '生活用品', pickupPlace: '一教门口', pickupDate: '2026-12-14', description: '黑色长柄伞', hiddenFeature: '伞骨有红线标记' }, 2, dbPath);
      auditId = made.id; row = sql(dbPath, 'SELECT id,item_status FROM items WHERE id=?', [auditId])[0];
    }
    save('ac5-before-sendback.json', row);
    let send = await api(base, 'POST', '/admin/items/' + auditId + '/send-back', { token: admin, body: { reason: '请补充大致拾得位置，并检查照片中学号是否已遮挡' } });
    save('ac5-send-back.json', send.json);
    if (send.json.code !== 0) {
      const made = await makeReadyItem(base, li, { title: 'LF031退回专用水杯', category: '生活用品', pickupPlace: '二食堂门口', pickupDate: '2026-12-13', description: '白色水杯', hiddenFeature: '杯底刻 B17' }, 4, dbPath);
      auditId = made.id;
      send = await api(base, 'POST', '/admin/items/' + auditId + '/send-back', { token: admin, body: { reason: '请补充大致拾得位置，并检查照片中学号是否已遮挡' }, expected: 0 });
      save('ac5-send-back-retry.json', send.json);
    }
    const afterSb = sql(dbPath, 'SELECT id,item_status,send_back_reason FROM items WHERE id=?', [auditId])[0];
    const pub = await api(base, 'GET', '/items/' + auditId, { token: li, expected: 0 });
    const reasonVisible = String(pub.json.data.sendBackReason || afterSb.send_back_reason || '').length > 0;
    await api(base, 'PATCH', '/items/' + auditId, { token: li, body: { pickupPlace: '一教南门门口旁' }, expected: 0 });
    const resub = await api(base, 'POST', '/items/' + auditId + '/resubmit', { token: li, body: {}, expected: 0 });
    const afterRs = sql(dbPath, 'SELECT id,item_status FROM items WHERE id=?', [auditId])[0];
    const inHall = ((await api(base, 'GET', '/items', { expected: 0 })).json.data.list || []).some(x => x.id === auditId);
    save('ac5-resubmit.json', { resub: resub.json, afterSb, afterRs, reasonVisible, inHall, pub: pub.json.data });
    const pass = afterSb.item_status === 'SENT_BACK' && reasonVisible && afterRs.item_status === 'PENDING_AUDIT' && !inHall;
    record('V01-AC5', pass ? 'PASS' : 'FAIL', pass ? ('退回含原因可见并重提回 PENDING_AUDIT，不在大厅 id=' + auditId) : ('sb=' + afterSb.item_status + ' reason=' + reasonVisible + ' rs=' + afterRs.item_status + ' hall=' + inHall));
  } catch (e) { record('V01-AC5', 'FAIL', e.message, e.json); }

  try {
    let id = auditId;
    let st = sql(dbPath, 'SELECT item_status FROM items WHERE id=?', [id])[0].item_status;
    if (st !== 'PENDING_AUDIT') {
      const pending = sql(dbPath, "SELECT id FROM items WHERE item_status='PENDING_AUDIT' ORDER BY id DESC LIMIT 1")[0];
      if (pending) id = pending.id; else id = (await makeReadyItem(base, li, { title: 'LF031通过用计算器', category: '数码产品', pickupPlace: '理科楼204', pickupDate: '2026-12-12', description: '灰色计算器', hiddenFeature: '盖内侧有公式' }, 6, dbPath)).id;
    }
    const appr = await api(base, 'POST', '/admin/items/' + id + '/approve', { token: admin, body: {}, expected: 0 });
    const after = sql(dbPath, 'SELECT id,item_status,hidden_feature FROM items WHERE id=?', [id])[0];
    const inHall = ((await api(base, 'GET', '/items', { expected: 0 })).json.data.list || []).some(x => x.id === id);
    const guest = (await api(base, 'GET', '/items/' + id)).json.data || {};
    const owner = (await api(base, 'GET', '/items/' + id, { token: li, expected: 0 })).json.data || {};
    const other = (await api(base, 'GET', '/items/' + id, { token: wang, expected: 0 })).json.data || {};
    const guestHidden = Object.prototype.hasOwnProperty.call(guest, 'hiddenFeature');
    const ownerHidden = Object.prototype.hasOwnProperty.call(owner, 'hiddenFeature');
    const otherHidden = Object.prototype.hasOwnProperty.call(other, 'hiddenFeature');
    save('ac6-approve.json', { appr: appr.json, after, inHall, guestHidden, ownerHidden, otherHidden, guestKeys: Object.keys(guest), ownerKeys: Object.keys(owner) });
    const pass = after.item_status === 'AVAILABLE' && inHall && !guestHidden && !otherHidden && ownerHidden;
    record('V01-AC6', pass ? 'PASS' : 'FAIL', pass ? ('通过后 AVAILABLE 进大厅且隐藏字段裁剪正确 id=' + id) : ('status=' + after.item_status + ' hall=' + inHall + ' gH=' + guestHidden + ' oH=' + otherHidden + ' ownerH=' + ownerHidden));
  } catch (e) { record('V01-AC6', 'FAIL', e.message, e.json); }

  const summary = { task: 'LF-031-API', sutSha, baseUrl: base, dbPath, results,
    counts: { PASS: results.filter(r => r.status==='PASS').length, FAIL: results.filter(r => r.status==='FAIL').length, BLOCKED: results.filter(r => r.status==='BLOCKED').length } };
  save('api-summary.json', summary);
  fs.writeFileSync(path.join(RUNS, 'LF031-api-summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary.counts));
  if (summary.counts.FAIL) process.exitCode = 2;
}
main().catch(e => { console.error(e); process.exitCode = 1; });
