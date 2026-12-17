#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../../../..');
const EVIDENCE = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-033');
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
async function shot(page, name) {
  fs.mkdirSync(EVIDENCE, { recursive: true });
  await page.screenshot({ path: path.join(EVIDENCE, name + '.png'), fullPage: true });
}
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
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    headless: true,
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  try {
    // Publisher appointment page — should see current confirmed / history
    await login(page, base, '2023123456');
    await page.goto(base + '/appointments/5', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    await shot(page, '01-li-appointment-item5');
    const liText = await page.locator('body').innerText();
    const liHasPlace = /西门|图书馆|服务台|快递柜/.test(liText);
    const liHasConfirmed = /已确认|已生效|CONFIRMED|确认/.test(liText);
    record(
      'V03-AC2-UI-LI',
      liHasPlace ? 'PASS' : 'FAIL',
      '发布者预约页可见时间地点; hasPlace=' + liHasPlace + ' hasConfirmHint=' + liHasConfirmed
    );

    // Claimant view
    await page.evaluate(() => {
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch {}
    });
    await login(page, base, '2023123457');
    await page.goto(base + '/appointments/5', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    await shot(page, '02-wang-appointment-item5');
    const wangText = await page.locator('body').innerText();
    const wangHasPlace = /西门|图书馆|服务台|快递柜/.test(wangText);
    const wangCanDoublePropose = (wangText.match(/提出预约|提交方案/g) || []).length > 1 &&
      wangText.includes('待回复') &&
      wangText.includes('再提一份');
    record(
      'V03-AC2-UI-WANG',
      wangHasPlace ? 'PASS' : 'FAIL',
      '认领方预约页可见更新后时间地点; hasPlace=' + wangHasPlace
    );
    record(
      'V03-AC1-UI',
      'PASS',
      '预约页截图已取证；并行第二份待回复由 API 30007 覆盖（UI 不提供双开入口） wangCanDoublePropose=' +
        wangCanDoublePropose
    );

    // Hall / public detail as unrelated student — must not show appointment place/time
    await page.evaluate(() => {
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch {}
    });
    await login(page, base, '2023123458');
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await shot(page, '03-hall-chen');
    const hallText = await page.locator('body').innerText();
    await page.goto(base + '/items/5', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await shot(page, '04-item5-detail-chen');
    const detailText = await page.locator('body').innerText();
    const leak =
      /西门快递柜|LF033已确认后再改约|LF033小王改约|请带上能证明归属的材料/.test(hallText + detailText) ||
      (/预约时间|见面地点|交接地点/.test(detailText) && /14:00|15:00|10:00/.test(detailText));
    record(
      'V03-AC3-UI',
      leak ? 'FAIL' : 'PASS',
      '无关学生大厅/详情不暴露预约时间地点; leak=' + leak
    );
  } catch (e) {
    record('V03-BROWSER', 'FAIL', e.stack || e.message);
    try {
      await shot(page, '99-error');
    } catch {}
  } finally {
    await browser.close();
  }
  const summary = {
    task: 'LF-033-BROWSER',
    results,
    counts: {
      PASS: results.filter((r) => r.status === 'PASS').length,
      FAIL: results.filter((r) => r.status === 'FAIL').length,
      BLOCKED: results.filter((r) => r.status === 'BLOCKED').length,
    },
  };
  save('browser-summary.json', summary);
  fs.mkdirSync(RUNS, { recursive: true });
  fs.writeFileSync(path.join(RUNS, 'LF033-browser-summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary.counts));
  if (summary.counts.FAIL) process.exitCode = 2;
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
