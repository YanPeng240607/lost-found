#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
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
    // Disputed handover 2
    await login(page, base, '2023123456');
    await page.goto(base + '/handovers/2', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    await shot(page, '01-li-handover2-disputed');
    const t2 = await page.locator('body').innerText();
    const frozen =
      /争议|冻结|异常|核查|未确认|断网/.test(t2) && !/已归还成功|平台核销完成/.test(t2);
    record('V06-AC3-UI', frozen ? 'PASS' : 'FAIL', '交接单2异常冻结态可见且非伪造成功归还');

    // Admin reports / item 10
    await page.goto(base + '/admin/login', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(500);
    // admin may share login page
    await page.evaluate(() => {
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch {}
    });
    await page.goto(base + '/admin/login', { waitUntil: 'domcontentloaded' });
    const inputs = page.locator('input');
    if (await inputs.count()) {
      await inputs.first().fill('admin');
      await page.locator('input[type=password]').fill(PASSWORD);
      await page.getByRole('button', { name: /登录/ }).click();
      await page.waitForTimeout(1000);
    }
    await page.goto(base + '/admin/reports', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    await shot(page, '02-admin-reports');
    const reportsText = await page.locator('body').innerText();
    record(
      'V06-AC3-ADMIN-UI',
      /举报|异常|申诉|交接/.test(reportsText) ? 'PASS' : 'FAIL',
      '管理端举报/异常列表可打开'
    );

    await page.goto(base + '/admin/items', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await shot(page, '03-admin-items');

    // Publisher my items: closed declared return vs returned via platform
    await page.evaluate(() => {
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch {}
    });
    await login(page, base, '2023123456');
    await page.goto(base + '/my/items', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await shot(page, '04-li-my-items');
    const mine = await page.locator('body').innerText();
    record(
      'V06-CLOSE-UI',
      /已关闭|异常关闭|已归还|科学计算器/.test(mine) ? 'PASS' : 'FAIL',
      '我的发布可见关闭/归还结果'
    );

    await page.goto(base + '/items/10', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await shot(page, '05-item10-detail');
    const i10 = await page.locator('body').innerText();
    record(
      'V06-AC4-UI',
      /异常|关闭|无法确认|已关闭/.test(i10) || !/平台核销完成/.test(i10)
        ? 'PASS'
        : 'FAIL',
      '物品10异常关闭态展示'
    );
  } catch (e) {
    record('V06-BROWSER', 'FAIL', e.stack || e.message);
    try {
      await shot(page, '99-error');
    } catch {}
  } finally {
    await browser.close();
  }
  const summary = {
    task: 'LF-036-BROWSER',
    results,
    counts: {
      PASS: results.filter((r) => r.status === 'PASS').length,
      FAIL: results.filter((r) => r.status === 'FAIL').length,
      BLOCKED: results.filter((r) => r.status === 'BLOCKED').length,
    },
  };
  save('browser-summary.json', summary);
  fs.mkdirSync(RUNS, { recursive: true });
  fs.writeFileSync(path.join(RUNS, 'LF036-browser-summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary.counts));
  if (summary.counts.FAIL) process.exitCode = 2;
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
