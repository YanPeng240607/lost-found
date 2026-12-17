#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../../../..');
const EVIDENCE = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-035');
const RUNS = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/runs');
const PASSWORD = 'Lf12345678';
const results = [];
function record(ac, status, detail, extra) { results.push({ ac, status, detail, extra: extra || null }); console.log('[' + status + '] ' + ac + ': ' + detail); }
function save(name, obj) { fs.mkdirSync(EVIDENCE, { recursive: true }); fs.writeFileSync(path.join(EVIDENCE, name), JSON.stringify(obj, null, 2)); }
async function shot(page, name) { fs.mkdirSync(EVIDENCE, { recursive: true }); await page.screenshot({ path: path.join(EVIDENCE, name + '.png'), fullPage: true }); }
async function login(page, base, account) {
  await page.goto(base + '/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input').first().fill(account);
  await page.locator('input[type=password]').fill(PASSWORD);
  await page.getByRole('button', { name: /登录/ }).click();
  await page.waitForTimeout(900);
}
async function main() {
  const base = (process.env.LF030_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
  const { chromium } = require(path.join(ROOT, 'tests/browser/node_modules/playwright'));
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  try {
    // Publisher view of multi claims - after API may have changed item3; open claims page anyway
    await login(page, base, '2023123456');
    await page.goto(base + '/my/items/3/claims', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await shot(page, '01-publisher-item3-claims');
    const body = await page.locator('body').innerText();
    const has冒领 = body.includes('冒领');
    record('V05-AC4-UI', has冒领 ? 'FAIL' : 'PASS', '发布者核验页不出现冒领字样 has冒领=' + has冒领);

    // Applicant wang my claims - should not show chen materials
    await page.goto(base + '/login', { waitUntil: 'domcontentloaded' });
    // clear session by going login; app may redirect if still logged in
    await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} });
    await login(page, base, '2023123457');
    await page.goto(base + '/my/claims', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await shot(page, '02-wang-my-claims');
    const wangText = await page.locator('body').innerText();
    const wangSeesChen = wangText.includes('透明卡套') && wangText.includes('划痕');
    record('V05-AC2-UI-WANG', wangSeesChen ? 'FAIL' : 'PASS', '小王我的认领页不见陈同学材料 wangSeesChen=' + wangSeesChen);

    await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} });
    await login(page, base, '2023123458');
    await page.goto(base + '/my/claims', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await shot(page, '03-chen-my-claims');
    const chenText = await page.locator('body').innerText();
    const chenSeesWang = chenText.includes('银杏叶');
    record('V05-AC2-UI-CHEN', chenSeesWang ? 'FAIL' : 'PASS', '陈同学我的认领页不见小王材料 chenSeesWang=' + chenSeesWang);

    // Hall item 3 detail as third student should not expose others claims
    await page.goto(base + '/items/3', { waitUntil: 'networkidle' });
    await shot(page, '04-item3-detail-applicant');
  } catch (e) {
    record('V05-BROWSER', 'FAIL', e.stack || e.message);
    try { await shot(page, '99-error'); } catch {}
  } finally { await browser.close(); }
  const summary = { task: 'LF-035-BROWSER', results, counts: { PASS: results.filter(r=>r.status==='PASS').length, FAIL: results.filter(r=>r.status==='FAIL').length, BLOCKED: results.filter(r=>r.status==='BLOCKED').length } };
  save('browser-summary.json', summary);
  fs.mkdirSync(RUNS, { recursive: true });
  fs.writeFileSync(path.join(RUNS, 'LF035-browser-summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary.counts));
  if (summary.counts.FAIL) process.exitCode = 2;
}
main().catch(e => { console.error(e); process.exitCode = 1; });
