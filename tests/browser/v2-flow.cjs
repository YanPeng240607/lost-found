// 二期验收使用真实后端和独立 SQLite；--screenshots 保存演示素材。
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { once } = require('node:events');
const { chromium } = require('playwright');
const { sandbox, suite } = require('../../backend/scripts/checks');
const cleanup = sandbox('browser-v2');
const { check, section, finish } = suite('二期浏览器验收', 'test:v2', 'LF-086-二期浏览器回归.md', 'tests/browser');
const { seed } = require('../../database/seed/seed');
const { createApp } = require('../../backend/src/app');
const { all, run } = require('../../backend/src/utils/sql');
const { processDue } = require('../../backend/src/services/appointments.service');
const locations = require('../../shared/locations.json');

let origin;
let browser;
let server;
const errors = [];
const externalRequests = new Set();

async function open(width) {
  const page = await browser.newPage({
    viewport: { width, height: width <= 600 ? 844 : 960 },
    deviceScaleFactor: width <= 600 ? 2 : 1,
    hasTouch: width <= 600,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
  });
  page.setDefaultTimeout(6500);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) externalRequests.add(request.url());
  });
  return page;
}

async function login(page, account) {
  const admin = account === 'admin';
  await page.goto(origin + (admin ? '/admin/login' : '/login'));
  await page.locator('input').first().fill(account);
  await page.locator('input[type=password]').fill('Lf12345678');
  await page.locator('button[type=submit]').click();
  await page.waitForURL(origin + (admin ? '/admin/items' : '/'));
}

async function screenshot(page, filename) {
  if (!process.argv.includes('--screenshots')) return;
  const folder = path.resolve(__dirname, '../../docs/assets/v2');
  await fs.mkdir(folder, { recursive: true });
  await page.screenshot({ path: path.join(folder, filename + '.png'), fullPage: true, animations: 'disabled' });
}

async function layout(page, width, area) {
  const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  check(`${width}px ${area}无横向溢出`, documentWidth <= width + 1);
}

async function locationAndMap(width) {
  const page = await open(width);
  await page.goto(origin + '/');
  await page.locator('#sidebar-location').selectOption('COMPLEX_BUILDING');
  await page.locator('#sidebar-category').selectOption('生活用品');
  await page.locator('#sidebar-keyword').fill('保温杯');
  await page.locator('.sidebar form').getByRole('button', { name: '筛选' }).click();
  await page.waitForURL((url) => url.searchParams.get('location') === 'COMPLEX_BUILDING');
  await page.locator('.hall__grid a[href="/items/4"]').waitFor();
  check(`${width}px 地点、分类、关键词组合返回 4 号保温杯`, await page.locator('.hall__grid > li').count() === 1);
  await layout(page, width, '地点筛选页');
  if (width === 1280) await screenshot(page, 'F1-location-filter');

  await page.getByRole('tab', { name: '地图' }).click();
  const pins = page.locator('.campus-map__surface button.pin');
  const library = page.getByRole('button', { name: /^图书馆（0 件）/ });
  const complex = page.getByRole('button', { name: /^综合大楼（1 件）/ });
  await complex.waitFor();
  check(`${width}px 地图绘制 27 个楼栋点且地点筛选保留`,
    await pins.count() === locations.length - 1 && await library.count() === 1 &&
    new URL(page.url()).searchParams.get('location') === 'COMPLEX_BUILDING');
  const bg = await page.locator('.campus-map__bg').evaluate((img) => new Promise((resolve) => {
    const done = () => resolve({
      src: img.getAttribute('src') || '',
      width: img.naturalWidth,
      height: img.naturalHeight,
    });
    if (img.complete && img.naturalWidth) done();
    else {
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    }
  }));
  check(`${width}px 本地 3D 底图使用 1000×750 坐标且为本地 PNG`,
    bg.src.includes('campus-map-bg') && bg.src.endsWith('.png') && bg.width === 1773 && bg.height === 1330);
  await layout(page, width, '地图页');
  if (width === 1280 || width === 390) {
    await complex.click();
  } else {
    await complex.focus();
    await page.keyboard.press('Enter');
  }
  await page.locator('#map-results').getByText('综合大楼', { exact: true }).waitFor();
  check(`${width}px 激活楼栋可筛出抽屉中的待认领物品`,
    await complex.getAttribute('aria-pressed') === 'true' && await page.locator('#map-results a[href="/items/4"]').count() === 1);
  if (width === 1280) await screenshot(page, 'F4-campus-map-desktop');
  if (width === 390) await screenshot(page, 'F4-campus-map-mobile');
  await page.locator('#map-building').selectOption('LIBRARY');
  await page.locator('#map-results').getByText('图书馆', { exact: true }).waitFor();
  check(`${width}px 楼栋选择器支持零件数楼栋并呈现空态`, await page.locator('#map-results .map-drawer__empty').isVisible());
  await page.locator('#map-building').selectOption('COMPLEX_BUILDING');
  await page.locator('#map-results a[href="/items/4"]').click();
  await page.waitForURL(origin + '/items/4');
  await page.goBack();
  await page.waitForURL((url) => url.searchParams.get('view') === 'map' &&
    url.searchParams.get('location') === 'COMPLEX_BUILDING');
  await page.getByRole('tab', { name: '列表' }).click();
  check(`${width}px 返回详情前的地图视图可继续切换并恢复筛选`,
    await page.locator('#sidebar-location').inputValue() === 'COMPLEX_BUILDING' &&
    await page.locator('#sidebar-keyword').inputValue() === '保温杯');
  await page.close();
}

