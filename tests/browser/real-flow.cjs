// LF-057 开发联调。需要已构建的 frontend/dist 和本机 Chrome，所有业务数据只写临时库。
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { chromium } = require('playwright');
const { sandbox, suite } = require('../../backend/scripts/checks');
const cleanup = sandbox('browser');
const { check, section, finish } = suite('R3 浏览器联调回归记录', 'test', 'LF-057-浏览器联调记录.md', 'tests/browser');
const { createApp } = require('../../backend/src/app');
const { getDb } = require('../../backend/src/db/database');
const { seed } = require('../../database/seed/seed');
const { todayLocalDate, localTime, addHoursIso } = require('../../backend/src/utils/time');
const { seedPhoto } = require('../../backend/scripts/seed-photos');
const browserErrors = [];
let expectedUploadErrors = 0;
let server;
let origin;
let browser;
const click = (scope, name) => scope.getByRole('button', { name, exact: true }).click();
const link = (scope, name) => scope.getByRole('link', { name, exact: true }).click();
const visible = (page, text) => page.getByText(text, { exact: false }).first().waitFor();
const state = (id) => getDb().prepare('SELECT item_status FROM items WHERE id=?').get(id).item_status;
const go = (page, url) => page.goto(origin + url, { waitUntil: 'domcontentloaded' });
const today = todayLocalDate();
const tomorrow = localTime(addHoursIso(24)).slice(0,10);
const hour = Number(localTime(addHoursIso(0)).slice(11,13));
const useToday = hour >= 8 && hour < 20;
const slot = useToday ? hour : 13;
const formatHour = (n) => String(n).padStart(2,'0') + ':00';
async function request(page, suffix, action, method = 'POST') {
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === method && r.url().endsWith('/api/v1' + suffix)),
    action(),
  ]);
  const json = await res.json();
  assert.equal(json.code, 0, method + ' ' + suffix + ' ' + json.message);
  return json.data;
}

async function newPage(width = 1280) {
  const page = await browser.newPage({
    viewport: { width, height: width < 600 ? 844 : 940 },
    locale: 'zh-CN', timezoneId: 'Asia/Shanghai', hasTouch: width < 600,
  });
  page.setDefaultTimeout(6500);
  page.on('pageerror', (err) => browserErrors.push('页面错误 ' + err.name));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && msg.text() === '[request] code=10001 http=200 traceId=test-only message=模拟传图失败') {
      expectedUploadErrors++;
      return;
    }
    if (msg.type() === 'error' || msg.text().includes('[mock]')) browserErrors.push('控制台错误 ' + msg.type());
  });
  page.on('response', (res) => {
    if (res.status() >= 400) browserErrors.push(res.status() + ' ' + new URL(res.url()).pathname);
  });
  return page;
}

