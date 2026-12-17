#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ROOT = path.resolve(__dirname, '../../../..');
const EVIDENCE = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/review/evidence/LF-031');
const RUNS = path.join(ROOT, 'tests/cases/LF-030-本轮验收用例/runs');
const PHOTO_MASK_CONFIRM = '已检查并涂抹照片中的姓名、学号和电话';
const PASSWORD = 'Lf12345678';
const results = [];
function record(ac, status, detail, extra) { results.push({ ac, status, detail, extra: extra || null }); console.log('[' + status + '] ' + ac + ': ' + detail); }
function save(name, obj) { fs.mkdirSync(EVIDENCE, { recursive: true }); fs.writeFileSync(path.join(EVIDENCE, name), JSON.stringify(obj, null, 2)); }
async function shot(page, name) { fs.mkdirSync(EVIDENCE, { recursive: true }); await page.screenshot({ path: path.join(EVIDENCE, name + '.png'), fullPage: true }); }
async function photo(i) { return (await require(path.join(ROOT, 'backend/scripts/seed-photos')).seedPhoto(i)).bytes; }
async function main() {
  const base = (process.env.LF030_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
  const { chromium } = require(path.join(ROOT, 'tests/browser/node_modules/playwright'));
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const uploadBodies = [];
  await page.route('**/api/v1/items/*/images', async (route) => {
    const req = route.request(); const buf = req.postDataBuffer(); const text = buf ? buf.toString('latin1') : '';
    uploadBodies.push({ url: req.url(), hasPrivateName: text.includes('local-private.jpg'), hasConfirmTrue: text.includes('photoMaskConfirmed') && text.includes('true'), size: buf ? buf.length : 0 });
    await route.continue();
  });
  try {
    await page.goto(base + '/login', { waitUntil: 'domcontentloaded' });
    await page.locator('input').first().fill('2023123456');
    await page.locator('input[type=password]').fill(PASSWORD);
    await page.getByRole('button', { name: /登录/ }).click();
    await page.waitForTimeout(1000);
    await page.goto(base + '/publish', { waitUntil: 'networkidle' });
    await page.getByText('公开信息').first().waitFor();
    await shot(page, '01-publish-form');
    const hasPickupTip = (await page.getByText('拾得', { exact: false }).count()) > 0;
    const hasHidden = (await page.getByText('隐藏核验信息').count()) > 0;
    const hasPublic = (await page.getByText('公开信息').count()) > 0;
    record('V01-AC1-UI', (hasPickupTip && hasHidden && hasPublic) ? 'PASS' : 'FAIL', JSON.stringify({ hasPublic, hasHidden, hasPickupTip }));
    await page.locator('select').first().selectOption('生活用品');
    await page.locator('.item-form__row input').nth(0).fill('LF031浏览器涂抹验收包');
    await page.locator('[data-field=pickupPlace]').fill('理科楼大厅');
    await page.locator('[data-field=pickupDate]').fill('2026-12-16');
    await page.locator('textarea').nth(0).fill('黑色双肩包，侧面有反光条。');
    await page.locator('textarea').nth(1).fill('夹层有蓝色校徽钥匙扣');
    const bytes = await photo(3);
    await page.locator('input[type=file]').setInputFiles({ name: 'local-private.jpg', mimeType: 'image/jpeg', buffer: bytes });
    await page.locator('canvas').first().waitFor({ timeout: 20000 });
    await shot(page, '02-mask-editor-open');
    const brush = page.locator('input[type=range], .mask__brush-input').first();
    const beforeBrush = await brush.inputValue();
    await brush.evaluate((el) => { el.value = '28'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
    const afterBrush = await brush.inputValue();
    const bodyText = await page.locator('body').innerText();
    const hasBlur = /轻度模糊|高斯模糊/.test(bodyText);
    const hasOcr = /人脸识别|文字识别|OCR|自动识别/.test(bodyText);
    const mosaicCount = await page.getByText('马赛克', { exact: false }).count();
    const canvas = page.locator('canvas').first();
    const rect = await canvas.boundingBox();
    assert.ok(rect && rect.width > 80);
    async function stroke() {
      const session = await page.context().newCDPSession(page);
      const y = Math.round(rect.y + rect.height * 0.45);
      const x0 = Math.round(rect.x + rect.width * 0.35);
      const x1 = Math.round(rect.x + rect.width * 0.65);
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1, y }] });
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await session.detach();
      await page.waitForTimeout(250);
    }
    await stroke(); await shot(page, '03-mask-after-stroke');
    const undoBtn = page.getByRole('button', { name: '撤销' });
    const resetBtn = page.getByRole('button', { name: '重置' });
    const previewBtn = page.getByRole('button', { name: '预览公开效果' });
    const undoEnabled = await undoBtn.isEnabled(); await undoBtn.click(); await stroke();
    const resetEnabled = await resetBtn.isEnabled(); await resetBtn.click(); await stroke();
    await previewBtn.click(); await page.getByText('他人看到的效果', { exact: false }).waitFor(); await shot(page, '04-mask-preview');
    if (await page.getByRole('button', { name: '继续涂抹' }).count()) { await page.getByRole('button', { name: '继续涂抹' }).click(); await stroke(); }
    await page.getByRole('button', { name: '完成涂抹' }).click();
    await page.locator('canvas').first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
    const ac2 = !hasBlur && !hasOcr && undoEnabled && resetEnabled && Number(afterBrush) > 0;
    record('V01-AC2', ac2 ? 'PASS' : 'FAIL', 'touch+brush(' + beforeBrush + '->' + afterBrush + ')+undo+reset+preview; blur=' + hasBlur + ' ocr=' + hasOcr + ' mosaicLabels=' + mosaicCount + ' (spec allows solid OR mosaic; impl=solid)');
    const confirmTextCount = await page.getByText(PHOTO_MASK_CONFIRM, { exact: true }).count();
    uploadBodies.length = 0;
    await page.getByRole('button', { name: '提交' }).click();
    await page.waitForTimeout(700);
    const blocked = uploadBodies.length === 0;
    await shot(page, '05-submit-without-confirm');
    await page.locator('.publish__confirm-box').check();
    const createWait = page.waitForResponse((r) => r.request().method() === 'POST' && /\/api\/v1\/items$/.test(new URL(r.url()).pathname));
    await page.getByRole('button', { name: '提交' }).click();
    const createJson = await (await createWait).json();
    await page.waitForTimeout(3500);
    save('browser-create-item.json', createJson);
    save('browser-upload-bodies.json', uploadBodies);
    await shot(page, '06-after-submit');
    const onlyProcessed = uploadBodies.length > 0 && uploadBodies.every((u) => u.hasConfirmTrue && !u.hasPrivateName);
    const ac3 = confirmTextCount > 0 && blocked && createJson.code === 0 && onlyProcessed;
    record('V01-AC3', ac3 ? 'PASS' : 'FAIL', 'confirmText=' + confirmTextCount + ' blocked=' + blocked + ' createCode=' + createJson.code + ' uploads=' + uploadBodies.length + ' onlyProcessed=' + onlyProcessed, { uploadBodies, createJson });
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    await shot(page, '07-hall-after-publish');
  } catch (e) {
    record('V01-BROWSER', 'FAIL', e.stack || e.message);
    try { await shot(page, '99-error'); } catch {}
  } finally { await browser.close(); }
  const summary = { task: 'LF-031-BROWSER', browser: true, results, counts: { PASS: results.filter(r=>r.status==='PASS').length, FAIL: results.filter(r=>r.status==='FAIL').length, BLOCKED: results.filter(r=>r.status==='BLOCKED').length } };
  save('browser-summary.json', summary);
  fs.mkdirSync(RUNS, { recursive: true });
  fs.writeFileSync(path.join(RUNS, 'LF031-browser-summary.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary.counts));
  if (summary.counts.FAIL) process.exitCode = 2;
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