async function editLocation() {
  const page = await open(390);
  await login(page, '2023123456');
  await page.goto(origin + '/items/2/edit');
  const location = page.locator('[data-field=locationCode]');
  await location.waitFor();
  const detail = page.locator('[data-field=pickupPlace]');
  check('未归类的历史地点回显为其他并保留原文', await location.inputValue() === 'OTHER' && await detail.inputValue() === '一教南门');
  // 模拟已在库中明确选择楼栋，但仍使用 v1 自由文本的兼容记录。
  run("UPDATE items SET location_code='LIBRARY' WHERE id=2");
  await page.reload();
  await location.waitFor();
  check('服务端楼栋编码优先于不匹配的自由文本', await location.inputValue() === 'LIBRARY' && await detail.inputValue() === '一教南门');
  const editedTitle = '深蓝长柄伞（二期复验）';
  await page.locator('[data-field=title]').fill(editedTitle);
  const saved = page.waitForResponse((response) => response.request().method() === 'PATCH' && response.url().endsWith('/items/2'));
  await page.getByRole('button', { name: '保存修改', exact: true }).click();
  const { data, code } = await (await saved).json();
  check('只改标题的保存请求保留楼栋和原始地点', code === 0 && data.locationCode === 'LIBRARY' && data.pickupPlace === '一教南门');
  await page.close();
}

async function openNotice(page, notice, target) {
  const link = notice.getByRole('link');
  assert.equal(await link.getAttribute('href'), target);
  const marked = page.waitForResponse((response) => /\/notifications\/\d+\/read$/.test(response.url()));
  await link.click();
  assert.equal((await (await marked).json()).code, 0);
  await page.waitForURL(origin + target);
}