async function login(page, account) {
  const admin = account === 'admin';
  await go(page, admin ? '/admin/login' : '/login');
  await page.locator('input').first().fill(account);
  await page.locator('input').nth(1).fill('Lf12345678');
  await request(page, '/auth/login', () => page.locator('button[type=submit]').click());
  await page.waitForURL(origin + (admin ? '/admin/items' : '/'));
}
async function layout(page, label) {
  check(label + '无横向溢出', await page.evaluate(() =>
    document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
}
async function shot(page, name) {
  if (!process.argv.includes('--screenshots')) return;
  const folder = path.resolve(__dirname,'../reports/screenshots');
  fs.mkdirSync(folder, { recursive: true });
  await page.screenshot({ path: path.join(folder,name + '.jpg'), fullPage: true, quality: 88,
    animations: 'disabled', mask: [page.locator('[data-testid=handover-code], #hdv-code')] });
}

async function draw(page, index, alternate = false) {
  const { bytes } = await seedPhoto(index);
  await page.locator('input[type=file]').setInputFiles({ name: 'local-private.jpg', mimeType: 'image/jpeg', buffer: bytes });
  await page.locator('.mask__submit').waitFor();
  const canvas = page.locator('.mask-step canvas');
  await canvas.scrollIntoViewIfNeeded();
  const rect = await canvas.boundingBox();
  assert.ok(rect && rect.width > 100);
  const y = Math.round(rect.y + rect.height * (alternate ? .64 : .46));
  const x = Math.round(rect.x + rect.width * .4);
  const target = Math.round(rect.x + rect.width * .6);
  if (page.viewportSize().width < 600) {
    const session = await page.context().newCDPSession(page);
    const touch = (type, pos) => session.send('Input.dispatchTouchEvent', {
      type, touchPoints: type === 'touchEnd' ? [] : [{ x: pos, y }],
    });
    await touch('touchStart', x);
    await touch('touchMove', target);
    await touch('touchEnd', target);
    await session.detach();
  } else {
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(target,y,{ steps: 8 });
    await page.mouse.up();
  }
  await page.locator('.mask__actions button:not([disabled]), .mask__button:not([disabled])').first().waitFor();
  await click(page, '完成涂抹');
  await canvas.waitFor({ state: 'detached' });
}

async function main() {
  assert.ok(fs.existsSync(path.resolve(__dirname,'../../frontend/dist/index.html')), '请先运行 npm --prefix frontend run build:api');
  await seed();
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
  console.log('浏览器', browser.version());
  const publisher = await newPage(390);
  const finder = await newPage(390);
  const other = await newPage();
  const admin = await newPage();
  section('游客大厅、注册与多身份');
  await go(other,'/');
  const publicItems = (await (await fetch(origin + '/api/v1/items?itemStatus=AVAILABLE')).json()).data.list;
  const publicCards = other.locator('.hall__grid .item-card');
  await publicCards.first().waitFor();
  assert.ok(publicItems.length > 0);
  for (const card of await publicCards.all()) await card.scrollIntoViewIfNeeded();
  await other.waitForFunction(() => [...document.querySelectorAll('.hall__grid .item-card__img')]
    .every((img) => img.naturalWidth > 0));
  check('桌面浏览器真实大厅加载待认领物品与公开处理图',
    await publicCards.count() === publicItems.length &&
    await other.locator('.hall__grid .item-card__img').count() === publicItems.length);
  await layout(other,'桌面大厅');
  await shot(other,'01-hall');
  await other.locator('#sidebar-keyword').fill('理科楼');
  await other.locator('#sidebar-status').selectOption('PENDING_HANDOVER');
  await click(other, '筛选');
  await other.locator('.hall__grid a[href="/items/6"]').waitFor();
  check('按地点检索返回对应物品', await publicCards.count() === 1);
  await go(other, '/register');
  await other.locator('#register-account').fill('2099321654');
  await other.locator('#register-nickname').fill('周同学');
  await other.locator('#register-password').fill('TestPass32');
  await other.locator('#register-confirm').fill('TestPass32');
  await request(other, '/auth/register', () => other.locator('.register__submit').click());
  await other.waitForURL(origin + '/');
  await visible(other, '周同学');
  check('学生注册完成自动登录', await other.getByRole('link',{ name: '我的发布' }).isVisible());
  await Promise.all([login(publisher, '2023123456'), login(finder, '2023123457'), login(admin, 'admin')]);
  await visible(publisher, '小李');
  await visible(finder, '小王');
  await admin.locator('li.adm__card').first().waitFor();
  await click(admin, '待审核');
  await visible(admin, '藏蓝色双肩包');
  await layout(finder,'390 像素学生大厅');
  check('管理员、发布者、两名申请学生会话独立', await admin.getByRole('heading',{name:'物品审核'}).isVisible() &&
    await publisher.getByRole('link', { name:'发布拾物' }).isVisible());

  section('触屏涂抹、审核与退回修订');
  const title = '深蓝旅行背包';
  const secret = '内层放了一张桂花书签';
  const uploads = [];
  // Chrome 的调试协议可能省略文件分段，直接核对临时 HTTP 服务器收到的 multipart。
  server.prependListener('request', (req) => {
    if (req.method !== 'POST' || !req.url.endsWith('/images')) return;
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('latin1');
      uploads.push(body.includes('photo-masked.jpg') && !body.includes('local-private.jpg') &&
        body.includes('photoMaskConfirmed') && body.includes('true') && body.includes('image/jpeg'));
    });
  });
  await link(publisher,'发布拾物');
  await publisher.locator('[data-field=category]').selectOption('生活用品');
  await publisher.locator('[data-field=locationCode]').selectOption('TEACHING_A');
  const fields = publisher.locator('.item-form__row input');
  await fields.nth(0).fill(title);
  await fields.nth(1).fill('一教门口');
  await fields.nth(2).fill(today);
  await publisher.locator('.item-form__row textarea').nth(0).fill('蓝色背包，正面有一枚小皮标。');
  await publisher.locator('.item-form__row textarea').nth(1).fill(secret);
  await draw(publisher,1);
  await draw(publisher,1, true);
  check('两张照片完成触摸涂抹前后均无原图网络上传', uploads.length === 0);
  await layout(publisher,'390 像素发布页');
  await publisher.locator('.publish__confirm-box').check();
  const item = await request(publisher, '/items', () => click(publisher,'提交'));
  const id = item.id;
  const url = '/items/' + id;
  const audit = '/admin' + url;
  await publisher.waitForURL(origin + '/my/items');
  await visible(publisher,title);
  check('处理图走 multipart，隐藏原文件名并带涂抹确认', uploads.length === 2 && uploads.every(Boolean));
  check('发布后待审且未进入公开列表', state(id) === 'PENDING_AUDIT' &&
    !(await (await fetch(origin + '/api/v1/items')).json()).data.list.some((row) => row.id === id));
  await go(admin,'/admin/items');
  const record = admin.locator('li.adm__card').filter({ hasText: title });
  await click(record,'查看详情');
  await record.locator('.photo img').nth(1).waitFor();
  check('后台能检查全部处理图及隐藏核验信息', (await record.locator('.photo img').count()) === 2 &&
    (await record.innerText()).includes(secret));
  await record.locator('.photo').first().click();
  await record.locator('dialog[open] img').waitFor();
  await admin.keyboard.press('Escape');
  await click(record,'退回修改');
  await admin.locator('#adm-dlg-reason').fill('请明确拾得地点在教学楼哪一侧');
  await request(admin, audit + '/send-back', () => click(admin.getByRole('dialog'), '确认'));
  await go(publisher,'/my/items');
  const listing = publisher.locator('li.my-items__card').filter({ hasText: title });
  await link(listing,'去修改');
  await publisher.locator('[data-field=locationCode]').waitFor();
  check('退回修改回显发布时选择的楼栋',
    await publisher.locator('[data-field=locationCode]').inputValue() === 'TEACHING_A');
  await publisher.locator('.item-form__row input').nth(1).fill('一教南门门口');
  await request(publisher, url + '/resubmit', () => click(publisher, '保存并重新提交'));
  check('修改后原物品编号不变并转回待审核', state(id) === 'PENDING_AUDIT');
  await go(admin,'/admin/items');
  await request(admin,audit + '/approve',() => click(record,'通过'));
  check('后台审核通过后允许认领', state(id) === 'AVAILABLE');

  section('多人认领、原单补充与选定');
  async function apply(page, detail) {
    await go(page, url);
    await click(page,'申请认领');
    await page.locator('#claim-lost-date').fill(today);
    await page.locator('#claim-lost-place').fill('一教楼下');
    await page.locator('#claim-description').fill(detail);
    const created = await request(page, url + '/claims', () => click(page,'提交申请'));
    await visible(page, '查看我的认领');
    return created;
  }
  const main = await apply(finder,'背包侧袋有书签');
  const waiting = await apply(other,'拉链有一只小挂饰');
  check('两名申请人各有一条原申请', main.itemId === id && waiting.itemId === id && main.id !== waiting.id);
  check('寻找者看不到隐藏特征或他人申请', !(await other.locator('body').innerText()).includes(secret) &&
    !(await other.locator('body').innerText()).includes('背包侧袋有书签'));
  const verifyPath = '/my/items/' + id + '/claims';
  const pathMain = '/claims/' + main.id;
  await go(publisher,verifyPath);
  const primary = publisher.locator('li.verify__card').filter({ hasText: '小王' });
  await click(primary, '要求补充');
  await publisher.locator('#verify-reason').fill('请说明内层的物品');
  await request(publisher, pathMain + '/request-supplement', () => click(publisher.getByRole('dialog'), '确认'));
  await go(finder,'/my/claims');
  const claim = finder.locator('li.my-claims__card').filter({ hasText: title });
  await click(claim, '补充材料');
  await claim.locator('textarea').fill(secret);
  const amended = await request(finder,pathMain,() => click(claim, '提交补充'),'PATCH');
  check('补充在原记录内完成', amended.id === main.id && amended.claimStatus === 'PENDING_VERIFY');
  await go(publisher,verifyPath);
  await click(primary,'通过');
  await request(publisher,pathMain + '/approve',() => click(publisher.getByRole('dialog'),'确认通过'));
  await visible(publisher,'暂挂');
  await layout(publisher,'390 像素核验页');
  check('仅一名申请人被选定，物品进入认领处理中', state(id) === 'CLAIMING' &&
    (await primary.innerText()).includes('已选定'));
  await go(other, url);
  await visible(other, '查看我的认领');
  check('暂挂同学看不到预约入口', !await other.getByRole('link',{name:'约定交接'}).count());
  section('预约、改约与现场核销');
  async function propose(page, action, place, endpoint) {
    await click(page, action);
    await page.locator('input.appt__input[type=date]').fill(useToday ? today : tomorrow);
    await page.locator('select.appt__input').first().selectOption(formatHour(slot));
    await page.locator('select.appt__input').last().selectOption(formatHour(slot+1));
    await page.locator('input.appt__input[type=text]').fill(place);
    return request(page, endpoint, () => click(page,'提交方案'));
  }
  await link(publisher, '约定交接');
  const proposed = await propose(publisher,'提出预约','一教大厅',url + '/appointments');
  await go(finder,'/appointments/' + id);
  const changed = await propose(finder,'提出改约','图书馆前台','/appointments/' + proposed.id + '/reschedule');
  check('改约等待另一方确认，物品尚未进入待交接', changed.appointmentStatus === 'PENDING_REPLY' && state(id) === 'CLAIMING');
  await go(publisher,'/appointments/' + id);
  await click(publisher,'接受预约');
  const accepted = await request(publisher,'/appointments/' + changed.id + '/accept', () =>
    click(publisher.getByRole('dialog'),'确认'));
  check('对方确认新地点后生成交接单', accepted.place === '图书馆前台' && accepted.handoverId && state(id) === 'PENDING_HANDOVER');
  const handover = '/handovers/' + accepted.handoverId;
  await link(publisher,'去现场交接');
  await request(publisher,handover + '/start',() => click(publisher,'开始交接'));
  const code = await publisher.getByTestId('handover-code').innerText();
  check('只有发布者可见交接码', /^\d{6}$/.test(code.trim()));
  await go(finder,handover);
  await finder.locator('#hdv-code').waitFor();
  check('寻找者仅看到输入框，不能查看明文', !await finder.getByTestId('handover-code').count());
  await finder.locator('#hdv-code').fill(code.trim());
  await click(finder,'确认已领取');
  check('确认前先提示必须实际收到物品', (await finder.getByRole('dialog').innerText()).includes('已实际收到物品'));
  const redeemRequests = [];
  finder.on('request', (req) => {
    if (req.url().endsWith('/handovers/redeem')) {
      const key = req.headers()['idempotency-key'];
      redeemRequests.push(Boolean(key && !key.includes(':') && req.postDataJSON().confirmedReceived === true));
    }
  });
  const result = await request(finder,'/handovers/redeem',() => click(finder.getByRole('dialog'),'确认'));
  await visible(finder,'交接已完成');
  check('核销写入确认字段，随机幂等键与业务输入分离', redeemRequests.length === 1 && redeemRequests[0]);
  check('现场核销完成并结束另一名同学的暂挂申请', result.itemStatus === 'RETURNED' &&
    result.claimStatus === 'COMPLETED' && result.endedClaimCount === 1 && state(id) === 'RETURNED');
  await layout(finder,'390 像素核销完成页');
  await go(finder,url);
  await link(finder,'查看核销记录');
  await finder.locator('.hdv__done').waitFor();
  await shot(finder,'02-returned-mobile');
  await publisher.reload();
  await publisher.locator('.hdv__done').waitFor();
  check('发布者刷新查看已完成结果，交接码消失', !await publisher.getByTestId('handover-code').count());
  await go(other,'/my/claims');
  await visible(other,'物品已归还');
  check('暂挂者看到正常结束原因', (await other.locator('.my-claims__card').filter({hasText:title}).innerText()).includes('物品已归还'));
  await click(finder,'发起核销后申诉');
  await finder.locator('#rpt-note').fill('归还后发现附件有遗漏，请联系对方核查');
  const reported = await request(finder,'/reports',() => click(finder.getByRole('dialog'),'发起核销后申诉'));
  check('核销后申诉由当事人提交，终态不被重写', reported.reportType === 'POST_HANDOVER_APPEAL' && state(id) === 'RETURNED');

  section('争议、复核、消息与取消');
  await go(admin,'/admin/reports');
  const appeal = admin.locator('li.adm__card').filter({ hasText:'可以补充洗标' });
  await appeal.locator('summary').click();
  await visible(appeal,'左口袋有一枚校徽');
  check('管理员可核对原拒绝、申请与只读操作记录', (await appeal.innerText()).includes('现有证明不足') &&
    await appeal.locator('ol li').count() > 0);
  await click(appeal,'处理');
  await admin.locator('#adm-dlg-action').selectOption('REOPEN_VERIFY');
  await admin.locator('#adm-dlg-reason').fill('同学补充了洗标信息，请本人再次核验');
  const originalClaim = getDb().prepare('SELECT id FROM claims WHERE item_id=11').get().id;
  const reviewed = await request(admin,'/admin/claims/' + originalClaim + '/review',() => click(admin.getByRole('dialog'),'确认'));
  check('管理员只将申请退回核验，无法代选失主', reviewed.claimStatus === 'PENDING_VERIFY' && state(11) === 'AVAILABLE');
  await go(publisher, '/my/items');
  const keys = publisher.locator('li.my-items__card').filter({hasText:'金属钥匙串'});
  await keys.waitFor();
  check('发布者在冻结单上无关闭按钮', !(await keys.innerText()).includes('关闭这条发布'));
  await go(finder, '/handovers/2');
  await finder.locator('#statement').fill('现场核对后没有拿走钥匙，请管理员核实');
  await request(finder, '/reports/1/statement', () => click(finder,'提交当事人说明'));
  await finder.locator('#statement').waitFor({state: 'detached'});
  check('被冻结单的另一方可独立补充一次说明', state(7) === 'PENDING_HANDOVER');
  await go(admin, '/admin/reports');
  const abnormal = admin.locator('li.adm__card').filter({ hasText: '现场断网' });
  await abnormal.locator('summary').click();
  await visible(abnormal, '金属钥匙串');
  await abnormal.locator('.photo img').first().waitFor();
  check('同一单内管理员同时看到双方说法', (await abnormal.innerText()).includes('没有拿走钥匙'));
  await shot(admin,'03-review');
  await click(abnormal,'处理');
  await admin.locator('#adm-dlg-action').selectOption('UNFREEZE_HANDOVER');
  await admin.locator('#adm-dlg-reason').fill('待核实物品保管状态');
  await click(admin.getByRole('dialog'),'确认');
  await visible(admin, '请核实物品仍由发布者保管');
  check('管理员未确认保管时不能解冻', state(7) === 'PENDING_HANDOVER' &&
    getDb().prepare('SELECT disputed_at FROM handovers WHERE id=2').get().disputed_at);
  await admin.locator('#adm-dlg-action').selectOption('MARK_DISPUTED');
  await admin.locator('#adm-dlg-reason').fill('双方说法无法相互印证，保留争议');
  await request(admin,'/admin/reports/1/handle',() => click(admin.getByRole('dialog'),'确认'));
  await go(admin,'/admin/items');
  const keyReview = admin.locator('li.adm__card').filter({hasText:'金属钥匙串'});
  await click(keyReview,'查看详情');
  await click(keyReview,'异常关闭');
  await admin.locator('#adm-dlg-reason').fill('未能确认实际交付，保留异常记录');
  await request(admin,'/admin/items/7/close-abnormal',() => click(admin.getByRole('dialog'),'确认'));
  check('证据不足选择异常关闭，没有自动判作已归还', state(7) === 'CLOSED_ABNORMAL');
  // 在本次测试的临时库中推进预约的时间边界，无需等待真实的预约时长。
  await go(finder, '/appointments/5');
  await click(finder, '接受预约');
  await request(finder,'/appointments/1/accept',() => click(finder.getByRole('dialog'),'确认'));
  getDb().prepare('UPDATE appointments SET start_at=?,end_at=? WHERE id=1').run(addHoursIso(-2),addHoursIso(-1));
  await go(publisher, '/appointments/5');
  await visible(publisher,'已超时');
  check('到点未开始仍待交接，发布者可以提出新预约', state(5) === 'PENDING_HANDOVER' &&
    await publisher.getByRole('button',{name:'提出预约'}).isVisible());
  await go(publisher, '/my/items/5/claims');
  await click(publisher,'取消本次认领');
  await publisher.locator('#verify-reason').fill('现场发现特征不符，物品仍在手中');
  await click(publisher.getByRole('dialog'),'确认');
  await visible(publisher,'请先核实物品仍在手中');
  check('发布者未勾选保管确认时不恢复', state(5) === 'PENDING_HANDOVER');
  await publisher.getByRole('dialog').locator('input[type=checkbox]').check();
  await request(publisher,'/claims/5/cancel',() => click(publisher.getByRole('dialog'),'确认'));
  check('核实保管后取消选定，暂挂同学恢复待核验', state(5) === 'AVAILABLE' &&
    getDb().prepare('SELECT claim_status FROM claims WHERE id=4').get().claim_status === 'PENDING_VERIFY');
  await go(finder,'/');
  await finder.locator('.app-header__bell-badge').waitFor();
  await link(finder, '站内消息');
  const inbox = finder.locator('[data-page=messages]');
  await visible(inbox,'金属钥匙串');
  await click(inbox, '全部已读');
  await finder.locator('.app-header__bell-badge').waitFor({state:'detached'});
  await layout(finder,'手机消息列表');
  check('全部已读对当前账号生效', !getDb().prepare('SELECT id FROM notifications WHERE user_id=3 AND is_read=0').get());
  await request(finder,'/auth/logout',() => click(finder, '退出登录'));
  await finder.getByRole('link',{name:'注册'}).waitFor();
  check('退出后大厅恢复为访客身份', !await finder.locator('.app-header__bell-badge').count());

  section('分步上传中断与恢复');
  // 模拟第二张处理图提交中断，第一次留在当前页面，第二次刷新并从「我的发布」恢复。
  for (const reload of [false, true]) {
    const name = reload ? '中断后继续上传' : '移除旧图后重试';
    await go(publisher,'/publish');
    await publisher.locator('[data-field=category]').selectOption('生活用品');
    await publisher.locator('[data-field=locationCode]').selectOption('TEACHING_C');
    await fields.nth(0).fill(name);
    await fields.nth(1).fill('三教');
    await fields.nth(2).fill(today);
    await publisher.locator('.item-form__row textarea').nth(0).fill('旅行背包');
    await publisher.locator('.item-form__row textarea').nth(1).fill('背带下有一枚标签');
    await draw(publisher,1);
    await draw(publisher,2);
    await publisher.locator('.publish__confirm-box').check();
    const uploadRoute = '**/api/v1/items/*/images';
    let step = 0;
    await publisher.route(uploadRoute, (route) => ++step === 2
      ? route.fulfill({ json: { code: 10001, message: '模拟传图失败', data: null, traceId: 'test-only' } })
      : route.continue());
    const draft = await request(publisher, '/items', () => click(publisher,'提交'));
    await publisher.getByRole('button',{ name: '重试上传' }).waitFor();
    await publisher.unroute(uploadRoute);
    const staged = getDb().prepare('SELECT path FROM item_images WHERE item_id=? AND position IS NULL').get(draft.id);
    assert.ok(staged);
    const path = '/items/' + draft.id;
    if (!reload) {
      await publisher.locator('.mask-step__link--danger').first().click();
      check('删图后重新确认，已建单的文字不能被误改', !await publisher.locator('.publish__confirm-box').isChecked() &&
        await fields.nth(0).isDisabled());
      await publisher.locator('.publish__confirm-box').check();
      await request(publisher, path, () => click(publisher,'重试上传'), 'PATCH');
    } else {
      await go(admin,'/admin/items');
      await admin.locator('li.adm__card').first().waitFor();
      check('未回填图片的物品不进入审核队列', !(await admin.locator('body').innerText()).includes(name));
      await go(publisher,'/my/items');
      await link(publisher.locator('li.my-items__card').filter({ hasText: name }),'继续上传照片');
      await draw(publisher,3);
      await publisher.locator('.item-edit__confirm-box').check();
      await request(publisher, path, () => click(publisher,'提交'), 'PATCH');
    }
    await publisher.waitForURL(origin + '/my/items');
    await visible(publisher, name);
    const kept = getDb().prepare('SELECT path,position FROM item_images WHERE item_id=?').all(draft.id);
    check(name + '只保留新选中的处理图且不重复建单', kept.length === 1 && kept[0].position === 0 &&
      kept[0].path !== staged.path && state(draft.id) === 'PENDING_AUDIT' &&
      getDb().prepare('SELECT COUNT(*) AS n FROM items WHERE title=?').get(name).n === 1);
  }

  check('两次指定的传图失败均由统一请求层捕获', expectedUploadErrors === 2);
  check('无其他页面脚本异常、HTTP 错误或 Mock 接管', browserErrors.length === 0);
  finish();
}

main().catch((error) => {
  console.error(error, browserErrors);
  process.exitCode = 1;
}).finally(async () => {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  cleanup();
});
