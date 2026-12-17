#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const ROOT = path.resolve(__dirname, '../../../..');
const EVIDENCE = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-035');
const RUNS = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/runs');
const REPORT_DIR = path.join(ROOT, 'tests/reports');
const PASSWORD = 'Lf12345678';
const results = [];
function record(ac, status, detail, extra) { results.push({ ac, status, detail, extra: extra || null }); console.log('[' + status + '] ' + ac + ': ' + detail); }
function save(name, obj) { fs.mkdirSync(EVIDENCE, { recursive: true }); fs.writeFileSync(path.join(EVIDENCE, name), JSON.stringify(obj, null, 2)); }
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
async function makeReadyItem(base, token, fields, photoIndex) {
  const created = await api(base, 'POST', '/items', { token, expected: 0, body: Object.assign({ photoMaskConfirmed: true }, fields) });
  const id = created.json.data.id;
  const bytes = await photo(photoIndex);
  const fd = new FormData();
  fd.append('file', new Blob([bytes], { type: 'image/jpeg' }), 'photo-masked.jpg');
  fd.append('photoMaskConfirmed', 'true');
  const up = await api(base, 'POST', '/items/' + id + '/images', { token, formData: fd, expected: 0 });
  await api(base, 'PATCH', '/items/' + id, { token, body: { images: [up.json.data.url] }, expected: 0 });
  return id;
}
async function waitHealth(base) { for (let i = 0; i < 120; i++) { try { const h = await api(base, 'GET', '/health'); if (h.json.code === 0 && h.json.data.status === 'up') return; } catch {} await new Promise(r => setTimeout(r, 1000)); } throw new Error('health timeout'); }
async function main() {
  fs.mkdirSync(EVIDENCE, { recursive: true }); fs.mkdirSync(RUNS, { recursive: true }); fs.mkdirSync(REPORT_DIR, { recursive: true });
  const base = (process.env.LF030_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
  const dbPath = process.env.LOSTFOUND_DB; const sutSha = process.env.LF030_SUT_SHA || '';
  if (!dbPath) throw new Error('LOSTFOUND_DB required');
  await waitHealth(base);
  const li = await login(base, '2023123456');
  const wang = await login(base, '2023123457');
  const chen = await login(base, '2023123458');
  const admin = await login(base, 'admin');
  const item3 = sql(dbPath, 'SELECT id, item_status, publisher_id, custody_confirmed FROM items WHERE id=3')[0];
  const claims3 = sql(dbPath, 'SELECT id, user_id, claim_status, description FROM claims WHERE item_id=3 ORDER BY id');
  save('seed-item3.json', { item3, claims3 });

  // V05-AC1
  try {
    const self = await api(base, 'POST', '/items/3/claims', { token: li, body: { lostDate: '2026-12-01', lostPlace: '图书馆', description: '自我认领探测' } });
    const dup = await api(base, 'POST', '/items/3/claims', { token: wang, body: { lostDate: '2026-12-01', lostPlace: '图书馆', description: '重复申请探测' } });
    save('ac1-self-dup.json', { self: self.json, dup: dup.json });
    const ok = self.json.code === 30002 && dup.json.code === 30003;
    record('V05-AC1', ok ? 'PASS' : 'FAIL', 'self=' + self.json.code + ' dup=' + dup.json.code);
  } catch (e) { record('V05-AC1', 'FAIL', e.message, e.json); }

  // V05-AC2 material isolation
  try {
    const wangMine = await api(base, 'GET', '/claims/mine', { token: wang, expected: 0 });
    const chenMine = await api(base, 'GET', '/claims/mine', { token: chen, expected: 0 });
    const wangList = wangMine.json.data.list || wangMine.json.data.items || [];
    const chenList = chenMine.json.data.list || chenMine.json.data.items || [];
    const wangOn3 = wangList.filter(c => c.itemId === 3);
    const chenOn3 = chenList.filter(c => c.itemId === 3);
    const wangSeesChen = wangOn3.some(c => String(c.description || '').includes('透明卡套') || String(c.description || '').includes('划痕'));
    const chenSeesWang = chenOn3.some(c => String(c.description || '').includes('银杏叶'));
    const wangItemClaims = await api(base, 'GET', '/items/3/claims', { token: wang });
    const publisherClaims = await api(base, 'GET', '/items/3/claims', { token: li, expected: 0 });
    save('ac2-isolation.json', { wangOn3, chenOn3, wangItemClaims: wangItemClaims.json, publisherCount: (publisherClaims.json.data || publisherClaims.json).length || (publisherClaims.json.data && publisherClaims.json.data.length), wangSeesChen, chenSeesWang });
    const denied = wangItemClaims.json.code === 20003 || wangItemClaims.res.status === 403;
    const pub = Array.isArray(publisherClaims.json.data) ? publisherClaims.json.data : (publisherClaims.json.data?.list || []);
    const ok = !wangSeesChen && !chenSeesWang && denied && pub.length >= 2;
    record('V05-AC2', ok ? 'PASS' : 'FAIL', 'isolation wangSeesChen=' + wangSeesChen + ' chenSeesWang=' + chenSeesWang + ' nonPublisherListCode=' + wangItemClaims.json.code + ' publisherSees=' + pub.length);
  } catch (e) { record('V05-AC2', 'FAIL', e.message, e.json); }

  // Supplement on item 4 (seed PENDING_SUPPLEMENT for wang)
  try {
    const cup = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=4')[0];
    const cupClaims = sql(dbPath, 'SELECT id, user_id, claim_status, supplement_reason FROM claims WHERE item_id=4');
    save('seed-item4.json', { cup, cupClaims });
    const pending = cupClaims.find(c => c.claim_status === 'PENDING_SUPPLEMENT');
    if (!pending) throw new Error('item4 missing PENDING_SUPPLEMENT claim');
    const beforeCount = cupClaims.length;
    const patched = await api(base, 'PATCH', '/claims/' + pending.id, { token: wang, expected: 0, body: { lostDate: '2026-12-01', lostPlace: '综合楼自习室', description: '白色保温杯，杯底写着 B17' } });
    const afterClaims = sql(dbPath, 'SELECT id, claim_status FROM claims WHERE item_id=4');
    const afterCount = afterClaims.length;
    const restored = afterClaims.find(c => c.id === pending.id);
    save('ac-supplement.json', { patched: patched.json, afterClaims });
    const ok = afterCount === beforeCount && restored && restored.claim_status === 'PENDING_VERIFY';
    record('V05-SUPPLEMENT', ok ? 'PASS' : 'FAIL', '原申请内补充不新建; count ' + beforeCount + '->' + afterCount + ' status=' + (restored && restored.claim_status));
  } catch (e) { record('V05-SUPPLEMENT', 'FAIL', e.message, e.json); }

  // Reject + single appeal (separate new item)
  try {
    const newId = await makeReadyItem(base, li, { title: 'LF035拒绝复核用钥匙扣', category: '生活用品', pickupPlace: '北门自行车棚', pickupDate: '2026-12-10', description: '金属钥匙扣', hiddenFeature: '月亮挂件内侧刻字 LF035' }, 7);
    await api(base, 'POST', '/admin/items/' + newId + '/approve', { token: admin, body: {}, expected: 0 });
    const created = await api(base, 'POST', '/items/' + newId + '/claims', { token: chen, expected: 0, body: { lostDate: '2026-12-08', lostPlace: '北门', description: '钥匙串带圆形挂件' } });
    const claimId = created.json.data.id;
    const leak = await api(base, 'POST', '/claims/' + claimId + '/reject', { token: li, body: { reason: '月亮挂件内侧刻字 LF035 对不上' } });
    const safe = await api(base, 'POST', '/claims/' + claimId + '/reject', { token: li, body: { reason: '现有证明不足，特征描述不够具体' } });
    // if first reject failed due to leak filter, second should succeed; if first somehow succeeded that's a FAIL
    let rejectOk = false; let rejectDetail = '';
    if (leak.json.code !== 0 && safe.json.code === 0) { rejectOk = true; rejectDetail = '泄露隐藏特征的原因被拒，中性原因通过 codeLeak=' + leak.json.code; }
    else if (leak.json.code === 0) { rejectOk = false; rejectDetail = '拒绝原因含隐藏特征仍成功（缺陷）'; }
    else { rejectOk = safe.json.code === 0; rejectDetail = 'leakCode=' + leak.json.code + ' safeCode=' + safe.json.code + ' ' + (safe.json.message || leak.json.message); }
    const claimAfter = sql(dbPath, 'SELECT id, claim_status, reject_reason, appealed_at FROM claims WHERE id=?', [claimId])[0];
    let appeal1 = { json: { code: null } }; let appeal2 = { json: { code: null } };
    if (claimAfter && claimAfter.claim_status === 'REJECTED') {
      appeal1 = await api(base, 'POST', '/claims/' + claimId + '/appeal', { token: chen, body: { reason: '可以补充购买记录，请复核' } });
      appeal2 = await api(base, 'POST', '/claims/' + claimId + '/appeal', { token: chen, body: { reason: '再复核一次' } });
    }
    save('ac-reject-appeal.json', { newId, claimId, leak: leak.json, safe: safe.json, claimAfter, appeal1: appeal1.json, appeal2: appeal2.json });
    const appealOk = appeal1.json.code === 0 && appeal2.json.code !== 0;
    record('V05-REJECT-APPEAL', (rejectOk && appealOk) ? 'PASS' : 'FAIL', rejectDetail + '; appeal1=' + appeal1.json.code + ' appeal2=' + appeal2.json.code + ' (仅一次复核)');
  } catch (e) { record('V05-REJECT-APPEAL', 'FAIL', e.message, e.json); }

  // SEQ-01 + AC3/AC4 on item 3
  let selectedId = null; let suspendedId = null;
  try {
    const before = sql(dbPath, 'SELECT id, user_id, claim_status FROM claims WHERE item_id=3 ORDER BY id');
    const pending = before.filter(c => c.claim_status === 'PENDING_VERIFY');
    if (pending.length < 2) throw new Error('item3 needs >=2 PENDING_VERIFY, got ' + pending.length);
    const a = pending[0].id; const b = pending[1].id;
    const [r1, r2] = await Promise.all([
      api(base, 'POST', '/claims/' + a + '/approve', { token: li, body: {} }),
      api(base, 'POST', '/claims/' + b + '/approve', { token: li, body: {} }),
    ]);
    const after = sql(dbPath, 'SELECT id, user_id, claim_status, end_reason FROM claims WHERE item_id=3 ORDER BY id');
    const item = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=3')[0];
    const selected = after.filter(c => c.claim_status === 'SELECTED');
    const suspended = after.filter(c => c.claim_status === 'SUSPENDED');
    save('seq01-concurrent-approve.json', { r1: r1.json, r2: r2.json, after, item });
    const oneSelected = selected.length === 1;
    const oneFail = (r1.json.code === 0) !== (r2.json.code === 0);
    const okSeq = oneSelected && oneFail && item.item_status === 'CLAIMING';
    record('V05-SEQ01', okSeq ? 'PASS' : 'FAIL', 'selected=' + selected.length + ' codes=' + r1.json.code + '/' + r2.json.code + ' item=' + item.item_status);
    selectedId = selected[0] && selected[0].id;
    suspendedId = suspended[0] && suspended[0].id;
    const has冒领 = suspended.some(c => /冒领/.test(String(c.end_reason || '')));
    const suspView = selectedId ? await api(base, 'GET', '/items/3/claims', { token: li, expected: 0 }) : { json: { data: [] } };
    const suspRows = Array.isArray(suspView.json.data) ? suspView.json.data : [];
    const suspClaim = suspRows.find(c => c.claimStatus === 'SUSPENDED' || c.id === suspendedId);
    save('ac4-suspended.json', { suspended, suspClaim, has冒领 });
    const ac3ok = oneSelected && item.item_status === 'CLAIMING' && suspended.length >= 1;
    record('V05-AC3', ac3ok ? 'PASS' : 'FAIL', '仅一人 SELECTED 且物品 CLAIMING; selected=' + selected.length + ' suspended=' + suspended.length);
    const ac4ok = suspended.length >= 1 && !has冒领;
    record('V05-AC4', ac4ok ? 'PASS' : 'FAIL', '其余暂挂而非冒领; suspended=' + suspended.length + ' has冒领=' + has冒领 + ' sample=' + JSON.stringify(suspClaim && { status: suspClaim.claimStatus, endReason: suspClaim.endReason }));
  } catch (e) { record('V05-SEQ01', 'FAIL', e.message, e.json); record('V05-AC3', 'FAIL', 'blocked by SEQ setup: ' + e.message); record('V05-AC4', 'FAIL', 'blocked by SEQ setup: ' + e.message); }

  // AC5 cancel selected
  try {
    if (!selectedId) throw new Error('no selectedId');
    const bad = await api(base, 'POST', '/claims/' + selectedId + '/cancel', { token: li, body: { reason: '双方未见面，取消本次认领' } });
    const good = await api(base, 'POST', '/claims/' + selectedId + '/cancel', { token: li, body: { reason: '双方未见面，确认物品仍在手中', custodyConfirmed: true } });
    const afterClaims = sql(dbPath, 'SELECT id, user_id, claim_status FROM claims WHERE item_id=3 ORDER BY id');
    const item = sql(dbPath, 'SELECT id, item_status FROM items WHERE id=3')[0];
    const selectedNow = afterClaims.filter(c => c.claim_status === 'SELECTED');
    const restored = afterClaims.filter(c => c.claim_status === 'PENDING_VERIFY');
    const ended = afterClaims.filter(c => c.id === selectedId)[0];
    save('ac5-cancel.json', { bad: bad.json, good: good.json, afterClaims, item });
    const ok = good.json.code === 0 && item.item_status === 'AVAILABLE' && selectedNow.length === 0 && restored.length >= 1 && ended && ended.claim_status === 'ENDED' && (bad.json.code === 10001 || bad.json.code === 30006 || bad.json.code !== 0);
    record('V05-AC5', ok ? 'PASS' : 'FAIL', 'cancel without custody code=' + bad.json.code + '; with custody code=' + good.json.code + ' item=' + item.item_status + ' selectedNow=' + selectedNow.length + ' restoredPending=' + restored.length + ' ended=' + (ended && ended.claim_status));
  } catch (e) { record('V05-AC5', 'FAIL', e.message, e.json); }

  const summary = { task: 'LF-035-API', sutSha, baseUrl: base, dbPath, results,
    counts: { PASS: results.filter(r => r.status==='PASS').length, FAIL: results.filter(r => r.status==='FAIL').length, BLOCKED: results.filter(r => r.status==='BLOCKED').length } };
  save('api-summary.json', summary);
  fs.writeFileSync(path.join(RUNS, 'LF035-api-summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary.counts));
  if (summary.counts.FAIL) process.exitCode = 2;
}
main().catch(e => { console.error(e); process.exitCode = 1; });