async function lostReportAndMatch() {
  const page = await open(1280);
  await login(page, '2023123458');
  await page.goto(origin + '/my/lost-reports');
  await page.getByRole('button', { name: '新建提醒' }).click();
  await page.locator('#report-location').selectOption('LIBRARY');
  await page.locator('#report-keywords').fill('二期测试校园卡');
  await page.getByRole('button', { name: '保存提醒' }).click();
  const created = page.locator('.reports__card', { hasText: '二期测试校园卡' });
  await created.getByRole('button', { name: '编辑' }).click();
  await page.locator('#report-keywords').fill('二期测试雨伞');
  await page.getByRole('button', { name: '保存提醒' }).click();
  const updated = page.locator('.reports__card', { hasText: '二期测试雨伞' });
  await updated.getByRole('button', { name: '关闭', exact: true }).click();
  await updated.getByRole('button', { name: '重新开启' }).click();
  await updated.getByRole('button', { name: '关闭', exact: true }).waitFor();
  check('寻物提醒经真实接口完成新建、编辑、关闭与重启', await updated.getByText('生效中').isVisible());
  await screenshot(page, 'F3-lost-reports');
  const admin = await open(1280);
  await login(admin, 'admin');
  await admin.getByRole('button', { name: '待审核', exact: true }).click();
  const item = admin.locator('li.adm__card', { hasText: '藏蓝色双肩包' });
  await item.getByRole('button', { name: '查看详情', exact: true }).click();
  const approval = admin.waitForResponse((response) => response.url().endsWith('/admin/items/1/approve'));
  await item.getByRole('button', { name: '通过', exact: true }).click();
  assert.equal((await (await approval).json()).code, 0);
  await admin.close();
  await page.goto(origin + '/messages');
  const match = page.locator('.messages__card--match.is-unread', { hasText: '藏蓝色双肩包' });
  await match.waitFor();
  await screenshot(page, 'F3-match-notification');
  await openNotice(page, match, '/items/1');
  check('管理员审核新触发的匹配通知能标记已读并打开物品详情', new URL(page.url()).pathname === '/items/1');
  await page.close();
}

async function meetingNotices() {
  const now = Date.now();
  // 将同一条已确认预约放入 29 分钟窗口，避免依赖演示启动的具体时刻。
  run("UPDATE appointments SET start_at=?, end_at=?, pre_reminded_at=NULL WHERE item_id=6 AND appointment_status='CONFIRMED'",
    new Date(now + 29 * 60000).toISOString(), new Date(now + 59 * 60000).toISOString());
  run("DELETE FROM notifications WHERE item_id=6 AND notify_type='MEETING_SOON'");
  processDue(new Date(now).toISOString());
  processDue(new Date(now + 60000).toISOString());
  const rows = all("SELECT user_id FROM notifications WHERE item_id=6 AND notify_type='MEETING_SOON' ORDER BY user_id");
  check('距交接 29 分钟提醒双方，多次轮询后每方仍只有一条', rows.map((row) => row.userId).join(',') === '2,3');
  for (const account of ['2023123456', '2023123457']) {
    const page = await open(390);
    await login(page, account);
    await page.goto(origin + '/messages');
    const meeting = page.locator('.messages__card--meeting.is-unread').first();
    const content = await meeting.locator('.messages__content').innerText();
    check('账号尾号 ' + account.slice(-1) + ' 的交接提醒高亮并展示北京时间与交接地点',
      /\+08:00.*图书馆一楼服务台旁/.test(content));
    if (account.endsWith('7')) await screenshot(page, 'F2-meeting-notification');
    await openNotice(page, meeting, '/appointments/6');
    check('账号尾号 ' + account.slice(-1) + ' 可从提醒直达预约并标读', new URL(page.url()).pathname === '/appointments/6');
    await page.close();
  }
}

async function main() {
  await seed();
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
  console.log('浏览器', browser.version());
  section('LF-076 与 LF-084 地点筛选和地图');
  for (const width of [1280, 768, 390, 320]) await locationAndMap(width);
  await editLocation();
  section('LF-076 双方交接提醒');
  await meetingNotices();
  section('LF-081 寻物提醒和匹配通知');
  await lostReportAndMatch();
  check('二期浏览器流程无外部网络请求', externalRequests.size === 0);
  check('二期浏览器流程无未捕获脚本错误', errors.length === 0);
  finish();
}

main().catch((error) => {
  console.error(error, { errors, externalRequests: [...externalRequests] });
  process.exitCode = 1;
}).finally(async () => {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  cleanup();
});
